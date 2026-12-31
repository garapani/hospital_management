import { INestApplicationContext, Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DataSource, EntityManager, In } from 'typeorm';
import { TenantContextService } from '@hospital/tenant-context';
import { AppModule } from '../app/app.module.js';
import { getDemoHospitalAdminConfig } from './seed-initial-setup.js';
import { TenantProvisioningService } from './tenant-provisioning.service.js';
import { TenantConnectionService } from './tenant-connection.service.js';
import { SubscriptionBillingService } from '../platform-billing/subscription-billing.service.js';
import { Tenant } from '../tenants/entities/tenant.entity.js';
import { PatientsService } from '../patients/patients.service.js';
import { AccountsService } from '../accounts/accounts.service.js';
import { AppointmentsService } from '../appointments/appointments.service.js';
import { VitalsService } from '../clinical/vitals/vitals.service.js';
import { EncountersService } from '../clinical/encounters/encounters.service.js';
import { AdmissionsService } from '../admissions/admissions.service.js';
import { MasterDataService } from '../master-data/master-data.service.js';
import { InventoryCatalogService } from '../inventory/inventory-catalog.service.js';
import { InventoryProcurementService } from '../inventory/inventory-procurement.service.js';
import { LabCatalogService } from '../lab/lab-catalog.service.js';
import { LabWorkflowService } from '../lab/lab-workflow.service.js';
import { RadiologyCatalogService } from '../radiology/radiology-catalog.service.js';
import { RadiologyWorkflowService } from '../radiology/radiology-workflow.service.js';
import { PharmacyDispensingService } from '../pharmacy/pharmacy-dispensing.service.js';
import { OrdersService } from '../orders/orders.service.js';
import { EmployeeService } from '../employee/employee.service.js';
import { PayrollService } from '../payroll/payroll.service.js';
import { InsuranceClaimsService } from '../insurance/insurance-claims.service.js';
import { Patient } from '../patients/entities/patient.entity.js';
import { HsnSacTaxRatesService } from '../billing/hsn-sac-tax-rates.service.js';
import { HsnSacTaxRate } from '../billing/entities/hsn-sac-tax-rate.entity.js';
import type { HsnSacCategory } from '../billing/entities/hsn-sac-tax-rate.entity.js';
import type { PatientConsentDecisionDto } from '../patients/dto/patient-consent.dto.js';
import { PLATFORM_TENANT_ID } from '../tenants/platform-tenant.js';

const logger = new Logger('SeedDemoData');

/**
 * Seeds realistic demo data for the demo hospital so the MVP launch/demo isn't an empty shell:
 * a ward with beds, patients, appointments, a full visit record (vitals + encounter), an
 * admission, an order whose Lab/Pharmacy/Radiology items are driven through completion — which
 * exercises the REAL charge-capture subscriber into a patient invoice — plus employees and a
 * payroll run.
 *
 * The app is booted (not services hand-wired) precisely so the charge-capture and notification
 * subscribers are live; the seed would otherwise silently skip auto-billing.
 *
 * Idempotent: staff accounts are ensured on every run (skipped when the username already exists);
 * reference/catalog data (including HSN/SAC tax rates) and the demo doctor's schedules/leaves are
 * ensured per entry on every run; DPDP consent decisions for the three onboarding patients are
 * topped up on every run without overwriting existing rows; only the remaining business data is
 * gated on the demo schema having no patients yet.
 */

