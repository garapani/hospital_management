import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { EntityManager } from 'typeorm';
import { AppModule } from './app.module.js';
import { createApiValidationPipe } from './api-validation-pipe.js';
import {
  setupTenantTestContext,
  teardownTenantTestContext,
  TenantTestContext,
} from '../testing/tenant-test-context.js';
import { signTestToken } from '../testing/test-jwt.js';
import { Account } from '../accounts/entities/account.entity.js';
import {
  dispatchTenant,
  evictTenantDataSource,
} from '../database/outbox-dispatcher-entrypoint.js';

/**
 * Core-workflow smoke gate (Phase 7.3): the complete registration → appointment → admission →
 * order (Lab/Pharmacy/Radiology) → billing → payment → ledger → reporting walk for one hospital,
 * exercised end-to-end through real HTTP against the real AppModule (middleware, guards,
 * subscribers, outbox publisher — nothing mocked, no overrideProvider).
 *
 * This is the reusable E2E suite the pre-release smoke gate runs: `pnpm exec nx run api:smoke`
 * (see apps/api/package.json; run it with the same DB/Redis/MinIO env as `api:test`). Because the
 * spec lives under `apps/api/src`, CI's `nx run-many -t test` already executes it as part of
 * `api:test` — the smoke target is the targeted local/pre-release invocation, not a CI duplicate.
 *
 * Every stage asserts persisted state, not just a 2xx status or "an id came back":
 * - appointment: Scheduled → CheckedIn → Completed (read back through GET /appointments/:id);
 * - admission: Admitted, linked to the appointment, and the bed flips Available → Occupied;
 * - clinical completions: order items reach Completed, lab/radiology requisitions Verified,
 *   pharmacy dispensing Dispensed;
 * - stock: the dispensed quantity (10) is actually decremented from the received balance (100→90);
 * - billing: one invoice with three itemised lines, exact line quantities/prices/totals and
 *   invoice totals, then a recorded payment and Paid status with paidAmount moved;
 * - ledger: the auto-posted double-entry journals (3 charge-capture revenue + 1 payment) exist with
 *   exact accounts/amounts and balance per journal;
 * - reporting: the transactional outbox is drained deterministically (no sleeps) and the
 *   materialized reporting events are counted exactly (5 events, one per walked domain event:
 *   OrderPlaced, PatientAdmitted, BedTransferred, InvoiceCreated, PaymentRecorded);
 * - HR: the payroll run produces the employee's payslip with the expected amounts snapshot.
 */
