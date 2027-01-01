import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { JwtService } from '@nestjs/jwt';
import { DataSource } from 'typeorm';
import { AuthContextMiddleware } from '@hospital/auth-guards';
import {
  TenantContextMiddleware,
  TenantContextService,
} from '@hospital/tenant-context';
import { createApiValidationPipe } from '../app/api-validation-pipe.js';
import { PrivacyModule } from './privacy.module.js';
import { resolveJwtSecret } from '../auth/jwt-secret.js';
import { signTestToken } from '../testing/test-jwt.js';
import {
  setupTenantTestContext,
  teardownTenantTestContext,
  TenantTestContext,
} from '../testing/tenant-test-context.js';

const DAY_MS = 86_400_000;
const MANAGER_SUB = 'privacy-config-manager-1';

describe('PrivacyConfigController (integration)', () => {
  let app: INestApplication;
  let ctx: TenantTestContext;

  let managerToken: string;
  let readToken: string;
  let manageOnlyToken: string;
  let unrelatedPermsToken: string;
  let patientCounter = 0;

  let tenantBSetup:
    | Promise<{
        tenantB: TenantTestContext;
        patientB: string;
        managerBToken: string;
      }>
    | undefined;

  function ensureTenantB(): Promise<{
    tenantB: TenantTestContext;
    patientB: string;
    managerBToken: string;
  }> {
    tenantBSetup ??= (async () => {
      const tenantB = await ctx.createTenant();
      const patientB = await createPatient(
        new Date(Date.now() - 80 * DAY_MS),
        tenantB,
      );
      const managerBToken = await signTestToken({
        sub: 'privacy-config-manager-b',
        hospitalId: tenantB.tenantId,
        permissions: ['privacy.read', 'privacy.manage'],
      });
      return { tenantB, patientB, managerBToken };
    })();
    return tenantBSetup;
  }

  async function runTenantSql<T>(
    tenant: TenantTestContext,
    sql: string,
    params: unknown[] = [],
  ): Promise<T> {
    return tenant.inTenant(() =>
      tenant.tenantConnection.runInTenantSchema((manager) =>
        manager.query(sql, params),
      ),
    );
  }

  async function createPatient(
    createdAt: Date = new Date(),
    tenant: TenantTestContext = ctx,
  ): Promise<string> {
    patientCounter += 1;
    const rows: { id: string }[] = await runTenantSql(
      tenant,
      `INSERT INTO patients ("patientNo", "firstName", "lastName", gender, "phoneNumber", "createdAt")
       VALUES ($1, 'Config', 'Patient', 'Female', '9000000401', $2)
       RETURNING id`,
      [`CFG-${String(patientCounter).padStart(4, '0')}`, createdAt],
    );
    return rows[0].id;
  }

  async function resetTenant(tenant: TenantTestContext): Promise<void> {
    await runTenantSql(tenant, `DELETE FROM vitals`);
    await runTenantSql(tenant, `DELETE FROM triage_entries`);
    await runTenantSql(tenant, `DELETE FROM clinical_notes`);
    await runTenantSql(tenant, `DELETE FROM diagnoses`);
    await runTenantSql(tenant, `DELETE FROM prescriptions`);
    await runTenantSql(tenant, `DELETE FROM invoices`);
    await runTenantSql(tenant, `DELETE FROM lab_requisitions`);
    await runTenantSql(tenant, `DELETE FROM radiology_requisitions`);
    await runTenantSql(tenant, `DELETE FROM patients`);
    await runTenantSql(tenant, `DELETE FROM retention_policies`);
    await runTenantSql(tenant, `DELETE FROM breach_contacts`);
    await runTenantSql(tenant, `DELETE FROM audit_records`);
  }

  function requestWith(token?: string) {
    const server = app.getHttpServer();
    const withAuth = <T extends { set(field: string, value: string): T }>(
      req: T,
    ): T => (token ? req.set('Authorization', `Bearer ${token}`) : req);
    return {
      get: (url: string) => withAuth(request(server).get(url)),
      post: (url: string) => withAuth(request(server).post(url)),
      put: (url: string) => withAuth(request(server).put(url)),
      delete: (url: string) => withAuth(request(server).delete(url)),
    };
  }

  beforeAll(async () => {
    ctx = await setupTenantTestContext({
      namePrefix: 'privacy_config_ctrl',
    });
    managerToken = await signTestToken({
      sub: MANAGER_SUB,
      hospitalId: ctx.tenantId,
      permissions: ['privacy.read', 'privacy.manage'],
    });
    readToken = await signTestToken({
      sub: 'privacy-config-reader-1',
      hospitalId: ctx.tenantId,
      permissions: ['privacy.read'],
    });
    manageOnlyToken = await signTestToken({
      sub: 'privacy-config-manager-only-1',
      hospitalId: ctx.tenantId,
      permissions: ['privacy.manage'],
    });
    unrelatedPermsToken = await signTestToken({
      sub: 'privacy-config-unrelated-1',
      hospitalId: ctx.tenantId,
      permissions: ['patients.read', 'patients.update'],
    });

    const moduleRef = await Test.createTestingModule({
      imports: [PrivacyModule],
    })
      .overrideProvider(DataSource)
      .useValue(ctx.dataSource)
      .compile();

    const tenantContext = moduleRef.get(TenantContextService);
    const jwtService = new JwtService({ secret: resolveJwtSecret() });
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(createApiValidationPipe());
    app.setGlobalPrefix('api');
    const authContextMiddleware = new AuthContextMiddleware(jwtService);
    app.use(authContextMiddleware.use.bind(authContextMiddleware));
    app.use(
      new TenantContextMiddleware(tenantContext).use.bind(
        new TenantContextMiddleware(tenantContext),
      ),
    );
    await app.init();
  }, 240000);

  afterAll(async () => {
    if (app) await app.close();
    await teardownTenantTestContext(ctx);
  }, 120000);

  beforeEach(async () => {
    await resetTenant(ctx);
  });

  describe('authentication and permission gating', () => {
    const validPolicy = () => ({
      enabled: true,
      retentionDays: 90,
    });
    const validContact = () => ({
      name: 'Asha Rao',
      email: 'asha.rao@example.com',
    });

    it('requires authentication on every route (401 without a token)', async () => {
      await request(app.getHttpServer())
        .get('/api/privacy/retention-policies')
        .expect(401);
      await request(app.getHttpServer())
        .put('/api/privacy/retention-policies/Patients')
        .send(validPolicy())
        .expect(401);
      await request(app.getHttpServer())
        .post('/api/privacy/retention-policies/evaluate')
        .expect(401);
      await request(app.getHttpServer())
        .get('/api/privacy/breach-contacts')
        .expect(401);
      await request(app.getHttpServer())
        .put('/api/privacy/breach-contacts/DPO')
        .send(validContact())
        .expect(401);
    });

    it('requires privacy.read for GETs and privacy.manage for writes/evaluation', async () => {
      await requestWith(readToken)
        .get('/api/privacy/retention-policies')
        .expect(200);
      await requestWith(readToken)
        .get('/api/privacy/breach-contacts')
        .expect(200);
      await requestWith(readToken)
        .put('/api/privacy/retention-policies/Patients')
        .send(validPolicy())
        .expect(403);
      await requestWith(readToken)
        .post('/api/privacy/retention-policies/evaluate')
        .expect(403);
      await requestWith(readToken)
        .put('/api/privacy/breach-contacts/DPO')
        .send(validContact())
        .expect(403);

      await requestWith(manageOnlyToken)
        .get('/api/privacy/retention-policies')
        .expect(403);
      await requestWith(manageOnlyToken)
        .get('/api/privacy/breach-contacts')
        .expect(403);
      await requestWith(manageOnlyToken)
        .put('/api/privacy/retention-policies/Patients')
        .send(validPolicy())
        .expect(200);
      await requestWith(manageOnlyToken)
        .post('/api/privacy/retention-policies/evaluate')
        .expect(200);
      await requestWith(manageOnlyToken)
        .put('/api/privacy/breach-contacts/DPO')
        .send(validContact())
        .expect(200);

      await requestWith(unrelatedPermsToken)
        .get('/api/privacy/retention-policies')
        .expect(403);
      await requestWith(unrelatedPermsToken)
        .put('/api/privacy/breach-contacts/DPO')
        .send(validContact())
        .expect(403);
    });
  });

  describe('retention policies', () => {
    it('lists every category as unconfigured/disabled by default', async () => {
      const res = await requestWith(readToken)
        .get('/api/privacy/retention-policies')
        .expect(200);
      expect(
        res.body.categories.map((c: { category: string }) => c.category),
      ).toEqual(['Patients', 'Clinical', 'Billing', 'Lab', 'Radiology']);
      for (const category of res.body.categories) {
        expect(category).toEqual({
          id: null,
          category: category.category,
          configured: false,
          enabled: false,
          retentionDays: null,
          notes: null,
          updatedBy: null,
          updatedAt: null,
        });
      }
    });

    it('configures a category policy over HTTP, reflects it on GET, and validates bad input', async () => {
      const saved = await requestWith(managerToken)
        .put('/api/privacy/retention-policies/Patients')
        .send({
          enabled: true,
          retentionDays: 90,
          notes: '  Tenant-selected 90-day review window  ',
        })
        .expect(200);
      expect(saved.body).toMatchObject({
        category: 'Patients',
        configured: true,
        enabled: true,
        retentionDays: 90,
        notes: 'Tenant-selected 90-day review window',
        updatedBy: MANAGER_SUB,
      });
      expect(saved.body.id).toEqual(expect.any(String));
      expect(saved.body.updatedAt).toEqual(expect.any(String));

      const listed = await requestWith(readToken)
        .get('/api/privacy/retention-policies')
        .expect(200);
      expect(
        listed.body.categories.find(
          (c: { category: string }) => c.category === 'Patients',
        ),
      ).toEqual(saved.body);

      await requestWith(managerToken)
        .put('/api/privacy/retention-policies/Unknown')
        .send({ enabled: true, retentionDays: 30 })
        .expect(400);
      await requestWith(managerToken)
        .put('/api/privacy/retention-policies/Patients')
        .send({ enabled: true })
        .expect(400);
      await requestWith(managerToken)
        .put('/api/privacy/retention-policies/Patients')
        .send({ enabled: true, retentionDays: 0 })
        .expect(400);
      await requestWith(managerToken)
        .put('/api/privacy/retention-policies/Patients')
        .send({ enabled: true, retentionDays: 1.5 })
        .expect(400);
      await requestWith(managerToken)
        .put('/api/privacy/retention-policies/Patients')
        .send({ enabled: true, retentionDays: 36501 })
        .expect(400);
      await requestWith(managerToken)
        .put('/api/privacy/retention-policies/Patients')
        .send({ retentionDays: 30 })
        .expect(400);
      await requestWith(managerToken)
        .put('/api/privacy/retention-policies/Patients')
        .send({
          enabled: true,
          retentionDays: 30,
          notes: 'x'.repeat(501),
        })
        .expect(400);

      const disabled = await requestWith(managerToken)
        .put('/api/privacy/retention-policies/Lab')
        .send({ enabled: false })
        .expect(200);
      expect(disabled.body).toMatchObject({
        category: 'Lab',
        configured: true,
        enabled: false,
        retentionDays: null,
        notes: null,
      });
    });

    it('evaluates candidates as a dry-run, audits the flagging actor, and deletes nothing', async () => {
      const oldPatient = await createPatient(
        new Date(Date.now() - 40 * DAY_MS),
      );
      const recentPatient = await createPatient(new Date());

      await requestWith(managerToken)
        .put('/api/privacy/retention-policies/Patients')
        .send({ enabled: true, retentionDays: 30 })
        .expect(200);

      const evaluated = await requestWith(managerToken)
        .post('/api/privacy/retention-policies/evaluate')
        .expect(200);
      expect(evaluated.body.dryRun).toBe(true);
      expect(evaluated.body.deletionsPerformed).toBe(0);
      expect(evaluated.body.evaluatedAt).toEqual(expect.any(String));
      expect(evaluated.body.policies).toHaveLength(5);
      const patients = evaluated.body.policies.find(
        (p: { category: string }) => p.category === 'Patients',
      );
      expect(patients).toMatchObject({
        configured: true,
        enabled: true,
        retentionDays: 30,
        evaluated: true,
        candidateCount: 1,
        candidatesTruncated: false,
        flaggedCandidates: [{ table: 'patients', id: oldPatient }],
      });
      expect(patients.cutoff).toEqual(expect.any(String));
      expect(patients.auditRecordId).toEqual(expect.any(String));
      expect(
        patients.flaggedCandidates.some(
          (c: { id: string }) => c.id === recentPatient,
        ),
      ).toBe(false);
      for (const policy of evaluated.body.policies.filter(
        (p: { category: string }) => p.category !== 'Patients',
      )) {
        expect(policy).toMatchObject({
          evaluated: false,
          candidateCount: 0,
          flaggedCandidates: [],
          auditRecordId: null,
        });
      }

      const rows: { id: string }[] = await runTenantSql(
        ctx,
        `SELECT id FROM patients ORDER BY id`,
      );
      expect(rows.map((r) => r.id).sort()).toEqual(
        [oldPatient, recentPatient].sort(),
      );

      const audits: {
        tableName: string;
        action: string;
        changedByAccountId: string;
      }[] = await runTenantSql(
        ctx,
        `SELECT "tableName", action, "changedByAccountId" FROM audit_records WHERE "tableName" = 'retention_policies'`,
      );
      expect(audits).toEqual([
        {
          tableName: 'retention_policies',
          action: 'read',
          changedByAccountId: MANAGER_SUB,
        },
      ]);
    });

    it('has no delete route for a policy and keeps policy rows after a DELETE attempt', async () => {
      const saved = await requestWith(managerToken)
        .put('/api/privacy/retention-policies/Clinical')
        .send({ enabled: true, retentionDays: 30 })
        .expect(200);
      await requestWith(managerToken)
        .delete('/api/privacy/retention-policies/Clinical')
        .expect(404);
      const listed = await requestWith(readToken)
        .get('/api/privacy/retention-policies')
        .expect(200);
      expect(
        listed.body.categories.find(
          (c: { category: string }) => c.category === 'Clinical',
        ),
      ).toEqual(saved.body);
    });
  });

  describe('named breach contacts', () => {
    it('stores, replaces, and lists the three named contacts over HTTP', async () => {
      const initial = await requestWith(readToken)
        .get('/api/privacy/breach-contacts')
        .expect(200);
      expect(
        initial.body.contacts.map((c: { role: string }) => c.role),
      ).toEqual(['IncidentCommander', 'DPO', 'Legal']);
      expect(
        initial.body.contacts.every(
          (c: { configured: boolean; id: null }) =>
            c.configured === false && c.id === null,
        ),
      ).toBe(true);

      const commander = await requestWith(managerToken)
        .put('/api/privacy/breach-contacts/IncidentCommander')
        .send({ name: '  Asha Rao  ', email: 'asha.rao@example.com' })
        .expect(200);
      expect(commander.body).toMatchObject({
        role: 'IncidentCommander',
        configured: true,
        name: 'Asha Rao',
        email: 'asha.rao@example.com',
        phone: null,
        updatedBy: MANAGER_SUB,
      });
      expect(commander.body.id).toEqual(expect.any(String));

      const dpo = await requestWith(managerToken)
        .put('/api/privacy/breach-contacts/DPO')
        .send({ name: 'Dr. Meera Iyer', phone: '+91 98765 43210' })
        .expect(200);
      expect(dpo.body).toMatchObject({
        role: 'DPO',
        configured: true,
        name: 'Dr. Meera Iyer',
        email: null,
        phone: '+91 98765 43210',
      });
      const legal = await requestWith(managerToken)
        .put('/api/privacy/breach-contacts/Legal')
        .send({
          name: 'Rahul Verma',
          email: 'legal@example.com',
          phone: '011-2345-6789',
        })
        .expect(200);
      expect(legal.body).toMatchObject({
        role: 'Legal',
        configured: true,
        email: 'legal@example.com',
        phone: '011-2345-6789',
      });

      const replaced = await requestWith(managerToken)
        .put('/api/privacy/breach-contacts/IncidentCommander')
        .send({ name: 'Vikram Shah', email: 'vikram.shah@example.com' })
        .expect(200);
      expect(replaced.body.id).toBe(commander.body.id);
      expect(replaced.body.name).toBe('Vikram Shah');

      const listed = await requestWith(readToken)
        .get('/api/privacy/breach-contacts')
        .expect(200);
      expect(
        listed.body.contacts.map((c: { configured: boolean }) => c.configured),
      ).toEqual([true, true, true]);
      expect(
        listed.body.contacts.find(
          (c: { role: string }) => c.role === 'IncidentCommander',
        ).name,
      ).toBe('Vikram Shah');
    });

    it('validates role and contact fields and has no delete route', async () => {
      await requestWith(managerToken)
        .put('/api/privacy/breach-contacts/Unknown')
        .send({ name: 'Someone', email: 'someone@example.com' })
        .expect(400);
      await requestWith(managerToken)
        .put('/api/privacy/breach-contacts/DPO')
        .send({ name: '   ', email: 'dpo@example.com' })
        .expect(400);
      await requestWith(managerToken)
        .put('/api/privacy/breach-contacts/DPO')
        .send({ name: 'DPO Name', email: 'not-an-email' })
        .expect(400);
      await requestWith(managerToken)
        .put('/api/privacy/breach-contacts/DPO')
        .send({ name: 'DPO Name', phone: 'call-me-maybe' })
        .expect(400);
      await requestWith(managerToken)
        .put('/api/privacy/breach-contacts/DPO')
        .send({ name: 'DPO Name' })
        .expect(400);
      await requestWith(managerToken)
        .put('/api/privacy/breach-contacts/DPO')
        .send({ name: 'x'.repeat(151), email: 'dpo@example.com' })
        .expect(400);

      const saved = await requestWith(managerToken)
        .put('/api/privacy/breach-contacts/DPO')
        .send({ name: 'Dr. Meera Iyer', email: 'dpo@example.com' })
        .expect(200);
      await requestWith(managerToken)
        .delete('/api/privacy/breach-contacts/DPO')
        .expect(404);
      const listed = await requestWith(readToken)
        .get('/api/privacy/breach-contacts')
        .expect(200);
      expect(
        listed.body.contacts.find((c: { role: string }) => c.role === 'DPO'),
      ).toEqual(saved.body);
    });
  });

  describe('tenant isolation', () => {
    it('keeps policies, contacts, evaluation candidates, and audit flags inside the tenant', async () => {
      const { tenantB, patientB, managerBToken } = await ensureTenantB();
      const oldPatientA = await createPatient(
        new Date(Date.now() - 40 * DAY_MS),
      );

      await requestWith(managerToken)
        .put('/api/privacy/retention-policies/Patients')
        .send({ enabled: true, retentionDays: 30 })
        .expect(200);
      await requestWith(managerToken)
        .put('/api/privacy/breach-contacts/DPO')
        .send({ name: 'Tenant A DPO', email: 'dpo-a@example.com' })
        .expect(200);

      const policiesB = await requestWith(managerBToken)
        .get('/api/privacy/retention-policies')
        .expect(200);
      expect(
        policiesB.body.categories.every(
          (c: { configured: boolean; enabled: boolean }) =>
            c.configured === false && c.enabled === false,
        ),
      ).toBe(true);
      const contactsB = await requestWith(managerBToken)
        .get('/api/privacy/breach-contacts')
        .expect(200);
      expect(
        contactsB.body.contacts.every(
          (c: { configured: boolean }) => c.configured === false,
        ),
      ).toBe(true);

      await requestWith(managerBToken)
        .put('/api/privacy/retention-policies/Patients')
        .send({ enabled: true, retentionDays: 60 })
        .expect(200);
      await requestWith(managerBToken)
        .put('/api/privacy/breach-contacts/DPO')
        .send({ name: 'Tenant B DPO', email: 'dpo-b@example.com' })
        .expect(200);

      const policiesA = await requestWith(managerToken)
        .get('/api/privacy/retention-policies')
        .expect(200);
      expect(
        policiesA.body.categories.find(
          (c: { category: string }) => c.category === 'Patients',
        ).retentionDays,
      ).toBe(30);
      const contactsA = await requestWith(managerToken)
        .get('/api/privacy/breach-contacts')
        .expect(200);
      expect(
        contactsA.body.contacts.find((c: { role: string }) => c.role === 'DPO')
          .name,
      ).toBe('Tenant A DPO');

      const evalA = await requestWith(managerToken)
        .post('/api/privacy/retention-policies/evaluate')
        .expect(200);
      const patientsA = evalA.body.policies.find(
        (p: { category: string }) => p.category === 'Patients',
      );
      expect(patientsA.candidateCount).toBe(1);
      expect(patientsA.flaggedCandidates).toEqual([
        { table: 'patients', id: oldPatientA },
      ]);

      const evalB = await requestWith(managerBToken)
        .post('/api/privacy/retention-policies/evaluate')
        .expect(200);
      const patientsB = evalB.body.policies.find(
        (p: { category: string }) => p.category === 'Patients',
      );
      expect(patientsB.candidateCount).toBe(1);
      expect(patientsB.flaggedCandidates).toEqual([
        { table: 'patients', id: patientB },
      ]);
      expect(patientsB.retentionDays).toBe(60);

      const auditsB: {
        tableName: string;
        changedByAccountId: string;
      }[] = await runTenantSql(
        tenantB,
        `SELECT "tableName", "changedByAccountId" FROM audit_records WHERE "tableName" = 'retention_policies'`,
      );
      expect(auditsB).toEqual([
        {
          tableName: 'retention_policies',
          changedByAccountId: 'privacy-config-manager-b',
        },
      ]);
      const auditsA: { tableName: string }[] = await runTenantSql(
        ctx,
        `SELECT "tableName" FROM audit_records WHERE "tableName" = 'retention_policies'`,
      );
      expect(auditsA).toHaveLength(1);
    });
  });
});