/** Demo staff accounts: one per operational role so every Basic feature has a working login. */
const DEMO_STAFF: Array<{
  username: string;
  roleName: string;
  displayName: string;
  password?: string;
}> = [
  {
    username: 'nurseuser',
    roleName: 'Nurse',
    displayName: 'Demo Nurse',
    password: process.env['DEMO_NURSE_PASSWORD'] ?? 'Nurseuser@123!',
  },
  {
    username: 'doctoruser',
    roleName: 'Doctor',
    displayName: 'Demo Doctor',
    password: process.env['DEMO_DOCTOR_PASSWORD'] ?? 'Doctoruser@123!',
  },
  {
    username: 'receptionist',
    roleName: 'Receptionist / Front Desk',
    displayName: 'Demo Receptionist',
    password: process.env['DEMO_RECEPTIONIST_PASSWORD'] ?? 'Receptionist@123!',
  },
  {
    username: 'accountuser',
    roleName: 'Billing/Accounts Staff',
    displayName: 'Demo Accounts Staff',
    password: process.env['DEMO_ACCOUNT_PASSWORD'] ?? 'Accountuser@123!',
  },
  { username: 'demo.doctor', roleName: 'Doctor', displayName: 'Demo Doctor' },
  {
    username: 'demo.lab',
    roleName: 'Lab Technician',
    displayName: 'Demo Lab Technician',
  },
  {
    username: 'demo.radiology',
    roleName: 'Radiology Technician',
    displayName: 'Demo Radiology Technician',
  },
  {
    username: 'demo.pharmacy',
    roleName: 'Pharmacist',
    displayName: 'Demo Pharmacist',
  },
  {
    username: 'demo.inventory',
    roleName: 'Inventory/Store Manager',
    displayName: 'Demo Inventory Manager',
  },
  {
    username: 'demo.billing',
    roleName: 'Billing/Accounts Staff',
    displayName: 'Demo Billing Staff',
  },
  { username: 'demo.nurse', roleName: 'Nurse', displayName: 'Demo Nurse' },
  {
    username: 'demo.helpdesk',
    roleName: 'Helpdesk Agent',
    displayName: 'Demo Helpdesk Agent',
  },
  {
    username: 'demo.hr',
    roleName: 'HR/Payroll Admin',
    displayName: 'Demo HR/Payroll Admin',
  },
  {
    username: 'demo.audit',
    roleName: 'Auditor/Compliance',
    displayName: 'Demo Auditor',
  },
];

export function demoStaffPassword(): string {
  return process.env['DEMO_STAFF_PASSWORD'] ?? 'Demo@123!';
}

/** Synthetic doctor id the demo seed uses for encounters, orders, schedules and leaves. */
export const DEMO_DOCTOR_ID = '00000000-0000-4000-8000-0000000000e1';

/** Demo doctor working hours (0 = Sunday .. 6 = Saturday): weekday clinic plus Saturday morning. */
const DEMO_DOCTOR_SCHEDULES: Array<{
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  slotDurationMinutes: number;
}> = [
  {
    dayOfWeek: 1,
    startTime: '09:00',
    endTime: '17:00',
    slotDurationMinutes: 30,
  },
  {
    dayOfWeek: 2,
    startTime: '09:00',
    endTime: '17:00',
    slotDurationMinutes: 30,
  },
  {
    dayOfWeek: 3,
    startTime: '09:00',
    endTime: '17:00',
    slotDurationMinutes: 30,
  },
  {
    dayOfWeek: 4,
    startTime: '09:00',
    endTime: '17:00',
    slotDurationMinutes: 30,
  },
  {
    dayOfWeek: 5,
    startTime: '09:00',
    endTime: '17:00',
    slotDurationMinutes: 30,
  },
  {
    dayOfWeek: 6,
    startTime: '09:00',
    endTime: '13:00',
    slotDurationMinutes: 30,
  },
];

/** Fixed-date demo leaves: one full-day and one partial-day. */
const DEMO_DOCTOR_LEAVES: Array<{
  leaveDate: string;
  startTime?: string;
  endTime?: string;
  reason: string;
}> = [
  { leaveDate: '2027-01-15', reason: 'Conference leave (full day)' },
  {
    leaveDate: '2027-01-20',
    startTime: '14:00',
    endTime: '17:00',
    reason: 'CME session (afternoon)',
  },
];

/** Illustrative Indian GST catalog for the demo tenant (medicines/devices 12%; hospital services nil). */
const DEMO_HSN_SAC_RATES: Array<{
  code: string;
  description: string;
  ratePercent: number;
  category: HsnSacCategory;
}> = [
  {
    code: '30049099',
    description: 'Medicaments — Paracetamol 500mg and other formulations',
    ratePercent: 12,
    category: 'HSN',
  },
  {
    code: '90189099',
    description: 'Medical/surgical instruments and appliances',
    ratePercent: 12,
    category: 'HSN',
  },
  {
    code: '999311',
    description: 'Inpatient hospital services',
    ratePercent: 0,
    category: 'SAC',
  },
  {
    code: '999312',
    description: 'Outpatient and consultation services',
    ratePercent: 0,
    category: 'SAC',
  },
];

/** Phones of the three onboarding patients created by seedDemoData (reserved range). */
const DEMO_PATIENT_PHONES = ['9811000001', '9811000002', '9811000003'] as const;

