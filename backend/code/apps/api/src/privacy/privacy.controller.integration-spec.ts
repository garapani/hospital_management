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
import { AuditRecord } from '../audit/entities/audit-record.entity.js';
import { resolveJwtSecret } from '../auth/jwt-secret.js';
import { signTestToken } from '../testing/test-jwt.js';
import {
  setupTenantTestContext,
  teardownTenantTestContext,
  TenantTestContext,
} from '../testing/tenant-test-context.js';

describe('PrivacyController (integration)', () => {
  let app: INestApplication;
  let ctx: TenantTestContext;

  let managerToken: string;
  let readToken: string;
  let manageOnlyToken: string;
  let patientPermsToken: string;
  let portalToken: string;
  let patientA: string;
  let patientCounter = 0;

  /**
   * Provision the second tenant lazily (only isolation tests need it) — provisioning two full
   * tenant schemas plus the RBAC seed in beforeAll can exceed the hook timeout on a busy dev DB.
   */
  let tenantBSetup:
    | Promise<{
        tenantB: TenantTestContext;
        patientB: string;
        token: string;
      }>
    | undefined;

  function ensureTenantB(): Promise<{
    tenantB: TenantTestContext;
    patientB: string;
    token: string;
  }> {
    tenantBSetup ??= (async () => {
      const tenantB = await ctx.createTenant();
      const patientB = await createPatient(tenantB);
      const token = await signTestToken({
        sub: 'privacy-manager-b',
        hospitalId: tenantB.tenantId,
        permissions: ['privacy.read', 'privacy.manage'],
      });
      return { tenantB, patientB, token };
    })();
    return tenantBSetup;
  }

  function createPatient(tenant: TenantTestContext = ctx): Promise<string> {
    patientCounter += 1;
    return tenant.inTenant(() =>
      tenant.tenantConnection.runInTenantSchema(async (manager) => {
        const rows: { id: string }[] = await manager.query(
          `INSERT INTO patients ("patientNo", "firstName", "lastName", gender, "phoneNumber")
           VALUES ($1, 'Privacy', 'Controller', 'Male', '9000000011')
           RETURNING id`,
          [`PRIVC-${String(patientCounter).padStart(4, '0')}`],
        );
        return rows[0].id;
      }),
    );
  }

  function requestWith(token?: string) {
    const server = app.getHttpServer();
    const withAuth = <T extends { set(field: string, value: string): T }>(
      req: T,
    ): T => (token ? req.set('Authorization', `Bearer ${token}`) : req);
    return {
      get: (url: string) => withAuth(request(server).get(url)),
      post: (url: string) => withAuth(request(server).post(url)),
      patch: (url: string) => withAuth(request(server).patch(url)),
      delete: (url: string) => withAuth(request(server).delete(url)),
    };
  }

  beforeAll(async () => {
    ctx = await setupTenantTestContext({
      namePrefix: 'privacy_ctrl',
      seedRbac: true,
    });

    patientA = await createPatient(ctx);

    managerToken = await signTestToken({
      sub: 'privacy-manager-1',
      hospitalId: ctx.tenantId,
      permissions: ['privacy.read', 'privacy.manage'],
    });
    readToken = await signTestToken({
      sub: 'privacy-reader-1',
      hospitalId: ctx.tenantId,
      permissions: ['privacy.read'],
    });
    manageOnlyToken = await signTestToken({
      sub: 'privacy-manager-only-1',
      hospitalId: ctx.tenantId,
      permissions: ['privacy.manage'],
    });
    patientPermsToken = await signTestToken({
      sub: 'patients-staff-1',
      hospitalId: ctx.tenantId,
      permissions: ['patients.read', 'patients.create', 'patients.update'],
    });
    portalToken = await signTestToken({
      sub: 'portal-patient-1',
      hospitalId: ctx.tenantId,
      permissions: [],
      accountType: 'patient',
      patientId: patientA,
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

  describe('permissions and authentication', () => {
    const validBody = () => ({
      patientId: patientA,
      requestType: 'Access',
      requesterName: 'Asha Rao',
      description: 'Requesting a copy of my records',
    });

    it('requires authentication on every route (401 without a token)', async () => {
      await request(app.getHttpServer())
        .post('/api/privacy/data-subject-requests')
        .send(validBody())
        .expect(401);
      await request(app.getHttpServer())
        .get('/api/privacy/data-subject-requests')
        .expect(401);
      await request(app.getHttpServer())
        .get('/api/privacy/grievances')
        .expect(401);
    });

    it('denies create/update without privacy.manage and list/get without privacy.read', async () => {
      await requestWith(readToken)
        .post('/api/privacy/data-subject-requests')
        .send(validBody())
        .expect(403);
      await requestWith(patientPermsToken)
        .post('/api/privacy/data-subject-requests')
        .send(validBody())
        .expect(403);
      await requestWith(portalToken)
        .get('/api/privacy/data-subject-requests')
        .expect(403);
      await requestWith(portalToken)
        .get('/api/privacy/grievances')
        .expect(403);

      // manage-only does not imply read (separate permissions, like other modules).
      await requestWith(manageOnlyToken)
        .get('/api/privacy/data-subject-requests')
        .expect(403);
      await requestWith(manageOnlyToken)
        .get('/api/privacy/grievances')
        .expect(403);

      const created = await requestWith(managerToken)
        .post('/api/privacy/data-subject-requests')
        .send(validBody())
        .expect(201);
      await requestWith(readToken)
        .patch(`/api/privacy/data-subject-requests/${created.body.id}`)
        .send({ status: 'InProgress' })
        .expect(403);
      await requestWith(patientPermsToken)
        .get('/api/privacy/data-subject-requests')
        .expect(403);
    });

    it('lets privacy.read list/get and privacy.manage create/update', async () => {
      const created = await requestWith(managerToken)
        .post('/api/privacy/data-subject-requests')
        .send(validBody())
        .expect(201);
      await requestWith(readToken)
        .get('/api/privacy/data-subject-requests')
        .expect(200);
      await requestWith(readToken)
        .get(`/api/privacy/data-subject-requests/${created.body.id}`)
        .expect(200);
      await requestWith(managerToken)
        .patch(`/api/privacy/data-subject-requests/${created.body.id}`)
        .send({ status: 'InProgress' })
        .expect(200);
    });
  });

  describe('data-subject requests over HTTP', () => {
    it('creates, lists, gets, advances, and resolves a request end-to-end; never accepts client-supplied actor fields', async () => {
      const created = await requestWith(managerToken)
        .post('/api/privacy/data-subject-requests')
        .send({
          patientId: patientA,
          requestType: 'Correction',
          requesterName: 'Asha Rao',
          requesterRelationship: 'Self',
          requesterContact: '9999999999',
          description: 'Correct my surname spelling',
          status: 'Completed',
          resolvedBy: 'spoofed-actor',
          createdBy: 'spoofed-creator',
          resolution: 'spoofed resolution',
        })
        .expect(201);
      expect(created.body.patientId).toBe(patientA);
      expect(created.body.requestType).toBe('Correction');
      expect(created.body.status).toBe('Open');
      expect(created.body.resolution).toBeNull();
      expect(created.body.resolvedBy).toBeNull();
      expect(created.body.createdBy).toBe('privacy-manager-1');
      expect(created.body.updatedBy).toBe('privacy-manager-1');

      const list = await requestWith(readToken)
        .get('/api/privacy/data-subject-requests')
        .query({ patientId: patientA, requestType: 'Correction', status: 'Open' })
        .expect(200);
      expect(list.body.data.map((r: { id: string }) => r.id)).toContain(created.body.id);
      expect(list.body.meta).toMatchObject({ total: expect.any(Number), page: 1 });

      const fetched = await requestWith(readToken)
        .get(`/api/privacy/data-subject-requests/${created.body.id}`)
        .expect(200);
      expect(fetched.body.id).toBe(created.body.id);

      const started = await requestWith(managerToken)
        .patch(`/api/privacy/data-subject-requests/${created.body.id}`)
        .send({ status: 'InProgress' })
        .expect(200);
      expect(started.body.status).toBe('InProgress');

      const completed = await requestWith(managerToken)
        .patch(`/api/privacy/data-subject-requests/${created.body.id}`)
        .send({
          status: 'Completed',
          resolution: 'Surname corrected through patient update',
          resolvedBy: 'spoofed-actor-2',
        })
        .expect(200);
      expect(completed.body.status).toBe('Completed');
      expect(completed.body.resolution).toBe('Surname corrected through patient update');
      expect(completed.body.resolvedBy).toBe('privacy-manager-1');
      expect(completed.body.resolvedAt).toEqual(expect.any(String));

      // Terminal records are locked.
      await requestWith(managerToken)
        .patch(`/api/privacy/data-subject-requests/${created.body.id}`)
        .send({ status: 'Rejected', resolution: 'Too late' })
        .expect(409);

      // Completion of a Correction request leaves an audit-visible marker on the patient.
      const markers: AuditRecord[] = await ctx.inTenant(() =>
        ctx.tenantConnection.runInTenantSchema((manager) =>
          manager.getRepository(AuditRecord).find({
            where: { tableName: 'patients', recordId: patientA },
          }),
        ),
      );
      expect(markers).toHaveLength(1);
      expect(markers[0].changedByAccountId).toBe('privacy-manager-1');
      expect(markers[0].diff).toEqual([
        { field: 'dpdpRequestId', before: null, after: created.body.id },
        { field: 'dpdpRequestType', before: null, after: 'Correction' },
      ]);
    });

    it('validates create/update payloads with 400 and unknown patient/record ids with 404/400', async () => {
      await requestWith(managerToken)
        .post('/api/privacy/data-subject-requests')
        .send({ patientId: patientA, requestType: 'Access', description: 'missing requester' })
        .expect(400);
      await requestWith(managerToken)
        .post('/api/privacy/data-subject-requests')
        .send({
          patientId: patientA,
          requestType: 'Access',
          requesterName: '   ',
          description: 'blank requester',
        })
        .expect(400);
      await requestWith(managerToken)
        .post('/api/privacy/data-subject-requests')
        .send({
          patientId: patientA,
          requestType: 'Erasure',
          requesterName: 'Asha',
          description: 'bad type',
        })
        .expect(400);
      await requestWith(managerToken)
        .post('/api/privacy/data-subject-requests')
        .send({
          patientId: 'not-a-uuid',
          requestType: 'Access',
          requesterName: 'Asha',
          description: 'bad patient id',
        })
        .expect(400);
      await requestWith(managerToken)
        .post('/api/privacy/data-subject-requests')
        .send({
          patientId: '00000000-0000-4000-8000-000000000404',
          requestType: 'Access',
          requesterName: 'Asha',
          description: 'unknown patient',
        })
        .expect(404);

      await requestWith(readToken)
        .get('/api/privacy/data-subject-requests/not-a-uuid')
        .expect(400);
      await requestWith(readToken)
        .get('/api/privacy/data-subject-requests/00000000-0000-4000-8000-000000000404')
        .expect(404);

      const created = await requestWith(managerToken)
        .post('/api/privacy/data-subject-requests')
        .send({
          patientId: patientA,
          requestType: 'Access',
          requesterName: 'Asha',
          description: 'Update validation',
        })
        .expect(201);
      await requestWith(managerToken)
        .patch(`/api/privacy/data-subject-requests/${created.body.id}`)
        .send({})
        .expect(400);
      await requestWith(managerToken)
        .patch(`/api/privacy/data-subject-requests/${created.body.id}`)
        .send({ status: 'NotAStatus' })
        .expect(400);
      await requestWith(managerToken)
        .patch(`/api/privacy/data-subject-requests/${created.body.id}`)
        .send({ status: 'Completed' })
        .expect(400);
      await requestWith(managerToken)
        .patch(`/api/privacy/data-subject-requests/${created.body.id}`)
        .send({ status: 'InProgress', resolution: 'not yet allowed' })
        .expect(400);
      await requestWith(managerToken)
        .patch(`/api/privacy/data-subject-requests/${created.body.id}`)
        .send({ status: 'Open' })
        .expect(409);
      await requestWith(managerToken)
        .patch(`/api/privacy/data-subject-requests/${created.body.id}`)
        .send({ resolution: 'resolution without status' })
        .expect(400);
      await requestWith(managerToken)
        .patch('/api/privacy/data-subject-requests/00000000-0000-4000-8000-000000000404')
        .send({ status: 'InProgress' })
        .expect(404);
      await requestWith(managerToken)
        .patch('/api/privacy/data-subject-requests/not-a-uuid')
        .send({ status: 'InProgress' })
        .expect(400);
    });

    it('has no delete route: a DELETE attempt returns 404 and the record remains retrievable', async () => {
      const created = await requestWith(managerToken)
        .post('/api/privacy/data-subject-requests')
        .send({
          patientId: patientA,
          requestType: 'Access',
          requesterName: 'Asha',
          description: 'No delete route',
        })
        .expect(201);
      await requestWith(managerToken)
        .delete(`/api/privacy/data-subject-requests/${created.body.id}`)
        .expect(404);
      const stillThere = await requestWith(readToken)
        .get(`/api/privacy/data-subject-requests/${created.body.id}`)
        .expect(200);
      expect(stillThere.body.id).toBe(created.body.id);
    });

    it('isolates data-subject requests between tenants over HTTP', async () => {
      const { patientB, token: tenantBManagerToken } = await ensureTenantB();
      const createdB = await requestWith(tenantBManagerToken)
        .post('/api/privacy/data-subject-requests')
        .send({
          patientId: patientB,
          requestType: 'Access',
          requesterName: 'Tenant B patient',
          description: 'Tenant B request',
        })
        .expect(201);

      await requestWith(readToken)
        .get(`/api/privacy/data-subject-requests/${createdB.body.id}`)
        .expect(404);
      await requestWith(managerToken)
        .patch(`/api/privacy/data-subject-requests/${createdB.body.id}`)
        .send({ status: 'InProgress' })
        .expect(404);
      const listA = await requestWith(readToken)
        .get('/api/privacy/data-subject-requests')
        .query({ limit: 100 })
        .expect(200);
      expect(
        listA.body.data.map((r: { id: string }) => r.id),
      ).not.toContain(createdB.body.id);
      // Linking another tenant's patient is refused as not found in this tenant.
      await requestWith(managerToken)
        .post('/api/privacy/data-subject-requests')
        .send({
          patientId: patientB,
          requestType: 'Access',
          requesterName: 'Cross tenant',
          description: 'Should not link tenant B patient',
        })
        .expect(404);
    });
  });

  describe('grievances over HTTP', () => {
    const validGrievance = () => ({
      patientId: patientA,
      subject: 'Billing desk behaviour',
      description: 'Staff refused to explain a charge',
      requesterName: 'Ravi Kumar',
      requesterContact: '8888888888',
    });

    it('creates, lists, gets, advances, and resolves a grievance with permission gating', async () => {
      const created = await requestWith(managerToken)
        .post('/api/privacy/grievances')
        .send({
          ...validGrievance(),
          status: 'Resolved',
          resolvedBy: 'spoofed-actor',
          createdBy: 'spoofed-creator',
          resolution: 'spoofed',
        })
        .expect(201);
      expect(created.body.status).toBe('Open');
      expect(created.body.resolvedBy).toBeNull();
      expect(created.body.createdBy).toBe('privacy-manager-1');
      expect(created.body.subject).toBe('Billing desk behaviour');

      await requestWith(readToken)
        .post('/api/privacy/grievances')
        .send(validGrievance())
        .expect(403);
      await requestWith(patientPermsToken)
        .post('/api/privacy/grievances')
        .send(validGrievance())
        .expect(403);
      await requestWith(readToken)
        .get('/api/privacy/grievances')
        .query({ patientId: patientA, status: 'Open' })
        .expect(200);
      await requestWith(readToken)
        .get(`/api/privacy/grievances/${created.body.id}`)
        .expect(200);
      await requestWith(readToken)
        .patch(`/api/privacy/grievances/${created.body.id}`)
        .send({ status: 'InProgress' })
        .expect(403);

      await requestWith(managerToken)
        .patch(`/api/privacy/grievances/${created.body.id}`)
        .send({ status: 'InProgress' })
        .expect(200);
      const resolved = await requestWith(managerToken)
        .patch(`/api/privacy/grievances/${created.body.id}`)
        .send({
          status: 'Resolved',
          resolution: 'Apology issued and charge explained',
        })
        .expect(200);
      expect(resolved.body.status).toBe('Resolved');
      expect(resolved.body.resolvedBy).toBe('privacy-manager-1');
      expect(resolved.body.resolvedAt).toEqual(expect.any(String));

      await requestWith(managerToken)
        .patch(`/api/privacy/grievances/${created.body.id}`)
        .send({ status: 'Rejected', resolution: 'Reopen' })
        .expect(409);
    });

    it('validates grievance payloads and blocks cross-tenant access', async () => {
      const { patientB, token: tenantBManagerToken } = await ensureTenantB();
      await requestWith(managerToken)
        .post('/api/privacy/grievances')
        .send({ ...validGrievance(), subject: '' })
        .expect(400);
      await requestWith(managerToken)
        .post('/api/privacy/grievances')
        .send({ ...validGrievance(), requesterName: '   ' })
        .expect(400);
      await requestWith(managerToken)
        .post('/api/privacy/grievances')
        .send({ ...validGrievance(), patientId: patientB })
        .expect(404);

      const created = await requestWith(managerToken)
        .post('/api/privacy/grievances')
        .send(validGrievance())
        .expect(201);
      await requestWith(managerToken)
        .patch(`/api/privacy/grievances/${created.body.id}`)
        .send({ status: 'Resolved' })
        .expect(400);
      await requestWith(managerToken)
        .patch(`/api/privacy/grievances/${created.body.id}`)
        .send({ status: 'Open' })
        .expect(409);
      await requestWith(managerToken)
        .patch('/api/privacy/grievances/not-a-uuid')
        .send({ status: 'InProgress' })
        .expect(400);
      await requestWith(managerToken)
        .patch('/api/privacy/grievances/00000000-0000-4000-8000-000000000404')
        .send({ status: 'InProgress' })
        .expect(404);

      const createdB = await requestWith(tenantBManagerToken)
        .post('/api/privacy/grievances')
        .send({
          patientId: patientB,
          subject: 'Tenant B grievance',
          description: 'Tenant B details',
          requesterName: 'Tenant B patient',
        })
        .expect(201);
      await requestWith(readToken)
        .get(`/api/privacy/grievances/${createdB.body.id}`)
        .expect(404);
      await requestWith(managerToken)
        .delete(`/api/privacy/grievances/${createdB.body.id}`)
        .expect(404);
    });
  });
});
