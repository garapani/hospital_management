import { BadRequestException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { DataSource, EntityManager } from 'typeorm';
import { TenantContextService } from '@hospital/tenant-context';
import {
  AUDIT_EVENT_PUBLISHER,
  AuditEvent,
  AuditEventPublisher,
} from '@hospital/audit-emitter';
import { PrivacyModule } from './privacy.module.js';
import {
  RetentionService,
  type RetentionEvaluationResult,
} from './retention.service.js';
import type { RetentionCategory } from './entities/retention-policy.entity.js';
import { BreachContactsService } from './breach-contacts.service.js';
import { AuditModule } from '../audit/audit.module.js';
import { AuditRecord } from '../audit/entities/audit-record.entity.js';
import {
  setupTenantTestContext,
  teardownTenantTestContext,
  TenantTestContext,
} from '../testing/tenant-test-context.js';

const ACTOR = 'privacy-config-actor';
const CORRELATION_ID = 'privacy-config-test';
const DAY_MS = 86_400_000;

describe('Privacy configuration services (integration)', () => {
  let ctx: TenantTestContext;
  let moduleRef: TestingModule;
  let retentionService: RetentionService;
  let breachContactsService: BreachContactsService;
  const published: AuditEvent[] = [];
  let patientCounter = 0;

  const withActor = <T>(
    work: () => Promise<T>,
    accountId: string | undefined = ACTOR,
  ): Promise<T> =>
    ctx.tenantContext.run(
      { tenantId: ctx.tenantId, accountId, correlationId: CORRELATION_ID },
      work,
    );

  const runSchema = <T>(
    work: (manager: EntityManager) => Promise<T>,
  ): Promise<T> =>
    ctx.tenantContext.run(
      { tenantId: ctx.tenantId, correlationId: CORRELATION_ID },
      () => ctx.tenantConnection.runInTenantSchema(work),
    );

  async function resetData(): Promise<void> {
    await runSchema(async (manager) => {
      await manager.query(`DELETE FROM vitals`);
      await manager.query(`DELETE FROM triage_entries`);
      await manager.query(`DELETE FROM clinical_notes`);
      await manager.query(`DELETE FROM diagnoses`);
      await manager.query(`DELETE FROM prescriptions`);
      await manager.query(`DELETE FROM invoices`);
      await manager.query(`DELETE FROM lab_requisitions`);
      await manager.query(`DELETE FROM radiology_requisitions`);
      await manager.query(`DELETE FROM patients`);
      await manager.query(`DELETE FROM retention_policies`);
      await manager.query(`DELETE FROM breach_contacts`);
      await manager.query(`DELETE FROM audit_records`);
    });
    published.length = 0;
  }

  async function seedPatient(createdAt: Date): Promise<string> {
    patientCounter += 1;
    const rows: { id: string }[] = await runSchema((manager) =>
      manager.query(
        `INSERT INTO patients ("patientNo", "firstName", "lastName", gender, "phoneNumber", "createdAt")
         VALUES ($1, 'Retention', 'Candidate', 'Female', '9000000301', $2)
         RETURNING id`,
        [`RET-${String(patientCounter).padStart(4, '0')}`, createdAt],
      ),
    );
    return rows[0].id;
  }

  async function seedClinicalRows(
    patientId: string,
    createdAt: Date,
  ): Promise<void> {
    const doctorId = '00000000-0000-4000-8000-0000000000d1';
    await runSchema(async (manager) => {
      await manager.query(
        `INSERT INTO clinical_notes ("patientId", "doctorId", "createdAt") VALUES ($1, $2, $3)`,
        [patientId, doctorId, createdAt],
      );
      await manager.query(
        `INSERT INTO diagnoses ("patientId", "doctorId", description, "createdAt") VALUES ($1, $2, 'Retention test diagnosis', $3)`,
        [patientId, doctorId, createdAt],
      );
      await manager.query(
        `INSERT INTO prescriptions ("patientId", "doctorId", "medicationName", dosage, frequency, route, "durationDays", "createdAt")
         VALUES ($1, $2, 'Retention Drug', '10 mg', 'OD', 'Oral', 5, $3)`,
        [patientId, doctorId, createdAt],
      );
      await manager.query(
        `INSERT INTO vitals ("patientId", "createdAt") VALUES ($1, $2)`,
        [patientId, createdAt],
      );
      await manager.query(
        `INSERT INTO triage_entries ("patientId", "createdAt") VALUES ($1, $2)`,
        [patientId, createdAt],
      );
    });
  }

  async function seedOtherDomainRows(
    patientId: string,
    createdAt: Date,
    suffix: string,
  ): Promise<void> {
    await runSchema(async (manager) => {
      await manager.query(
        `INSERT INTO invoices ("patientId", "invoiceNumber", "financialYear", subtotal, "discountAmount", "taxableAmount", "taxAmount", "totalAmount", "createdBy", "createdAt")
         VALUES ($1, 1, '2025-26', 100, 0, 100, 0, 100, 'retention-test', $2)`,
        [patientId, createdAt],
      );
      await manager.query(
        `INSERT INTO lab_requisitions ("orderItemId", "testId", "requisitionNumber", "specimenType", "createdAt")
         VALUES (gen_random_uuid(), gen_random_uuid(), $1, 'Blood', $2)`,
        [`RET-LAB-${suffix}`, createdAt],
      );
      await manager.query(
        `INSERT INTO radiology_requisitions ("orderItemId", "imagingItemId", "requisitionNumber", "createdAt")
         VALUES (gen_random_uuid(), gen_random_uuid(), $1, $2)`,
        [`RET-RAD-${suffix}`, createdAt],
      );
    });
  }

  function findPolicy(
    result: RetentionEvaluationResult,
    category: RetentionCategory,
  ) {
    const item = result.policies.find((policy) => policy.category === category);
    if (!item) throw new Error(`No evaluation item for ${category}`);
    return item;
  }

  function configAuditEvents(
    tableName: string,
    recordId: string,
  ): AuditEvent[] {
    return published.filter(
      (event) => event.tableName === tableName && event.recordId === recordId,
    );
  }

  beforeAll(async () => {
    ctx = await setupTenantTestContext({
      namePrefix: 'privacy_config_service',
    });
    const testPublisher: AuditEventPublisher = {
      publish: async (event) => {
        published.push(event);
      },
    };
    moduleRef = await Test.createTestingModule({
      imports: [PrivacyModule, AuditModule],
    })
      .overrideProvider(AUDIT_EVENT_PUBLISHER)
      .useValue(testPublisher)
      .overrideProvider(DataSource)
      .useValue(ctx.dataSource)
      .overrideProvider(TenantContextService)
      .useValue(ctx.tenantContext)
      .compile();
    await moduleRef.init();
    retentionService = moduleRef.get(RetentionService);
    breachContactsService = moduleRef.get(BreachContactsService);
  }, 120000);

  afterAll(async () => {
    await moduleRef.close();
    await teardownTenantTestContext(ctx);
  }, 120000);

  beforeEach(async () => {
    await resetData();
  });

  describe('retention policies', () => {
    it('defaults every category to unconfigured/disabled and seeds no policy rows', async () => {
      const policies = await withActor(() => retentionService.listPolicies());
      expect(policies.map((policy) => policy.category)).toEqual([
        'Patients',
        'Clinical',
        'Billing',
        'Lab',
        'Radiology',
      ]);
      for (const policy of policies) {
        expect(policy).toEqual({
          id: null,
          category: policy.category,
          configured: false,
          enabled: false,
          retentionDays: null,
          notes: null,
          updatedBy: null,
          updatedAt: null,
        });
      }
      const [{ count }]: { count: string }[] = await runSchema((manager) =>
        manager.query(`SELECT count(*)::text AS count FROM retention_policies`),
      );
      expect(count).toBe('0');
    });

    it('creates an admin-configured policy with a trimmed note and emits create audit', async () => {
      const policy = await withActor(() =>
        retentionService.upsertPolicy('Patients', {
          enabled: true,
          retentionDays: 365,
          notes: '  Tenant legal basis: one year  ',
        }),
      );
      expect(policy).toMatchObject({
        category: 'Patients',
        configured: true,
        enabled: true,
        retentionDays: 365,
        notes: 'Tenant legal basis: one year',
        updatedBy: ACTOR,
      });
      expect(policy.id).toEqual(expect.any(String));
      expect(policy.updatedAt).toBeInstanceOf(Date);

      const events = configAuditEvents('retention_policies', policy.id!);
      expect(events).toHaveLength(1);
      expect(events[0]).toMatchObject({
        action: 'create',
        changedByAccountId: ACTOR,
        correlationId: CORRELATION_ID,
      });
      expect(events[0].diff).toEqual(
        expect.arrayContaining([
          { field: 'category', before: null, after: 'Patients' },
          { field: 'enabled', before: null, after: true },
          { field: 'retentionDays', before: null, after: 365 },
          {
            field: 'notes',
            before: null,
            after: 'Tenant legal basis: one year',
          },
        ]),
      );

      const listed = await withActor(() => retentionService.listPolicies());
      expect(listed.find((p) => p.category === 'Patients')).toEqual(policy);
      expect(listed.find((p) => p.category === 'Clinical')).toMatchObject({
        configured: false,
        enabled: false,
        retentionDays: null,
      });
    });

    it('updates an existing category policy, keeps one row per category, and emits update audit', async () => {
      const created = await withActor(() =>
        retentionService.upsertPolicy('Lab', {
          enabled: false,
          retentionDays: null,
        }),
      );
      expect(created).toMatchObject({
        configured: true,
        enabled: false,
        retentionDays: null,
        notes: null,
      });

      const enabled = await withActor(() =>
        retentionService.upsertPolicy('Lab', {
          enabled: true,
          retentionDays: 730,
          notes: '   ',
        }),
      );
      expect(enabled.id).toBe(created.id);
      expect(enabled).toMatchObject({
        enabled: true,
        retentionDays: 730,
        notes: null,
      });

      const events = configAuditEvents('retention_policies', created.id!);
      expect(events.map((event) => event.action)).toEqual(['create', 'update']);
      expect(events[1].diff).toEqual(
        expect.arrayContaining([
          { field: 'enabled', before: false, after: true },
          { field: 'retentionDays', before: null, after: 730 },
        ]),
      );

      const disabled = await withActor(() =>
        retentionService.upsertPolicy('Lab', {
          enabled: false,
          retentionDays: 730,
          notes: 'Paused review',
        }),
      );
      expect(disabled).toMatchObject({
        enabled: false,
        retentionDays: 730,
        notes: 'Paused review',
      });
      const [{ count }]: { count: string }[] = await runSchema((manager) =>
        manager.query(`SELECT count(*)::text AS count FROM retention_policies`),
      );
      expect(count).toBe('1');
    });

    it('validates category, enabled flag, duration bounds, and notes without persisting failures', async () => {
      await expect(
        withActor(() =>
          retentionService.upsertPolicy('Unknown', {
            enabled: true,
            retentionDays: 30,
          }),
        ),
      ).rejects.toThrow(BadRequestException);
      await expect(
        withActor(() =>
          retentionService.upsertPolicy('Patients', {
            enabled: true,
          }),
        ),
      ).rejects.toThrow(/retentionDays is required/);
      for (const retentionDays of [0, -5, 1.5, 36501, Number.NaN]) {
        await expect(
          withActor(() =>
            retentionService.upsertPolicy('Patients', {
              enabled: true,
              retentionDays,
            }),
          ),
        ).rejects.toThrow(BadRequestException);
      }
      await expect(
        withActor(() =>
          retentionService.upsertPolicy('Patients', {
            enabled: 'yes' as unknown as boolean,
            retentionDays: 30,
          }),
        ),
      ).rejects.toThrow(/enabled must be a boolean/);
      await expect(
        withActor(() =>
          retentionService.upsertPolicy('Patients', {
            enabled: true,
            retentionDays: 30,
            notes: 'x'.repeat(501),
          }),
        ),
      ).rejects.toThrow(/notes must be at most 500/);
      await expect(
        withActor(() =>
          retentionService.upsertPolicy('Patients', {
            enabled: true,
            retentionDays: 30,
            notes: 42 as unknown as string,
          }),
        ),
      ).rejects.toThrow(/notes must be a string/);

      const [{ count }]: { count: string }[] = await runSchema((manager) =>
        manager.query(`SELECT count(*)::text AS count FROM retention_policies`),
      );
      expect(count).toBe('0');
    });

    it('evaluates without any enabled policy as a dry-run report with no flags', async () => {
      await withActor(() =>
        retentionService.upsertPolicy('Patients', {
          enabled: false,
          retentionDays: 30,
        }),
      );
      const result = await withActor(() => retentionService.evaluate());
      expect(result.dryRun).toBe(true);
      expect(result.deletionsPerformed).toBe(0);
      expect(result.evaluatedAt).toBeInstanceOf(Date);
      expect(result.policies).toHaveLength(5);
      for (const policy of result.policies) {
        expect(policy).toMatchObject({
          cutoff: null,
          evaluated: false,
          candidateCount: 0,
          tables: [],
          flaggedCandidates: [],
          candidatesTruncated: false,
          auditRecordId: null,
        });
      }
      const auditRows = await runSchema((manager) =>
        manager.getRepository(AuditRecord).find({
          where: { tableName: 'retention_policies' },
        }),
      );
      expect(auditRows).toEqual([]);
    });

    it('evaluates every enabled category, flags old candidates, writes audit, and deletes nothing', async () => {
      const oldDate = new Date(Date.now() - 40 * DAY_MS);
      const oldPatient = await seedPatient(oldDate);
      const recentPatient = await seedPatient(new Date());
      await seedClinicalRows(oldPatient, oldDate);
      await seedOtherDomainRows(oldPatient, oldDate, 'ALL');
      for (const category of [
        'Patients',
        'Clinical',
        'Billing',
        'Lab',
        'Radiology',
      ] as const) {
        await withActor(() =>
          retentionService.upsertPolicy(category, {
            enabled: true,
            retentionDays: 30,
          }),
        );
      }

      const result = await withActor(() => retentionService.evaluate());
      expect(result.dryRun).toBe(true);
      expect(result.deletionsPerformed).toBe(0);
      for (const policy of result.policies) {
        expect(policy.evaluated).toBe(true);
        expect(policy.enabled).toBe(true);
        expect(policy.retentionDays).toBe(30);
        expect(policy.cutoff).toBeInstanceOf(Date);
        expect(
          Math.abs(
            policy.cutoff!.getTime() -
              (result.evaluatedAt.getTime() - 30 * DAY_MS),
          ),
        ).toBeLessThan(1000);
        expect(policy.auditRecordId).toEqual(expect.any(String));
      }

      const patients = findPolicy(result, 'Patients');
      expect(patients.candidateCount).toBe(1);
      expect(patients.tables).toEqual([
        { table: 'patients', candidateCount: 1 },
      ]);
      expect(patients.flaggedCandidates).toEqual([
        { table: 'patients', id: oldPatient },
      ]);
      expect(
        patients.flaggedCandidates.some((c) => c.id === recentPatient),
      ).toBe(false);
      expect(patients.candidatesTruncated).toBe(false);

      const clinical = findPolicy(result, 'Clinical');
      expect(clinical.candidateCount).toBe(5);
      expect(clinical.tables).toEqual([
        { table: 'clinical_notes', candidateCount: 1 },
        { table: 'diagnoses', candidateCount: 1 },
        { table: 'prescriptions', candidateCount: 1 },
        { table: 'vitals', candidateCount: 1 },
        { table: 'triage_entries', candidateCount: 1 },
      ]);
      expect(clinical.flaggedCandidates).toHaveLength(5);
      expect(findPolicy(result, 'Billing').candidateCount).toBe(1);
      expect(findPolicy(result, 'Lab').candidateCount).toBe(1);
      expect(findPolicy(result, 'Radiology').candidateCount).toBe(1);

      const auditRows = await runSchema((manager) =>
        manager.getRepository(AuditRecord).find({
          where: { tableName: 'retention_policies' },
          order: { occurredAt: 'ASC' },
        }),
      );
      expect(auditRows).toHaveLength(5);
      expect(auditRows.every((row) => row.action === 'read')).toBe(true);
      expect(auditRows.every((row) => row.changedByAccountId === ACTOR)).toBe(
        true,
      );
      expect(
        auditRows.every((row) => row.correlationId === CORRELATION_ID),
      ).toBe(true);
      // Find the Patients audit row by its evaluation payload (recordId is the policy id, not
      // the audit row id returned in the response).
      const patientsAuditRow = auditRows.find((row) => {
        const diff = row.diff as {
          field: string;
          after: {
            category: string;
            candidateCount: number;
            flaggedCandidates: { table: string; id: string }[];
          };
        }[];
        return (
          Array.isArray(diff) &&
          diff[0]?.field === 'retentionEvaluation' &&
          diff[0].after.category === 'Patients'
        );
      });
      expect(patientsAuditRow?.diff).toEqual([
        expect.objectContaining({
          field: 'retentionEvaluation',
          before: null,
          after: expect.objectContaining({
            category: 'Patients',
            candidateCount: 1,
            retentionDays: 30,
            flaggedCandidates: [{ table: 'patients', id: oldPatient }],
            candidatesTruncated: false,
          }),
        }),
      ]);

      // Nothing was deleted or modified by the evaluation.
      const counts: {
        patients: string;
        clinical: string;
        invoices: string;
        lab: string;
        radiology: string;
      }[] = await runSchema((manager) =>
        manager.query(
          `SELECT
             (SELECT count(*) FROM patients)::text AS patients,
             (SELECT count(*) FROM clinical_notes)::text AS clinical,
             (SELECT count(*) FROM invoices)::text AS invoices,
             (SELECT count(*) FROM lab_requisitions)::text AS lab,
             (SELECT count(*) FROM radiology_requisitions)::text AS radiology`,
        ),
      );
      expect(counts[0]).toEqual({
        patients: '2',
        clinical: '1',
        invoices: '1',
        lab: '1',
        radiology: '1',
      });
    });

    it('caps flagged candidates at 50 while reporting the exact candidate count', async () => {
      await withActor(() =>
        retentionService.upsertPolicy('Patients', {
          enabled: true,
          retentionDays: 30,
        }),
      );
      const oldDate = new Date(Date.now() - 40 * DAY_MS);
      await runSchema((manager) =>
        manager.query(
          `INSERT INTO patients ("patientNo", "firstName", "lastName", gender, "phoneNumber", "createdAt")
           SELECT 'CAP-' || lpad(g::text, 4, '0'), 'Cap', 'Candidate', 'Female', '9000000302', $1
           FROM generate_series(1, 55) AS g`,
          [oldDate],
        ),
      );
      const result = await withActor(() => retentionService.evaluate());
      const patients = findPolicy(result, 'Patients');
      expect(patients.candidateCount).toBe(55);
      expect(patients.tables).toEqual([
        { table: 'patients', candidateCount: 55 },
      ]);
      expect(patients.flaggedCandidates).toHaveLength(50);
      expect(patients.candidatesTruncated).toBe(true);
      expect(patients.auditRecordId).toEqual(expect.any(String));

      const [{ count }]: { count: string }[] = await runSchema((manager) =>
        manager.query(`SELECT count(*)::text AS count FROM patients`),
      );
      expect(count).toBe('55');
    });

    it('requires an authenticated actor to record an evaluation flag', async () => {
      await withActor(() =>
        retentionService.upsertPolicy('Patients', {
          enabled: true,
          retentionDays: 30,
        }),
      );
      await expect(
        ctx.tenantContext.run(
          { tenantId: ctx.tenantId, correlationId: CORRELATION_ID },
          () => retentionService.evaluate(),
        ),
      ).rejects.toThrow(/authenticated actor is required/);
      const [{ count }]: { count: string }[] = await runSchema((manager) =>
        manager.query(
          `SELECT count(*)::text AS count FROM audit_records WHERE "tableName" = 'retention_policies'`,
        ),
      );
      expect(count).toBe('0');
    });
  });

  describe('named breach contacts', () => {
    it('returns all three roles as unconfigured null slots by default', async () => {
      const contacts = await withActor(() =>
        breachContactsService.listContacts(),
      );
      expect(contacts.map((contact) => contact.role)).toEqual([
        'IncidentCommander',
        'DPO',
        'Legal',
      ]);
      for (const contact of contacts) {
        expect(contact).toEqual({
          id: null,
          role: contact.role,
          configured: false,
          name: null,
          email: null,
          phone: null,
          updatedBy: null,
          updatedAt: null,
        });
      }
      const [{ count }]: { count: string }[] = await runSchema((manager) =>
        manager.query(`SELECT count(*)::text AS count FROM breach_contacts`),
      );
      expect(count).toBe('0');
    });

    it('stores a named contact per role with trimmed fields and create audit events', async () => {
      const commander = await withActor(() =>
        breachContactsService.upsertContact('IncidentCommander', {
          name: '  Asha Rao  ',
          email: '  asha.rao@example.com  ',
        }),
      );
      expect(commander).toMatchObject({
        role: 'IncidentCommander',
        configured: true,
        name: 'Asha Rao',
        email: 'asha.rao@example.com',
        phone: null,
        updatedBy: ACTOR,
      });
      expect(commander.id).toEqual(expect.any(String));

      const dpo = await withActor(() =>
        breachContactsService.upsertContact('DPO', {
          name: 'Dr. Meera Iyer',
          phone: '  +91 98765 43210  ',
        }),
      );
      expect(dpo).toMatchObject({
        role: 'DPO',
        name: 'Dr. Meera Iyer',
        email: null,
        phone: '+91 98765 43210',
      });

      const legal = await withActor(() =>
        breachContactsService.upsertContact('Legal', {
          name: 'Rahul Verma',
          email: 'legal@example.com',
          phone: '011-2345-6789',
        }),
      );
      expect(legal).toMatchObject({
        role: 'Legal',
        email: 'legal@example.com',
        phone: '011-2345-6789',
      });

      const listed = await withActor(() =>
        breachContactsService.listContacts(),
      );
      expect(listed.map((contact) => contact.configured)).toEqual([
        true,
        true,
        true,
      ]);
      expect(listed.map((contact) => contact.role)).toEqual([
        'IncidentCommander',
        'DPO',
        'Legal',
      ]);

      for (const created of [commander, dpo, legal]) {
        const events = configAuditEvents('breach_contacts', created.id!);
        expect(events).toHaveLength(1);
        expect(events[0]).toMatchObject({
          action: 'create',
          changedByAccountId: ACTOR,
          correlationId: CORRELATION_ID,
        });
        expect(events[0].diff).toEqual(
          expect.arrayContaining([
            { field: 'role', before: null, after: created.role },
            { field: 'name', before: null, after: created.name },
          ]),
        );
      }
    });

    it('supersedes a role on re-upsert with an update audit event and never creates a second row', async () => {
      const created = await withActor(() =>
        breachContactsService.upsertContact('IncidentCommander', {
          name: 'Asha Rao',
          email: 'asha.rao@example.com',
          phone: '+91 90000 00001',
        }),
      );
      const updated = await withActor(() =>
        breachContactsService.upsertContact('IncidentCommander', {
          name: '  Vikram Shah  ',
          email: '  vikram.shah@example.com ',
          phone: '   ',
        }),
      );
      expect(updated.id).toBe(created.id);
      expect(updated).toMatchObject({
        name: 'Vikram Shah',
        email: 'vikram.shah@example.com',
        phone: null,
        updatedBy: ACTOR,
      });
      const events = configAuditEvents('breach_contacts', created.id!);
      expect(events.map((event) => event.action)).toEqual(['create', 'update']);
      expect(events[1].diff).toEqual(
        expect.arrayContaining([
          { field: 'name', before: 'Asha Rao', after: 'Vikram Shah' },
          {
            field: 'email',
            before: 'asha.rao@example.com',
            after: 'vikram.shah@example.com',
          },
          { field: 'phone', before: '+91 90000 00001', after: null },
        ]),
      );
      const [{ count }]: { count: string }[] = await runSchema((manager) =>
        manager.query(`SELECT count(*)::text AS count FROM breach_contacts`),
      );
      expect(count).toBe('1');
    });

    it('validates role, name, email, phone, and at least one contact method without persisting failures', async () => {
      await expect(
        breachContactsService.upsertContact('Unknown', {
          name: 'Someone',
          email: 'someone@example.com',
        }),
      ).rejects.toThrow(BadRequestException);
      await expect(
        breachContactsService.upsertContact('DPO', {
          name: '   ',
          email: 'dpo@example.com',
        }),
      ).rejects.toThrow(/name is required/);
      await expect(
        breachContactsService.upsertContact('DPO', {
          name: 'x'.repeat(151),
          email: 'dpo@example.com',
        }),
      ).rejects.toThrow(/name must be at most 150/);
      await expect(
        breachContactsService.upsertContact('DPO', {
          name: 'DPO Name',
          email: 'not-an-email',
        }),
      ).rejects.toThrow(/email must be a valid email address/);
      await expect(
        breachContactsService.upsertContact('DPO', {
          name: 'DPO Name',
          phone: 'call-me-maybe',
        }),
      ).rejects.toThrow(/phone must be/);
      await expect(
        breachContactsService.upsertContact('DPO', {
          name: 'DPO Name',
          phone: '1234',
        }),
      ).rejects.toThrow(/phone must be/);
      await expect(
        breachContactsService.upsertContact('DPO', {
          name: 'DPO Name',
          email: '   ',
          phone: '',
        }),
      ).rejects.toThrow(/At least one of email or phone is required/);
      await expect(
        breachContactsService.upsertContact('Legal', {
          name: 42 as unknown as string,
          email: 'legal@example.com',
        }),
      ).rejects.toThrow(/name is required/);

      const [{ count }]: { count: string }[] = await runSchema((manager) =>
        manager.query(`SELECT count(*)::text AS count FROM breach_contacts`),
      );
      expect(count).toBe('0');
    });

    it('enforces its database constraints for role, non-blank name, and contact method', async () => {
      await expect(
        runSchema((manager) =>
          manager.query(
            `INSERT INTO breach_contacts (role, name) VALUES ('DPO', 'DPO Name')`,
          ),
        ),
      ).rejects.toThrow(/CHK_breach_contacts_contact_method/);
      await expect(
        runSchema((manager) =>
          manager.query(
            `INSERT INTO breach_contacts (role, name, email) VALUES ('DPO', '   ', 'dpo@example.com')`,
          ),
        ),
      ).rejects.toThrow(/CHK_breach_contacts_nonempty/);
      await expect(
        runSchema((manager) =>
          manager.query(
            `INSERT INTO breach_contacts (role, name, email) VALUES ('Other', 'Someone', 'a@example.com')`,
          ),
        ),
      ).rejects.toThrow(/CHK_breach_contacts_role/);
    });
  });
});