/**
 * DPDP consent decisions the demo seed captures for the onboarding patients. Marketing is
 * explicitly opted out for two of the three and opted in for the third, so both states are
 * demonstrable; no decision is ever implied by absence of a row.
 */
const DEMO_PATIENT_CONSENTS: Record<string, PatientConsentDecisionDto[]> = {
  '9811000001': [
    { consentType: 'Registration', granted: true },
    { consentType: 'Treatment', granted: true },
    { consentType: 'Marketing', granted: false },
  ],
  '9811000002': [
    { consentType: 'Registration', granted: true },
    { consentType: 'Treatment', granted: true },
    { consentType: 'Marketing', granted: false },
  ],
  '9811000003': [
    { consentType: 'Registration', granted: true },
    { consentType: 'Treatment', granted: true },
    { consentType: 'Marketing', granted: true },
  ],
};

/** How many existing patients the fallback consents target when no onboarding patient exists. */
const DEMO_CONSENT_FALLBACK_PATIENT_COUNT = 3;

/** Baseline demo decisions for a patient with no specific onboarding mapping (index 0..2). */
function demoConsentDecisionsFor(index: number): PatientConsentDecisionDto[] {
  return [
    { consentType: 'Registration', granted: true },
    { consentType: 'Treatment', granted: true },
    { consentType: 'Marketing', granted: index === 2 },
  ];
}

/** Normalizes a Postgres `date` value (TypeORM may hand back a string or a Date) to YYYY-MM-DD. */
function toDateOnly(value: unknown): string {
  return value instanceof Date
    ? value.toISOString().slice(0, 10)
    : String(value).slice(0, 10);
}

/**
 * Ensures the demo HSN/SAC tax-rate catalog exists. Reference data: checked per code on every
 * run, including an already-seeded tenant. Existing codes — including soft-deleted ones, so a
 * rerun can't trip the unique code constraint — are left untouched.
 */
export async function ensureDemoHsnSacRates(
  hsnSacTaxRates: HsnSacTaxRatesService,
  tenantConnection: TenantConnectionService,
): Promise<{ created: string[] }> {
  const existingCodes = new Set(
    (
      await tenantConnection.runInTenantSchema((manager) =>
        manager
          .getRepository(HsnSacTaxRate)
          .find({ withDeleted: true, select: { code: true } }),
      )
    ).map((row) => row.code),
  );
  const created: string[] = [];
  for (const rate of DEMO_HSN_SAC_RATES) {
    if (existingCodes.has(rate.code)) continue;
    await hsnSacTaxRates.create(rate);
    created.push(rate.code);
  }
  if (created.length > 0) {
    logger.log(`✓ Ensured demo HSN/SAC tax rates: ${created.join(', ')}`);
  }
  return { created };
}

/**
 * Ensures the demo doctor's weekly working hours and demo leaves exist. Schedules are upserted by
 * (doctor, day, startTime); leaves have no natural unique key, so an existing leave with the same
 * date/time range is treated as present. Safe to run on every seed and against an already-seeded
 * tenant.
 */
export async function ensureDemoDoctorAvailability(
  appointments: AppointmentsService,
  doctorId: string = DEMO_DOCTOR_ID,
): Promise<{ schedulesEnsured: number; leavesCreated: number }> {
  for (const schedule of DEMO_DOCTOR_SCHEDULES) {
    await appointments.upsertDoctorSchedule(doctorId, schedule);
  }
  const existingLeaves = await appointments.listDoctorLeaves(doctorId);
  let leavesCreated = 0;
  for (const leave of DEMO_DOCTOR_LEAVES) {
    const alreadyExists = existingLeaves.some(
      (row) =>
        toDateOnly(row.leaveDate) === leave.leaveDate &&
        (row.startTime ?? null) === (leave.startTime ?? null) &&
        (row.endTime ?? null) === (leave.endTime ?? null),
    );
    if (alreadyExists) continue;
    await appointments.createDoctorLeave(doctorId, leave);
    leavesCreated += 1;
  }
  if (leavesCreated > 0) {
    logger.log(
      `✓ Ensured demo doctor availability: ${DEMO_DOCTOR_SCHEDULES.length} weekly schedules, ${leavesCreated} leave(s) created.`,
    );
  }
  return { schedulesEnsured: DEMO_DOCTOR_SCHEDULES.length, leavesCreated };
}