describe('MVP end-to-end workflow (integration)', () => {
  let app: INestApplication;
  let ctx: TenantTestContext;
  let token: string;
  let staffId: string;

  const BASIC_PERMISSIONS = [
    'patients.create',
    'patients.read',
    'patients.update',
    'appointment.manage',
    'appointment.read',
    'admission.manage',
    'admission.read',
    'order.manage',
    'order.read',
    'billing.manage',
    'billing.read',
    'lab.catalog.manage',
    'lab.read',
    'lab.requisition.create',
    'lab.result.enter',
    'lab.result.verify',
    'radiology.catalog.manage',
    'radiology.read',
    'radiology.requisition.create',
    'radiology.report.enter',
    'radiology.report.verify',
    'inventory.catalog.manage',
    'inventory.read',
    'inventory.purchase-order.create',
    'inventory.goods-receipt.enter',
    'inventory.requisition.create',
    'inventory.dispatch.fulfill',
    'pharmacy.read',
    'pharmacy.dispensing.create',
    'pharmacy.dispensing.dispense',
    'vitals.manage',
    'vitals.read',
    'encounter.manage',
    'encounter.read',
    'triage.read',
    'notification.read',
    'employee.read',
    'employee.manage',
    'payroll.read',
    'payroll.manage',
    'reporting.read',
    'master-data.manage',
    'master-data.read',
    'identity.accounts.manage',
  ];

  /**
   * System ledger account ids seeded by migration 0059 (mirrors
   * `accounting/ledger-account-codes.ts`; kept as literals here so the smoke gate does not import
   * accounting code into the platform-scoped walk — accounting is an Enterprise-package module,
   * so the walk actor deliberately does not hold `accounting.read`; the ledger rows below are
   * asserted directly against the tenant schema instead).
   */
  const LEDGER_ACCOUNT = {
    PATIENT_ACCOUNTS_RECEIVABLE: '00000000-1000-4000-8000-000000000001',
    CASH_AND_BANK: '00000000-1000-4000-8000-000000000002',
    PATIENT_SERVICE_REVENUE: '00000000-1000-4000-8000-000000000004',
  } as const;

  const http = {
    get: (url: string) =>
      request(app.getHttpServer())
        .get(url)
        .set('Authorization', `Bearer ${token}`),
    post: (url: string, body: unknown) =>
      request(app.getHttpServer())
        .post(url)
        .set('Authorization', `Bearer ${token}`)
        .send(body as object),
    patch: (url: string, body: unknown) =>
      request(app.getHttpServer())
        .patch(url)
        .set('Authorization', `Bearer ${token}`)
        .send(body as object),
  };

  function expectOk(res: request.Response, status = 200): request.Response {
    if (res.status !== status) {
      throw new Error(
        `Expected ${status}, got ${res.status}: ${JSON.stringify(res.body).slice(0, 500)}`,
      );
    }
    return res;
  }

  /**
   * Deterministically drains one tenant schema's pending outbox rows (the dispatcher's own
   * synchronous entry point), looping until a pass reports nothing left — `dispatchTenant`
   * processes at most a batch per call and the walk emits 100+ audit rows in addition to the 4
   * reporting rows. Never sleep/poll for the background dispatcher here: it is not running in the
   * test process, and fixed sleeps would both slow the gate down and still be racy.
   */
  async function drainOutbox(schemaName: string): Promise<number> {
    let processedTotal = 0;
    for (let pass = 0; pass < 100; pass += 1) {
      const processed = await dispatchTenant(schemaName);
      processedTotal += processed;
      if (processed === 0) {
        return processedTotal;
      }
    }
    throw new Error(
      `Outbox for ${schemaName} did not drain within 100 dispatch passes`,
    );
  }

  interface LedgerJournalRow {
    journalId: string;
    sourceType: string | null;
    sourceId: string | null;
    status: string;
    accountId: string;
    debit: string;
    credit: string;
  }

  interface LedgerJournal {
    id: string;
    sourceType: string | null;
    sourceId: string | null;
    status: string;
    lines: { accountId: string; debit: number; credit: number }[];
  }

  function groupLedgerRows(rows: LedgerJournalRow[]): LedgerJournal[] {
    const journals = new Map<string, LedgerJournal>();
    for (const row of rows) {
      const journal = journals.get(row.journalId) ?? {
        id: row.journalId,
        sourceType: row.sourceType,
        sourceId: row.sourceId,
        status: row.status,
        lines: [],
      };
      journal.lines.push({
        accountId: row.accountId,
        debit: Number(row.debit),
        credit: Number(row.credit),
      });
      journals.set(row.journalId, journal);
    }
    return [...journals.values()];
  }

  beforeAll(async () => {
    // The tenant-provisioning case at the end needs the platform RBAC catalog (it bootstraps a
    // Hospital Admin account); without seedRbac it only passed when another spec happened to
    // seed the catalog first — which is exactly what failed on a fresh CI database.
    ctx = await setupTenantTestContext({
      namePrefix: 'mvp_workflow',
      seedRbac: true,
    });
    staffId = '00000000-0000-4000-8000-0000000000aa';
    // NotificationsService.create() drops notifications addressed to a nonexistent or
    // deactivated account (notifications P1 fix), so the staff actor used as
    // admittingDoctorId/doctorId must be a real Account row for the admission/appointment
    // notifications below to be retained.
    await ctx.inTenant(() =>
      ctx.tenantConnection.runInTenantSchema((manager: EntityManager) =>
        manager.getRepository(Account).save(
          manager.getRepository(Account).create({
            id: staffId,
            accountType: 'staff',
            displayName: 'MVP Staff',
            isActive: true,
          }),
        ),
      ),
    );
    token = await signTestToken({
      sub: staffId,
      hospitalId: ctx.tenantId,
      permissions: BASIC_PERMISSIONS,
    });

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(createApiValidationPipe());
    await app.init();
  });

  afterAll(async () => {
    // The outbox dispatcher caches one DataSource per tenant schema; close it before teardown
    // drops the schema/role so no pooled connection outlives the test.
    await evictTenantDataSource(`tenant_${ctx.tenantId}`);
    await teardownTenantTestContext(ctx);
    await app.close();
  });

  it('walks registration → appointment → admission → billing → lab/radiology/pharmacy → reporting end to end', async () => {
    // --- Registration: patient + appointment + clinical basics -------------------------------
    const patientRes = expectOk(
      await http.post('/patients', {
        firstName: 'Anita',
        lastName: 'Sharma',
        gender: 'Female',
        dateOfBirth: '1985-04-12',
        phoneNumber: '9811000001',
      }),
      201,
    );
    const patientId = patientRes.body.id as string;
    expect(patientRes.body).toMatchObject({
      firstName: 'Anita',
      lastName: 'Sharma',
      phoneNumber: '9811000001',
    });
    expect(patientRes.body.patientNo).toEqual(expect.any(String));

    // Appointment linked to the registered patient AND the staff doctor: the link is what makes
    // the appointment a real step of this walk (patientId previously came back null while the old
    // assertion `toBeDefined()` still passed), and the doctor is who the appointment notification
    // is addressed to.
    const appointmentRes = expectOk(
      await http.post('/appointments', {
        patientId,
        doctorId: staffId,
        firstName: 'Anita',
        lastName: 'Sharma',
        contactNumber: '9811000001',
        appointmentDate: '2026-09-01',
        appointmentTime: '10:30',
        appointmentType: 'OPD',
        reason: 'Fever and cough',
      }),
      201,
    );
    const appointmentId = appointmentRes.body.id as string;
    expect(appointmentRes.body).toMatchObject({
      patientId,
      doctorId: staffId,
      status: 'Scheduled',
    });

    // Appointment state machine: Scheduled → CheckedIn → Completed, each read back.
    const scheduledAppointment = expectOk(
      await http.get(`/appointments/${appointmentId}`),
    );
    expect(scheduledAppointment.body).toMatchObject({
      id: appointmentId,
      patientId,
      doctorId: staffId,
      status: 'Scheduled',
    });
    const checkedInAppointment = expectOk(
      await http.post(`/appointments/${appointmentId}/check-in`, {}),
      200,
    );
    expect(checkedInAppointment.body.status).toBe('CheckedIn');
    expect(
      expectOk(await http.get(`/appointments/${appointmentId}`)).body.status,
    ).toBe('CheckedIn');

    // Vitals + encounter (notes/diagnosis/prescription) for the visit record.
    expectOk(
      await http.post('/vitals', {
        patientId,
        temperature: 38.4,
        pulse: 92,
        bpSystolic: 120,
        bpDiastolic: 80,
        respiratoryRate: 20,
        spO2: 97,
      }),
      201,
    );
    expectOk(
      await http.post('/encounters/notes', {
        patientId,
        doctorId: staffId,
        chiefComplaint: 'Fever and cough for 3 days',
        plan: 'CBC, paracetamol; review in 3 days',
      }),
      201,
    );
    expectOk(
      await http.post('/encounters/diagnoses', {
        patientId,
        doctorId: staffId,
        description: 'Acute upper respiratory tract infection',
        isPrimary: true,
      }),
      201,
    );
    expectOk(
      await http.post('/encounters/prescriptions', {
        patientId,
        doctorId: staffId,
        medicationName: 'Paracetamol 500mg',
        dosage: '500 mg',
        frequency: '1-0-1',
        route: 'Oral',
        durationDays: 3,
      }),
      201,
    );

    // --- Visit: ward/bed + admission ----------------------------------------------------------
    const wardRes = expectOk(
      await http.post('/wards', {
        wardCode: 'W-A1',
        wardName: 'General Ward A',
        bedCapacity: 20,
      }),
      201,
    );
    const wardId = wardRes.body.id as string;
    const bedRes = expectOk(
      await http.post(`/wards/${wardId}/beds`, {
        bedNumber: 'A-101',
      }),
      201,
    );
    const bedId = bedRes.body.id as string;
    const bedBeforeAdmission = expectOk(await http.get(`/beds/${bedId}`));
    expect(bedBeforeAdmission.body).toMatchObject({
      id: bedId,
      wardId,
      bedNumber: 'A-101',
      status: 'Available',
    });

    // Admission sourced from the checked-in appointment — the registration → appointment →
    // admission link is persisted, not just implied by ordering.
    const admissionRes = expectOk(
      await http.post('/admissions', {
        patientId,
        admissionSource: 'OPD',
        sourceAppointmentId: appointmentId,
        admittingDoctorId: staffId,
        bedId,
      }),
      201,
    );
    const admissionId = admissionRes.body.id as string;
    expect(admissionRes.body).toMatchObject({
      patientId,
      admissionSource: 'OPD',
      sourceAppointmentId: appointmentId,
      admittingDoctorId: staffId,
      wardId,
      bedId,
      status: 'Admitted',
    });

    // The bed is actually occupied after admission — both the single-bed read and the ward bed
    // list the front desk uses must reflect it (the bed was Available immediately before).
    const occupiedBed = expectOk(await http.get(`/beds/${bedId}`));
    expect(occupiedBed.body.status).toBe('Occupied');
    const wardBeds = expectOk(await http.get(`/wards/${wardId}/beds`));
    expect(wardBeds.body.data).toEqual([
      expect.objectContaining({
        id: bedId,
        bedNumber: 'A-101',
        status: 'Occupied',
      }),
    ]);
    const admission = expectOk(await http.get(`/admissions/${admissionId}`));
    expect(admission.body).toMatchObject({
      id: admissionId,
      patientId,
      status: 'Admitted',
      bedId,
      wardId,
      sourceAppointmentId: appointmentId,
    });
    // Active-admission worklist (what the ward screen reads) shows this patient in this bed.
    const activeAdmissions = expectOk(await http.get('/admissions/active'));
    expect(activeAdmissions.body).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: admissionId,
          patientDisplayName: 'Anita Sharma',
          bedId,
          status: 'Admitted',
        }),
      ]),
    );

    // The visit is closed: the checked-in appointment completes after admission.
    const completedAppointment = expectOk(
      await http.post(`/appointments/${appointmentId}/complete`, {}),
      200,
    );
    expect(completedAppointment.body.status).toBe('Completed');
    expect(
      expectOk(await http.get(`/appointments/${appointmentId}`)).body.status,
    ).toBe('Completed');

    // --- Ordering: lab + pharmacy + radiology on one order ------------------------------------
    const orderRes = expectOk(
      await http.post('/orders', {
        patientId,
        items: [
          { itemType: 'Lab', itemDescription: 'Complete Blood Count' },
          { itemType: 'Pharmacy', itemDescription: 'Paracetamol 500mg x10' },
          { itemType: 'Radiology', itemDescription: 'Chest X-Ray PA' },
        ],
      }),
      201,
    );
    const orderId = orderRes.body.id as string;
    const items = orderRes.body.items as Array<{
      id: string;
      itemType: string;
      status: string;
    }>;
    expect(orderRes.body.patientId).toBe(patientId);
    expect(items).toHaveLength(3);
    expect(items.every((item) => item.status === 'Pending')).toBe(true);
    const labOrderItem = items.find((i) => i.itemType === 'Lab')!;
    const pharmacyOrderItem = items.find((i) => i.itemType === 'Pharmacy')!;
    const radiologyOrderItem = items.find((i) => i.itemType === 'Radiology')!;

    // --- Stock for pharmacy: category → sub-category → item → vendor → PO → goods receipt -------
    const invCat = expectOk(
      await http.post('/inventory/categories', { name: 'Pharmaceuticals' }),
      201,
    );
    const invSubCat = expectOk(
      await http.post('/inventory/sub-categories', {
        categoryId: invCat.body.id,
        name: 'Analgesics',
      }),
      201,
    );
    const itemRes = expectOk(
      await http.post('/inventory/items', {
        subCategoryId: invSubCat.body.id,
        name: 'Paracetamol 500mg',
        code: 'PARA-500',
        unitOfMeasure: 'tablet',
        salePrice: 2,
      }),
      201,
    );
    const inventoryItemId = itemRes.body.id as string;
    const vendorRes = expectOk(
      await http.post('/inventory/vendors', { name: 'MediSupply Co' }),
      201,
    );
    const poRes = expectOk(
      await http.post('/inventory/purchase-orders', {
        vendorId: vendorRes.body.id,
        items: [{ itemId: inventoryItemId, orderedQuantity: 100, unitCost: 1 }],
      }),
      201,
    );
    const poItem = poRes.body.items[0];
    expectOk(
      await http.post(
        `/inventory/purchase-orders/items/${poItem.id}/goods-receipt`,
        {
          batchNumber: 'B-1001',
          unitCost: 1,
          receivedQuantity: 100,
        },
      ),
      201,
    );

    // Stock on hand is 100 before any dispensing — read from the same stock-balance endpoint the
    // inventory screen uses.
    const stockAfterReceipt = expectOk(
      await http.get(
        `/inventory/purchase-orders/stock-balances?itemId=${inventoryItemId}&limit=10`,
      ),
    );
    expect(stockAfterReceipt.body.data).toHaveLength(1);
    expect(stockAfterReceipt.body.data[0]).toMatchObject({
      itemId: inventoryItemId,
      batchNumber: 'B-1001',
    });
    expect(Number(stockAfterReceipt.body.data[0].availableQuantity)).toBe(100);

    // --- Lab catalog + full workflow (requisition → collect → results → verify) -----------------
    const labCat = expectOk(
      await http.post('/lab/categories', { name: 'Hematology' }),
      201,
    );
    const labTest = expectOk(
      await http.post('/lab/tests', {
        categoryId: labCat.body.id,
        name: 'Complete Blood Count',
        code: 'CBC',
        specimenType: 'Blood',
        price: 300,
      }),
      201,
    );
    const component = expectOk(
      await http.post(`/lab/tests/${labTest.body.id}/components`, {
        name: 'Hemoglobin',
        unit: 'g/dL',
      }),
      201,
    );
    const labReq = expectOk(
      await http.post('/lab/requisitions', {
        orderItemId: labOrderItem.id,
        testId: labTest.body.id,
        specimenType: 'Blood',
      }),
      201,
    );
    expectOk(
      await http.patch(
        `/lab/requisitions/${labReq.body.id}/collect-sample`,
        {},
      ),
    );
    expectOk(
      await http.post(`/lab/requisitions/${labReq.body.id}/results`, {
        componentId: component.body.id,
        value: '13.2',
      }),
      201,
    );
    expectOk(
      await http.patch(`/lab/requisitions/${labReq.body.id}/verify`, {}),
    );
    const verifiedLab = expectOk(
      await http.get(`/lab/requisitions/${labReq.body.id}`),
    );
    expect(verifiedLab.body).toMatchObject({
      id: labReq.body.id,
      orderItemId: labOrderItem.id,
      status: 'Verified',
    });

    // --- Radiology catalog + full workflow ------------------------------------------------------
    const radType = expectOk(
      await http.post('/radiology/types', { name: 'X-Ray' }),
      201,
    );
    const radItem = expectOk(
      await http.post('/radiology/items', {
        imagingTypeId: radType.body.id,
        name: 'Chest X-Ray PA',
        procedureCode: 'XR-CHEST',
        price: 450,
      }),
      201,
    );
    const radReq = expectOk(
      await http.post('/radiology/requisitions', {
        orderItemId: radiologyOrderItem.id,
        imagingItemId: radItem.body.id,
      }),
      201,
    );
    expectOk(
      await http.patch(
        `/radiology/requisitions/${radReq.body.id}/mark-scanned`,
        {},
      ),
    );
    expectOk(
      await http.post(`/radiology/requisitions/${radReq.body.id}/report`, {
        reportText: 'No acute cardiopulmonary abnormality.',
        indication: 'Persistent cough',
      }),
      201,
    );
    expectOk(
      await http.patch(`/radiology/requisitions/${radReq.body.id}/verify`, {}),
    );
    const verifiedRadiology = expectOk(
      await http.get(`/radiology/requisitions/${radReq.body.id}`),
    );
    expect(verifiedRadiology.body).toMatchObject({
      id: radReq.body.id,
      orderItemId: radiologyOrderItem.id,
      status: 'Verified',
    });

    // --- Pharmacy dispensing (stock-backed) → dispense -------------------------------------------
    const DISPENSED_QUANTITY = 10;
    const dispensing = expectOk(
      await http.post('/pharmacy/dispensings', {
        orderItemId: pharmacyOrderItem.id,
        inventoryItemId,
        quantity: DISPENSED_QUANTITY,
      }),
      201,
    );
    expect(dispensing.body).toMatchObject({
      orderItemId: pharmacyOrderItem.id,
      inventoryItemId,
      status: 'Pending',
    });
    expect(Number(dispensing.body.quantity)).toBe(DISPENSED_QUANTITY);
    const dispensed = expectOk(
      await http.patch(
        `/pharmacy/dispensings/${dispensing.body.id}/dispense`,
        {},
      ),
    );
    expect(dispensed.body).toMatchObject({
      id: dispensing.body.id,
      status: 'Dispensed',
      dispensedBy: staffId,
    });

    // Stock is decremented by exactly the dispensed quantity (100 → 90), not merely "some stock
    // changed": read back the same batch through the public stock-balance endpoint.
    const stockAfterDispense = expectOk(
      await http.get(
        `/inventory/purchase-orders/stock-balances?itemId=${inventoryItemId}&limit=10`,
      ),
    );
    expect(stockAfterDispense.body.data).toHaveLength(1);
    expect(stockAfterDispense.body.data[0].batchNumber).toBe('B-1001');
    expect(Number(stockAfterDispense.body.data[0].availableQuantity)).toBe(
      100 - DISPENSED_QUANTITY,
    );

    // The console list views must work too — these are the exact queries the Pharmacy and
    // Radiology pages issue, and both previously 500'd on a non-existent relation join.
    const pharmacyList = expectOk(
      await http.get('/pharmacy/dispensings?page=1&limit=10'),
    );
    expect(pharmacyList.body.data).toHaveLength(1);
    expect(pharmacyList.body.data[0]).toMatchObject({
      id: dispensing.body.id,
      status: 'Dispensed',
      dispensedBy: staffId,
    });
    expect(Number(pharmacyList.body.data[0].quantity)).toBe(DISPENSED_QUANTITY);
    expect(pharmacyList.body.data[0].orderItem.itemDescription).toBe(
      'Paracetamol 500mg x10',
    );
    const radiologyList = expectOk(
      await http.get('/radiology/requisitions?page=1&limit=10'),
    );
    expect(radiologyList.body.data).toHaveLength(1);
    expect(radiologyList.body.data[0]).toMatchObject({
      id: radReq.body.id,
      status: 'Verified',
    });

    // All three completions advanced their order item to Completed (the signal the Order module
    // exposes to the ordering doctor).
    const completedOrder = expectOk(await http.get(`/orders/${orderId}`));
    const completedOrderItems = completedOrder.body.items as Array<{
      id: string;
      itemType: string;
      status: string;
    }>;
    expect(completedOrderItems).toHaveLength(3);
    expect(
      completedOrderItems.every((item) => item.status === 'Completed'),
    ).toBe(true);
    expect(completedOrderItems.map((item) => item.id).sort()).toEqual(
      [labOrderItem.id, pharmacyOrderItem.id, radiologyOrderItem.id].sort(),
    );

    // --- Billing: charge-capture produced one invoice with three lines; pay it -------------------
    const invoicesRes = expectOk(
      await http.get(`/billing/invoices?patientId=${patientId}`),
    );
    expect(invoicesRes.body.data).toHaveLength(1);
    const invoice = invoicesRes.body.data[0];
    // CBC 300 + X-ray 450 + paracetamol 2/unit × 10 dispensed = 20 (Lab/Radiology charge-capture
    // lines are always quantity 1; Pharmacy carries the actual dispensed quantity — §139/§140).
    expect(invoice).toMatchObject({
      patientId,
      status: 'Unpaid',
      subtotal: 300 + 450 + 2 * DISPENSED_QUANTITY,
      discountAmount: 0,
      taxableAmount: 300 + 450 + 2 * DISPENSED_QUANTITY,
      taxAmount: 0,
      totalAmount: 300 + 450 + 2 * DISPENSED_QUANTITY,
      paidAmount: 0,
    });
    expect(invoice.invoiceNumber).toBeGreaterThan(0);

    const detailRes = expectOk(
      await http.get(`/billing/invoices/${invoice.id}`),
    );
    interface InvoiceLine {
      id: string;
      description: string;
      quantity: number;
      unitPrice: number;
      totalAmount: number;
      sourceOrderItemId: string | null;
      taxPercent: number;
      cgstAmount: number;
      sgstAmount: number;
      igstAmount: number;
    }
    const invoiceItems = detailRes.body.items as InvoiceLine[];
    expect(invoiceItems).toHaveLength(3);
    const lineBySourceOrderItem = new Map(
      invoiceItems.map((item) => [item.sourceOrderItemId, item]),
    );
    expect(lineBySourceOrderItem.get(labOrderItem.id)).toMatchObject({
      description: 'Complete Blood Count',
      quantity: 1,
      unitPrice: 300,
      totalAmount: 300,
      taxPercent: 0,
      cgstAmount: 0,
      sgstAmount: 0,
      igstAmount: 0,
    });
    expect(lineBySourceOrderItem.get(radiologyOrderItem.id)).toMatchObject({
      description: 'Chest X-Ray PA',
      quantity: 1,
      unitPrice: 450,
      totalAmount: 450,
      taxPercent: 0,
      cgstAmount: 0,
      sgstAmount: 0,
      igstAmount: 0,
    });
    expect(lineBySourceOrderItem.get(pharmacyOrderItem.id)).toMatchObject({
      description: 'Paracetamol 500mg',
      quantity: DISPENSED_QUANTITY,
      unitPrice: 2,
      totalAmount: 2 * DISPENSED_QUANTITY,
      taxPercent: 0,
      cgstAmount: 0,
      sgstAmount: 0,
      igstAmount: 0,
    });
    // Every line is priced as quantity × unitPrice and the line totals sum to the invoice total.
    for (const line of invoiceItems) {
      expect(line.totalAmount).toBe(line.quantity * line.unitPrice);
    }
    expect(invoiceItems.reduce((sum, line) => sum + line.totalAmount, 0)).toBe(
      invoice.totalAmount,
    );
    expect(detailRes.body.payments).toEqual([]);
    expect(detailRes.body.returns).toEqual([]);

    const payment = expectOk(
      await http.post(`/billing/invoices/${invoice.id}/payments`, {
        amount: invoice.totalAmount,
        paymentMode: 'Cash',
      }),
      201,
    );
    const paymentId = payment.body.id as string;
    expect(payment.body).toMatchObject({
      invoiceId: invoice.id,
      amount: 300 + 450 + 2 * DISPENSED_QUANTITY,
      paymentMode: 'Cash',
      receivedBy: staffId,
    });

    const afterPayment = expectOk(
      await http.get(`/billing/invoices/${invoice.id}`),
    );
    expect(afterPayment.body).toMatchObject({
      status: 'Paid',
      totalAmount: 300 + 450 + 2 * DISPENSED_QUANTITY,
      paidAmount: 300 + 450 + 2 * DISPENSED_QUANTITY,
    });
    expect(afterPayment.body.payments).toHaveLength(1);
    expect(afterPayment.body.payments[0]).toMatchObject({
      id: paymentId,
      invoiceId: invoice.id,
      amount: 300 + 450 + 2 * DISPENSED_QUANTITY,
      paymentMode: 'Cash',
      receivedBy: staffId,
    });
    expect(afterPayment.body.payments[0].receivedAt).toEqual(
      expect.any(String),
    );

    // Charge-capture recovery endpoint: re-running for an already-charged item is a safe no-op.
    const reRun = expectOk(
      await http.post('/billing/invoices/charge-capture', {
        orderItemId: labOrderItem.id,
      }),
      201,
    );
    expect(reRun.body).toEqual({ captured: false, reason: 'already-charged' });

    // --- Ledger: the billing events auto-posted balanced double-entry journals -------------------
    // Read straight from the tenant schema (see LEDGER_ACCOUNT comment): charge-capture recognizes
    // revenue for each of the three lines (AR debit / service revenue credit), and the payment
    // settles AR (cash debit / AR credit). Re-running the no-op charge capture above must not
    // have created a fifth journal.
    const ledgerRows = (await ctx.inTenant(() =>
      ctx.tenantConnection.runInTenantSchema((manager: EntityManager) =>
        manager.query(
          `SELECT j.id AS "journalId", j."sourceType", j."sourceId", j.status,
                  l."accountId", l.debit, l.credit
             FROM journal_entries j
             JOIN journal_lines l ON l."journalId" = j.id
            WHERE j."deletedAt" IS NULL
            ORDER BY j."sourceType", j."sourceId", l."accountId"`,
        ),
      ),
    )) as LedgerJournalRow[];
    const journals = groupLedgerRows(ledgerRows);
    expect(journals).toHaveLength(4);
    expect(journals.every((journal) => journal.status === 'Posted')).toBe(true);
    for (const journal of journals) {
      const debitTotal = journal.lines.reduce(
        (sum, line) => sum + line.debit,
        0,
      );
      const creditTotal = journal.lines.reduce(
        (sum, line) => sum + line.credit,
        0,
      );
      expect(debitTotal).toBe(creditTotal);
    }

    const itemJournals = journals.filter(
      (journal) => journal.sourceType === 'InvoiceItem',
    );
    expect(itemJournals).toHaveLength(3);
    expect(itemJournals.map((journal) => journal.sourceId).sort()).toEqual(
      invoiceItems.map((item) => item.id).sort(),
    );
    for (const journal of itemJournals) {
      const line = invoiceItems.find((item) => item.id === journal.sourceId);
      if (!line) {
        throw new Error(
          `InvoiceItem journal ${journal.id} references unknown invoice item ${journal.sourceId}`,
        );
      }
      expect(journal.lines).toEqual([
        {
          accountId: LEDGER_ACCOUNT.PATIENT_ACCOUNTS_RECEIVABLE,
          debit: line.totalAmount,
          credit: 0,
        },
        {
          accountId: LEDGER_ACCOUNT.PATIENT_SERVICE_REVENUE,
          debit: 0,
          credit: line.totalAmount,
        },
      ]);
    }

    const paymentJournals = journals.filter(
      (journal) => journal.sourceType === 'Payment',
    );
    expect(paymentJournals).toHaveLength(1);
    expect(paymentJournals[0].sourceId).toBe(paymentId);
    expect(paymentJournals[0].lines).toEqual([
      {
        accountId: LEDGER_ACCOUNT.PATIENT_ACCOUNTS_RECEIVABLE,
        debit: 0,
        credit: 300 + 450 + 2 * DISPENSED_QUANTITY,
      },
      {
        accountId: LEDGER_ACCOUNT.CASH_AND_BANK,
        debit: 300 + 450 + 2 * DISPENSED_QUANTITY,
        credit: 0,
      },
    ]);

    // --- HR: employee master + payroll run -------------------------------------------------------
    const employeeRes = expectOk(
      await http.post('/employees', {
        firstName: 'Kiran',
        lastName: 'Joshi',
        joinDate: '2024-01-15',
        employmentType: 'FullTime',
        monthlyBasicSalary: 25000,
        designation: 'Staff Nurse',
      }),
      201,
    );
    const employeeId = employeeRes.body.id as string;
    const payrollRes = expectOk(
      await http.post('/payroll/run', { month: 8, year: 2026 }),
      201,
    );
    expect(payrollRes.body).toHaveLength(1);
    const payslips = expectOk(
      await http.get('/payroll/payslips?page=1&limit=10'),
    );
    expect(payslips.body.data).toHaveLength(1);
    expect(payslips.body.data[0]).toMatchObject({
      employeeId,
      periodMonth: 8,
      periodYear: 2026,
      basicAmount: 25000,
      grossAmount: 25000,
      deductionAmount: 0,
      netAmount: 25000,
      status: 'Draft',
      processedBy: staffId,
    });

    // --- Notifications: appointment + admission creation fired subscribers -------------------------
    // Both notifications are addressed to the staff doctor: the appointment notification only
    // fires because the appointment carries a doctorId, and the admission notification carries the
    // admitting doctor. Unread count is exact for this fresh tenant.
    const notifications = expectOk(await http.get('/notifications/summary'));
    expect(notifications.body.unreadCount).toBe(2);
    const notificationTitles = (
      notifications.body.recentNotifications as Array<{
        title: string;
        recipientAccountId: string;
        isRead: boolean;
      }>
    ).map((notification) => notification.title);
    expect(notificationTitles).toHaveLength(2);
    expect(notificationTitles).toEqual(
      expect.arrayContaining([
        'New Appointment Scheduled',
        'New Patient Admission',
      ]),
    );
    expect(
      (
        notifications.body.recentNotifications as Array<{
          recipientAccountId: string;
          isRead: boolean;
        }>
      ).every(
        (notification) =>
          notification.recipientAccountId === staffId && !notification.isRead,
      ),
    ).toBe(true);

    // --- Reporting: outbox-dispatched events reflect the walk -------------------------------------
    // The dispatcher process is not running in the test process, so materialize deterministically
    // via its exported synchronous entry point (looped to drain multiple batches) rather than
    // sleeping or polling. A second immediate call must find nothing left to do.
    const schemaName = `tenant_${ctx.tenantId}`;
    const flushed = await drainOutbox(schemaName);
    expect(flushed).toBeGreaterThan(0);
    expect(await dispatchTenant(schemaName)).toBe(0);

    const outboxRows = (await ctx.inTenant(() =>
      ctx.tenantConnection.runInTenantSchema((manager: EntityManager) =>
        manager.query(
          `SELECT kind, status, COUNT(*)::int AS count
             FROM outbox_events
            GROUP BY kind, status
            ORDER BY kind, status`,
        ),
      ),
    )) as Array<{ kind: string; status: string; count: number }>;
    // Every outbox row (Audit and Reporting) was materialized exactly once; nothing left Pending
    // and nothing Failed.
    expect(outboxRows.filter((row) => row.status !== 'Processed')).toEqual([]);
    const outboxCountByKind = new Map(
      outboxRows.map((row) => [row.kind, row.count]),
    );
    // 5 reporting events: OrderPlaced, PatientAdmitted, BedTransferred (admission writes its
    // initial bed_transfers row, a reporting-subscriber-mapped entity), InvoiceCreated (the
    // auto-created charge-capture invoice) and PaymentRecorded.
    expect(outboxCountByKind.get('Reporting')).toBe(5);
    expect(outboxCountByKind.get('Audit')).toBeGreaterThan(0);
    expect(flushed).toBe(outboxRows.reduce((sum, row) => sum + row.count, 0));

    // Audit rows materialized too: one audit_records row per drained Audit outbox row.
    const [auditCounts] = (await ctx.inTenant(() =>
      ctx.tenantConnection.runInTenantSchema((manager: EntityManager) =>
        manager.query(`SELECT COUNT(*)::int AS count FROM audit_records`),
      ),
    )) as Array<{ count: number }>;
    expect(auditCounts.count).toBe(outboxCountByKind.get('Audit'));

    // Exact event counts for the walk: one each of OrderPlaced, PatientAdmitted, BedTransferred,
    // InvoiceCreated and PaymentRecorded. Summed across the window so a UTC-midnight boundary
    // inside the run cannot make the assertion flaky.
    const dayOffset = (days: number) =>
      new Date(Date.now() + days * 24 * 60 * 60 * 1000)
        .toISOString()
        .slice(0, 10);
    const range = `from=${dayOffset(-1)}&to=${dayOffset(1)}`;

    const eventCountsRes = expectOk(
      await http.get(`/reporting/dashboard/event-counts?${range}`),
    );
    const eventCountsByType: Record<string, number> = {};
    for (const row of eventCountsRes.body as Array<{
      date: string;
      eventType: string;
      count: number;
    }>) {
      expect(row.count).toBe(1);
      eventCountsByType[row.eventType] =
        (eventCountsByType[row.eventType] ?? 0) + row.count;
    }
    expect(eventCountsByType).toEqual({
      BedTransferred: 1,
      InvoiceCreated: 1,
      OrderPlaced: 1,
      PatientAdmitted: 1,
      PaymentRecorded: 1,
    });

    const overviewRes = expectOk(
      await http.get(`/reporting/dashboard/overview?${range}`),
    );
    expect(overviewRes.body.totalEvents).toBe(5);
    expect(overviewRes.body.eventCountsByType).toEqual([
      { eventType: 'BedTransferred', count: 1 },
      { eventType: 'InvoiceCreated', count: 1 },
      { eventType: 'OrderPlaced', count: 1 },
      { eventType: 'PatientAdmitted', count: 1 },
      { eventType: 'PaymentRecorded', count: 1 },
    ]);
    // Revenue dashboard reads the same events: collected = the one 770 payment, nothing returned.
    expect(overviewRes.body.revenueSummary).toEqual({
      netAmount: 300 + 450 + 2 * DISPENSED_QUANTITY,
      paymentsCollected: 300 + 450 + 2 * DISPENSED_QUANTITY,
      refundsIssued: 0,
      paymentCount: 1,
      returnCount: 0,
    });

    // Each event references the row the walk actually created (not just "an event of this type").
    // InvoiceCreated is emitted at invoice INSERT, before charge capture appends its lines, so it
    // carries the creation-time state; the final invoice totals are asserted on the invoice above.
    const eventsRes = expectOk(
      await http.get(`/reporting/events?${range}&limit=50`),
    );
    const reportingEvents = eventsRes.body.data as Array<{
      eventType: string;
      entityId: string;
      payload: Record<string, unknown>;
    }>;
    expect(reportingEvents).toHaveLength(5);
    const eventByType = new Map(
      reportingEvents.map((event) => [event.eventType, event]),
    );
    expect(eventByType.get('OrderPlaced')).toMatchObject({
      entityId: orderId,
      payload: { orderId, patientId },
    });
    expect(eventByType.get('PatientAdmitted')).toMatchObject({
      entityId: admissionId,
      payload: { admissionId, patientId, wardId, bedId },
    });
    // Admission also writes its initial bed_transfers row (fromBedId null → the bed being
    // occupied), which the reporting subscriber maps to BedTransferred.
    const bedTransferredEvent = eventByType.get('BedTransferred');
    expect(bedTransferredEvent).toMatchObject({
      payload: { admissionId, fromBedId: null, toBedId: bedId },
    });
    expect(bedTransferredEvent?.entityId).toBe(
      bedTransferredEvent?.payload.bedTransferId,
    );
    expect(eventByType.get('InvoiceCreated')).toMatchObject({
      entityId: invoice.id,
      payload: {
        invoiceId: invoice.id,
        patientId,
        invoiceNumber: invoice.invoiceNumber,
      },
    });
    expect(eventByType.get('PaymentRecorded')).toMatchObject({
      entityId: paymentId,
      payload: {
        paymentId,
        invoiceId: invoice.id,
        amount: 300 + 450 + 2 * DISPENSED_QUANTITY,
        paymentMode: 'Cash',
      },
    });
  }, 120_000);

  it('provisions a tenant end-to-end without the audit subscriber aborting the save', async () => {
    // A real platform-scoped token: the audit subscriber fires on the `tenants` INSERT, and its
    // write must never poison the save transaction (regression: it used to write into
    // public.audit_records and, after the public-schema cleanup, threw and rolled back the whole
    // provisioning, which then failed the tenant_roles FK).
    const platformToken = await signTestToken({
      sub: staffId,
      hospitalId: ctx.tenantId,
      permissions: [...BASIC_PERMISSIONS, 'system-admin.tenants.manage'],
    });

    const response = await request(app.getHttpServer())
      .post('/tenants')
      .set('Authorization', `Bearer ${platformToken}`)
      .send({
        hospitalId: 'test_mvp_tenant',
        hospitalName: 'MVP Tenant',
        packageCode: 'basic',
      });
    expect(response.status).toBe(201);
    expect(response.body.packageCode).toBe('basic');

    const fetched = await request(app.getHttpServer())
      .get('/tenants/test_mvp_tenant')
      .set('Authorization', `Bearer ${platformToken}`);
    expect(fetched.status).toBe(200);
    expect(fetched.body.hospitalName).toBe('MVP Tenant');

    await ctx.dataSource.query(
      `DROP SCHEMA IF EXISTS "tenant_test_mvp_tenant" CASCADE`,
    );
    await ctx.dataSource.query(`DROP ROLE IF EXISTS "tenant_test_mvp_tenant"`);
    await ctx.dataSource.query(`DELETE FROM tenants WHERE "hospitalId" = $1`, [
      'test_mvp_tenant',
    ]);
  });
});