/**
 * Captures DPDP consent decisions for demo patients. Targets the three onboarding patients by
 * their reserved phone numbers; on an already-seeded demo tenant that never ran the onboarding
 * block (so those patients don't exist), falls back to the first few active patients ordered by
 * patientNo, so the demo still has consent coverage. Both target sets are stable across runs, and
 * a patient that already has any consent rows is left untouched (a manual capture in the demo
 * tenant is never overwritten), so re-running is a no-op.
 */
export async function ensureDemoPatientConsents(
  patients: PatientsService,
  tenantConnection: TenantConnectionService,
): Promise<{ patientsCovered: number }> {
  const onboardingPatients = await tenantConnection.runInTenantSchema(
    (manager) =>
      manager.getRepository(Patient).find({
        where: { phoneNumber: In([...DEMO_PATIENT_PHONES]), isActive: true },
      }),
  );
  const targets: Array<{
    patient: Patient;
    decisions: PatientConsentDecisionDto[];
  }> =
    onboardingPatients.length > 0
      ? onboardingPatients.map((patient) => ({
          patient,
          decisions:
            DEMO_PATIENT_CONSENTS[patient.phoneNumber ?? ''] ??
            demoConsentDecisionsFor(0),
        }))
      : (
          await tenantConnection.runInTenantSchema((manager) =>
            manager.getRepository(Patient).find({
              where: { isActive: true },
              order: { patientNo: 'ASC' },
              take: DEMO_CONSENT_FALLBACK_PATIENT_COUNT,
            }),
          )
        ).map((patient, index) => ({
          patient,
          decisions: demoConsentDecisionsFor(index),
        }));

  let patientsCovered = 0;
  for (const { patient, decisions } of targets) {
    const existing = await patients.getConsents(patient.id);
    if (existing.length > 0) continue;
    await patients.updateConsents(patient.id, { consents: decisions });
    patientsCovered += 1;
    logger.log(
      `✓ Captured demo DPDP consent decisions for patient ${patient.patientNo}`,
    );
  }
  return { patientsCovered };
}

/**
 * Ensures reference/catalog data exists — ward+beds, a department, the inventory item catalog,
 * lab test catalog, radiology catalog, insurance payers, and HSN/SAC tax rates. Idempotent per entry (checked by
 * its own natural key: code, or name where there's no code), independent of whether the tenant
 * already has patients/orders/etc. — unlike seedDemoData's business-data block below (gated behind
 * "no patients yet"), this is safe to call on every run, including a demo tenant that's already
 * been used for manual testing. Must run inside an active TenantContextService.run(...) call, same
 * as every other tenant-scoped service call in this file.
 */
export async function seedCatalogData(app: INestApplicationContext) {
  const masterData = app.get(MasterDataService);
  const inventoryCatalog = app.get(InventoryCatalogService);
  const labCatalog = app.get(LabCatalogService);
  const radiologyCatalog = app.get(RadiologyCatalogService);
  const insuranceClaims = app.get(InsuranceClaimsService);

  // --- Ward + beds -----------------------------------------------------------------------
  let ward = (await masterData.listWards({})).data.find(
    (w) => w.wardCode === 'W-GEN',
  );
  if (!ward) {
    ward = await masterData.createWard({
      wardCode: 'W-GEN',
      wardName: 'General Ward',
      wardType: 'General',
      bedCapacity: 20,
    });
    logger.log('✓ Created ward: General Ward (W-GEN)');
  }
  const existingBeds = (await masterData.listBedsByWard(ward.id, {})).data;
  let bed1 = existingBeds.find((b) => b.bedNumber === 'G-101');
  if (!bed1) {
    bed1 = await masterData.createBed({
      wardId: ward.id,
      bedNumber: 'G-101',
      bedType: 'General',
    });
  }
  let bed2 = existingBeds.find((b) => b.bedNumber === 'G-102');
  if (!bed2) {
    bed2 = await masterData.createBed({
      wardId: ward.id,
      bedNumber: 'G-102',
      bedType: 'General',
    });
  }

  // --- Department --------------------------------------------------------------------------
  if (
    !(await masterData.listDepartments({})).data.some(
      (d) => d.departmentCode === 'GEN-MED',
    )
  ) {
    await masterData.createDepartment({
      departmentCode: 'GEN-MED',
      departmentName: 'General Medicine',
      isAppointmentApplicable: true,
    });
    logger.log('✓ Created department: General Medicine (GEN-MED)');
  }

  // --- Inventory catalog ---------------------------------------------------------------------
  let pharmaCat = (await inventoryCatalog.listCategories()).find(
    (c) => c.name === 'Pharmaceuticals',
  );
  if (!pharmaCat) {
    pharmaCat = await inventoryCatalog.createCategory({
      name: 'Pharmaceuticals',
    });
  }
  let analgesics = (
    await inventoryCatalog.listSubCategoriesByCategory(pharmaCat.id, {})
  ).data.find((s) => s.name === 'Analgesics');
  if (!analgesics) {
    analgesics = await inventoryCatalog.createSubCategory({
      categoryId: pharmaCat.id,
      name: 'Analgesics',
      isConsumable: true,
    });
  }
  let paracetamol = (
    await inventoryCatalog.listItemsBySubCategory(analgesics.id, {})
  ).data.find((i) => i.code === 'PARA-500');
  if (!paracetamol) {
    paracetamol = await inventoryCatalog.createItem({
      subCategoryId: analgesics.id,
      name: 'Paracetamol 500mg',
      code: 'PARA-500',
      unitOfMeasure: 'tablet',
      reorderLevel: 100,
      minimumStock: 50,
      salePrice: 2,
    });
  }
  let vendor = (await inventoryCatalog.listVendors({})).data.find(
    (v) => v.name === 'MediSupply Co',
  );
  if (!vendor) {
    vendor = await inventoryCatalog.createVendor({
      name: 'MediSupply Co',
      phone: '011-40000001',
    });
  }

  // --- Lab catalog -----------------------------------------------------------------------
  let hemaCat = (await labCatalog.listCategories()).find(
    (c) => c.name === 'Hematology',
  );
  if (!hemaCat) {
    hemaCat = await labCatalog.createCategory({ name: 'Hematology' });
  }
  let cbc = (await labCatalog.listTestsByCategory(hemaCat.id)).find(
    (t) => t.code === 'CBC',
  );
  if (!cbc) {
    cbc = await labCatalog.createTest({
      categoryId: hemaCat.id,
      name: 'Complete Blood Count',
      code: 'CBC',
      specimenType: 'Blood',
      price: 300,
    });
  }
  let hb = (await labCatalog.listComponentsByTest(cbc.id)).find(
    (c) => c.name === 'Hemoglobin',
  );
  if (!hb) {
    // Numeric range set (unlike the original demo seed) so the Enter Results screen's entry-time
    // abnormal-range warning has real data to demonstrate against.
    hb = await labCatalog.createComponent(cbc.id, {
      name: 'Hemoglobin',
      unit: 'g/dL',
      referenceRangeLow: 12,
      referenceRangeHigh: 16,
    });
  }

  // --- Radiology catalog -------------------------------------------------------------------
  let xrayType = (await radiologyCatalog.listTypes()).find(
    (t) => t.name === 'X-Ray',
  );
  if (!xrayType) {
    xrayType = await radiologyCatalog.createType({ name: 'X-Ray' });
  }
  let chestXray = (await radiologyCatalog.listItemsByType(xrayType.id)).find(
    (i) => i.procedureCode === 'XR-CHEST',
  );
  if (!chestXray) {
    chestXray = await radiologyCatalog.createItem({
      imagingTypeId: xrayType.id,
      name: 'Chest X-Ray PA',
      procedureCode: 'XR-CHEST',
      price: 450,
    });
  }

  // --- Insurance payers --------------------------------------------------------------------
  const existingPayers = await insuranceClaims.listPayers();
  if (!existingPayers.some((p) => p.name === 'CGHS')) {
    await insuranceClaims.createPayer({ name: 'CGHS', type: 'Government' });
    logger.log('✓ Created insurance payer: CGHS (Government)');
  }
  if (!existingPayers.some((p) => p.name === 'Star Health')) {
    await insuranceClaims.createPayer({ name: 'Star Health', type: 'Private' });
    logger.log('✓ Created insurance payer: Star Health (Private)');
  }

  // --- HSN/SAC tax rates (GST catalog) ------------------------------------------------------
  const hsnSacTaxRates = app.get(HsnSacTaxRatesService);
  const tenantConnection = app.get(TenantConnectionService);
  await ensureDemoHsnSacRates(hsnSacTaxRates, tenantConnection);

  logger.log(
    '✓ Catalog/reference data ensured: ward+beds, department, inventory/lab/radiology catalogs, insurance payers, HSN/SAC tax rates.',
  );

  return {
    ward,
    bed1,
    bed2,
    pharmaCat,
    analgesics,
    paracetamol,
    vendor,
    hemaCat,
    cbc,
    hb,
    xrayType,
    chestXray,
  };
}

/**
 * Boots the app, ensures the demo tenant's schema is provisioned, and runs `work` inside its
 * tenant context — the boilerplate shared by every demo-seeding entry point (seedDemoData,
 * seedDemoCatalog). Booting the real app (not hand-wiring services) matters here: it keeps the
 * charge-capture and notification subscribers live, so business-data seeding doesn't silently skip
 * auto-billing.
 */
export async function bootAndRunInDemoTenant(
  correlationId: string,
  work: (app: INestApplicationContext) => Promise<void>,
): Promise<void> {
  const demoConfig = getDemoHospitalAdminConfig();
  const tenantId = demoConfig.tenantId;
  if (tenantId === PLATFORM_TENANT_ID) {
    throw new Error('Demo seeding is not allowed against the platform tenant');
  }

  const app: INestApplicationContext =
    await NestFactory.createApplicationContext(AppModule, {
      // Keep app-boot noise out, but let the seeding Logger lines through.
      logger: ['log', 'warn', 'error'],
    });
  try {
    const tenantContext = app.get(TenantContextService);
    const tenantProvisioning = app.get(TenantProvisioningService);
    await tenantProvisioning.provisionTenantSchema(tenantId);

    await tenantContext.run({ tenantId, correlationId }, () => work(app));
  } finally {
    await app.close();
  }
}

/** Seeds only the reference/catalog data (ward+beds, department, inventory/lab/radiology
 *  catalogs, insurance payers) — safe to run standalone, any time, including against a demo
 *  tenant that already has patients/orders from manual testing. See seedCatalogData's own doc
 *  comment for exactly what it covers and its idempotency guarantee. */
export async function seedDemoCatalog(): Promise<void> {
  await bootAndRunInDemoTenant('seed-demo-catalog', async (app) => {
    await seedCatalogData(app);
  });
}

export async function seedDemoData(): Promise<void> {
  const demoConfig = getDemoHospitalAdminConfig();
  const tenantId = demoConfig.tenantId;
  await bootAndRunInDemoTenant('seed-demo-data', async (app) => {
    const tenantConnection = app.get(TenantConnectionService);

    {
      // Staff accounts are ensured on every run (idempotent per username) so the demo always
      // has role-appropriate logins for every Basic feature, even after a data re-seed.
      const accounts = app.get(AccountsService);
      for (const staff of DEMO_STAFF) {
        const existing = await accounts.findByUsernameWithRoles(staff.username);
        if (existing) {
          continue;
        }
        await accounts.createStaffAccount({
          username: staff.username,
          email: `${staff.username}@hospital.local`,
          displayName: staff.displayName,
          password: staff.password ?? demoStaffPassword(),
          roleName: staff.roleName,
          needsPasswordUpdate: false,
        });
        logger.log(
          `✓ Created demo staff account: ${staff.username} (${staff.roleName})`,
        );
      }

      // --- SaaS Subscription & Invoice -----------------------------------------------------------
      const dataSource = app.get(DataSource);
      const tenantRepo = dataSource.getRepository(Tenant);
      // hospitalName/packageCode come from the same getDemoHospitalAdminConfig() seed-initial-
      // setup.ts uses — this seeder previously hardcoded its own divergent copy ('Demo
      // Hospital'/'basic' vs the canonical 'enterprise'), and since a tenant registry row is
      // never reconciled once it exists (only created if absent), running this seeder before
      // seed-initial-setup on a fresh environment permanently pinned the demo tenant to Basic,
      // silently hiding the Lab/Radiology/Inventory data this very seeder creates behind
      // PackagesService.filterPermissions's module gating.
      let demoTenant = await tenantRepo.findOne({
        where: { hospitalId: tenantId },
      });
      if (!demoTenant) {
        demoTenant = tenantRepo.create({
          hospitalId: tenantId,
          hospitalName: demoConfig.hospitalName,
          status: 'active',
          packageCode: demoConfig.packageCode,
          activatedAt: new Date(),
        });
        await tenantRepo.save(demoTenant);
      }

      const billing = app.get(SubscriptionBillingService);
      const existingSub = await billing.getSubscription(tenantId);
      if (!existingSub) {
        await billing.subscribe(tenantId, 'monthly');
        await billing.issueInvoice(tenantId);
        logger.log(
          `✓ Seeded SaaS subscription & open invoice for tenant: ${tenantId}`,
        );
      }

      // Reference/catalog data is ensured unconditionally, before the patient-count gate below —
      // it's idempotent per entry and independent of whether business data has already been
      // seeded, unlike everything from here down.
      const catalog = await seedCatalogData(app);

      // Doctor working hours/leaves are configuration, not business volume — ensured on every
      // run like the catalog above, including against an already-seeded demo tenant.
      await ensureDemoDoctorAvailability(app.get(AppointmentsService));

      // Count must run inside the tenant schema — a bare repository count() queries the
      // default search_path (public) and would see the legacy public tables, not the demo.
      const existingCount = await tenantConnection.runInTenantSchema(
        (manager: EntityManager) => manager.getRepository(Patient).count(),
      );
      if (existingCount > 0) {
        logger.log(
          `Demo tenant already has ${existingCount} patients — skipping demo seeding.`,
        );
        // Consent coverage is per-patient and must not be skipped just because business data
        // was seeded earlier — top it up for the known demo patients before returning.
        await ensureDemoPatientConsents(
          app.get(PatientsService),
          tenantConnection,
        );
        return;
      }

      const patients = app.get(PatientsService);
      const appointments = app.get(AppointmentsService);
      const vitals = app.get(VitalsService);
      const encounters = app.get(EncountersService);
      const admissions = app.get(AdmissionsService);
      const inventoryProcurement = app.get(InventoryProcurementService);
      const labWorkflow = app.get(LabWorkflowService);
      const radiologyWorkflow = app.get(RadiologyWorkflowService);
      const pharmacy = app.get(PharmacyDispensingService);
      const orders = app.get(OrdersService);
      const employeesService = app.get(EmployeeService);
      const payroll = app.get(PayrollService);

      const DOCTOR_ID = DEMO_DOCTOR_ID;

      // --- Patients ------------------------------------------------------------------------
      const anita = await patients.create({
        firstName: 'Anita',
        lastName: 'Sharma',
        gender: 'Female',
        dateOfBirth: '1985-04-12',
        phoneNumber: '9811000001',
      });
      const ravi = await patients.create({
        firstName: 'Ravi',
        lastName: 'Kumar',
        gender: 'Male',
        dateOfBirth: '1978-11-02',
        phoneNumber: '9811000002',
      });
      const meera = await patients.create({
        firstName: 'Meera',
        lastName: 'Iyer',
        gender: 'Female',
        dateOfBirth: '1992-06-25',
        phoneNumber: '9811000003',
      });

      // --- Appointments ---------------------------------------------------------------------
      await appointments.create({
        patientId: anita.id,
        firstName: anita.firstName,
        lastName: anita.lastName,
        contactNumber: anita.phoneNumber ?? '',
        appointmentDate: new Date(Date.now() + 86400000)
          .toISOString()
          .slice(0, 10),
        appointmentTime: '10:30',
        appointmentType: 'OPD',
        reason: 'Fever and cough',
      });
      await appointments.create({
        patientId: meera.id,
        firstName: meera.firstName,
        lastName: meera.lastName,
        contactNumber: meera.phoneNumber ?? '',
        appointmentDate: new Date(Date.now() + 2 * 86400000)
          .toISOString()
          .slice(0, 10),
        appointmentTime: '11:00',
        appointmentType: 'FollowUp',
        reason: 'Diabetes follow-up',
      });

      // --- Visit record: vitals + encounter (note, diagnosis, prescription) ------------------
      await vitals.create({
        patientId: anita.id,
        temperature: 38.4,
        pulse: 92,
        bpSystolic: 120,
        bpDiastolic: 80,
        respiratoryRate: 20,
        spO2: 97,
        painScale: 2,
      });
      await encounters.createNote({
        patientId: anita.id,
        doctorId: DOCTOR_ID,
        chiefComplaint: 'Fever and cough for 3 days',
        historyOfPresentingIllness:
          'Low-grade fever, dry cough, no breathlessness.',
        physicalExamination: 'Throat congested, chest clear.',
        plan: 'CBC, paracetamol; review in 3 days',
      });
      await encounters.createDiagnosis({
        patientId: anita.id,
        doctorId: DOCTOR_ID,
        description: 'Acute upper respiratory tract infection',
        isPrimary: true,
      });
      await encounters.createPrescription({
        patientId: anita.id,
        doctorId: DOCTOR_ID,
        medicationName: 'Paracetamol 500mg',
        dosage: '500 mg',
        frequency: '1-0-1',
        route: 'Oral',
        durationDays: 3,
      });

      // --- Admission ------------------------------------------------------------------------
      await admissions.admit({
        patientId: ravi.id,
        admissionSource: 'OPD',
        admittingDoctorId: DOCTOR_ID,
        bedId: catalog.bed1.id,
      });

      // --- Inventory stock for pharmacy (catalog itself is seeded by seedCatalogData above) ---
      const po = await inventoryProcurement.createPurchaseOrder({
        vendorId: catalog.vendor.id,
        items: [
          { itemId: catalog.paracetamol.id, orderedQuantity: 500, unitCost: 1 },
        ],
        orderedBy: DOCTOR_ID,
      });
      await inventoryProcurement.recordGoodsReceipt(po.items[0].id, {
        batchNumber: 'DEMO-B001',
        expiryDate: '2027-12-31',
        unitCost: 1,
        receivedQuantity: 500,
        recordedBy: DOCTOR_ID,
      });

      // --- Order + complete all three items (drives charge-capture into an invoice) ------------
      const order = await orders.create({
        patientId: anita.id,
        orderedBy: DOCTOR_ID,
        items: [
          { itemType: 'Lab', itemDescription: 'Complete Blood Count' },
          { itemType: 'Pharmacy', itemDescription: 'Paracetamol 500mg x10' },
          { itemType: 'Radiology', itemDescription: 'Chest X-Ray PA' },
        ],
      });
      const labItem = order.items.find((i) => i.itemType === 'Lab')!;
      const pharmaItem = order.items.find((i) => i.itemType === 'Pharmacy')!;
      const radioItem = order.items.find((i) => i.itemType === 'Radiology')!;

      const labReq = await labWorkflow.createRequisition({
        orderItemId: labItem.id,
        testId: catalog.cbc.id,
        specimenType: 'Blood',
      });
      await labWorkflow.collectSample(labReq.id);
      await labWorkflow.enterResult(labReq.id, {
        componentId: catalog.hb.id,
        value: '13.2',
        enteredBy: DOCTOR_ID,
      });
      await labWorkflow.verify(labReq.id, DOCTOR_ID);

      const radioReq = await radiologyWorkflow.createRequisition({
        orderItemId: radioItem.id,
        imagingItemId: catalog.chestXray.id,
      });
      await radiologyWorkflow.markScanned(radioReq.id, DOCTOR_ID);
      await radiologyWorkflow.enterReport(radioReq.id, {
        reportText: 'No acute cardiopulmonary abnormality.',
        indication: 'Fever and cough',
        reportEnteredBy: DOCTOR_ID,
      });
      await radiologyWorkflow.verify(radioReq.id, DOCTOR_ID);

      const dispensing = await pharmacy.createDispensing({
        orderItemId: pharmaItem.id,
        inventoryItemId: catalog.paracetamol.id,
        quantity: 10,
      });
      await pharmacy.dispenseDrug(dispensing.id, { dispensedBy: DOCTOR_ID });

      // --- Employees + payroll -------------------------------------------------------------------
      await employeesService.createEmployee({
        firstName: 'Kiran',
        lastName: 'Joshi',
        joinDate: '2024-01-15',
        employmentType: 'FullTime',
        monthlyBasicSalary: 25000,
        designation: 'Staff Nurse',
      });
      await employeesService.createEmployee({
        firstName: 'Amit',
        lastName: 'Verma',
        joinDate: '2023-06-01',
        employmentType: 'FullTime',
        monthlyBasicSalary: 80000,
        designation: 'Consultant Physician',
      });
      const now = new Date();
      const payslips = await payroll.runMonthlyPayroll(
        now.getMonth() + 1,
        now.getFullYear(),
        { processedBy: DOCTOR_ID },
      );

      await ensureDemoPatientConsents(patients, tenantConnection);

      logger.log(
        `Demo data seeded: 3 patients, 2 appointments, 1 admission, 1 completed order (charge-captured to an invoice), ` +
          `2 employees, ${payslips.length} payslip(s), plus doctor availability and DPDP consent coverage.`,
      );
    }
  });
}
