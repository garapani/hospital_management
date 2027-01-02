import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { JwtService } from '@nestjs/jwt';
import { DataSource } from 'typeorm';
import { AuthContextMiddleware } from '@hospital/auth-guards';
import { TenantContextMiddleware, TenantContextService } from '@hospital/tenant-context';
import { ExcelService } from '@hospital/excel';
import { createApiValidationPipe } from '../app/api-validation-pipe.js';
import { TenantConnectionService } from '../database/tenant-connection.service.js';
import {
  setupTenantTestContext,
  teardownTenantTestContext,
  TenantTestContext,
} from '../testing/tenant-test-context.js';
import { signTestToken } from '../testing/test-jwt.js';
import { resolveJwtSecret } from '../auth/jwt-secret.js';
import { HsnSacCatalogController } from './hsn-sac-catalog.controller.js';
import { HsnSacCatalogService } from './hsn-sac-catalog.service.js';
import { HsnSacTaxRatesController } from './hsn-sac-tax-rates.controller.js';
import { HsnSacTaxRatesService } from './hsn-sac-tax-rates.service.js';
import { GstRateResolverService } from './gst-rate-resolver.service.js';
import { GstSummaryExportService } from './gst-summary-export.service.js';
import { todayInIndia } from './gst-date.util.js';

const CODE_PREFIX = 'GSTGOVB';

function addDays(date: string, days: number): string {
  const [year, month, day] = date.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

function code(suffix: string): string {
  return `${CODE_PREFIX}${suffix}`;
}

describe('GST rate governance HTTP — permissions and tenant isolation (integration)', () => {
  let app: INestApplication;
  let ctx: TenantTestContext;
  let tenantB: TenantTestContext;
  let noPermissionToken: string;
  let billingStaffToken: string;
  let hospitalAdminToken: string;
  let tenantBToken: string;
  let superAdminToken: string;

  async function cleanPublicCatalog(dataSource: DataSource): Promise<void> {
    await dataSource.query(
      `DELETE FROM public.hsn_sac_rate_audit_log
       WHERE "catalogId" IN (SELECT id FROM public.hsn_sac_catalog WHERE code LIKE $1)`,
      [`${CODE_PREFIX}%`],
    );
    await dataSource.query(`DELETE FROM public.hsn_sac_catalog WHERE code LIKE $1`, [`${CODE_PREFIX}%`]);
  }

  beforeAll(async () => {
    ctx = await setupTenantTestContext({ namePrefix: 'gst_gov_http', seedRbac: true });
    tenantB = await ctx.createTenant();
    await cleanPublicCatalog(ctx.dataSource);

    noPermissionToken = await signTestToken({
      sub: 'gst-http-no-perm',
      hospitalId: ctx.tenantId,
    });
    // Billing counter staff hold billing.manage but are not tenant admins: they must not be able
    // to change tenant tax overrides (the old billing.manage gate on /billing/hsn-sac-rates).
    billingStaffToken = await signTestToken({
      sub: 'gst-http-billing-staff',
      hospitalId: ctx.tenantId,
      permissions: ['billing.manage', 'billing.read'],
    });
    hospitalAdminToken = await signTestToken({
      sub: 'gst-http-hospital-admin',
      hospitalId: ctx.tenantId,
      permissions: ['billing.manage', 'billing.read', 'master-data.manage', 'billing.gst-override.manage'],
    });
    tenantBToken = await signTestToken({
      sub: 'gst-http-tenant-b',
      hospitalId: tenantB.tenantId,
      permissions: ['billing.read', 'billing.gst-override.manage'],
    });
    superAdminToken = await signTestToken({
      sub: 'gst-http-super-admin',
      hospitalId: ctx.tenantId,
      permissions: ['billing.read', 'billing.gst-catalog.manage', 'billing.gst-override.manage'],
    });

    const moduleRef = await Test.createTestingModule({
      controllers: [HsnSacTaxRatesController, HsnSacCatalogController],
      providers: [
        HsnSacTaxRatesService,
        HsnSacCatalogService,
        GstRateResolverService,
        GstSummaryExportService,
        ExcelService,
        { provide: TenantConnectionService, useValue: ctx.tenantConnection },
        { provide: TenantContextService, useValue: ctx.tenantContext },
        { provide: DataSource, useValue: ctx.dataSource },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    app.useGlobalPipes(createApiValidationPipe());
    const jwtService = new JwtService({ secret: resolveJwtSecret() });
    const authContextMiddleware = new AuthContextMiddleware(jwtService);
    app.use(authContextMiddleware.use.bind(authContextMiddleware));
    const tenantContextMiddleware = new TenantContextMiddleware(moduleRef.get(TenantContextService));
    app.use(tenantContextMiddleware.use.bind(tenantContextMiddleware));
    await app.init();
  });

  afterAll(async () => {
    await cleanPublicCatalog(ctx.dataSource);
    await teardownTenantTestContext(ctx);
    await app.close();
  });

  it('rejects global catalog writes without billing.gst-catalog.manage — including hospital admins holding billing.manage', async () => {
    const createBody = {
      code: code('DENIED'),
      description: 'Must not be created',
      category: 'HSN',
      ratePercent: 18,
      effectiveFrom: todayInIndia(),
    };
    for (const token of [noPermissionToken, billingStaffToken, hospitalAdminToken]) {
      const response = await request(app.getHttpServer())
        .post('/platform/gst/hsn-sac-catalog')
        .set('Authorization', `Bearer ${token}`)
        .send(createBody);
      expect(response.status).toBe(403);
    }
    const rows = await ctx.dataSource.query(
      `SELECT count(*)::int AS count FROM public.hsn_sac_catalog WHERE code = $1`,
      [code('DENIED')],
    );
    expect(rows[0].count).toBe(0);
  });

  it('allows Super Admin to create/edit future-dated global versions and view history, while hospital admins can only read', async () => {
    const today = todayInIndia();
    const future = addDays(today, 20);

    const created = await request(app.getHttpServer())
      .post('/platform/gst/hsn-sac-catalog')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        code: code('01'),
        description: 'Global consultation service',
        category: 'SAC',
        ratePercent: 12,
        effectiveFrom: today,
      });
    expect(created.status).toBe(201);
    expect(created.body).toMatchObject({
      code: code('01'),
      description: 'Global consultation service',
      category: 'SAC',
      isActive: true,
      effectiveRatePercent: 12,
      effectiveFrom: today,
    });
    const catalogId = created.body.id as string;

    const added = await request(app.getHttpServer())
      .post(`/platform/gst/hsn-sac-catalog/${catalogId}/versions`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ ratePercent: 15, effectiveFrom: future });
    expect(added.status).toBe(201);
    expect(added.body).toMatchObject({ ratePercent: 15, effectiveFrom: future, editable: true });
    const versionId = added.body.id as string;

    const edited = await request(app.getHttpServer())
      .patch(`/platform/gst/hsn-sac-catalog/${catalogId}/versions/${versionId}`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ ratePercent: 16 });
    expect(edited.status).toBe(200);
    expect(edited.body.ratePercent).toBe(16);

    const history = await request(app.getHttpServer())
      .get(`/platform/gst/hsn-sac-catalog/${catalogId}/history`)
      .set('Authorization', `Bearer ${superAdminToken}`);
    expect(history.status).toBe(200);
    expect(history.body.entry.code).toBe(code('01'));
    expect(history.body.versions.map((v: { ratePercent: number }) => v.ratePercent)).toEqual([12, 16]);
    expect(history.body.auditTrail[0].action).toBe('version.update');
    expect(history.body.auditTrail[0].actorAccountId).toBe('gst-http-super-admin');

    // Hospital admin may read the global catalog (shared tax reference data) but not its
    // management history or any mutation.
    const hospitalList = await request(app.getHttpServer())
      .get('/platform/gst/hsn-sac-catalog')
      .set('Authorization', `Bearer ${hospitalAdminToken}`);
    expect(hospitalList.status).toBe(200);
    expect(hospitalList.body.map((entry: { code: string }) => entry.code)).toContain(code('01'));

    const hospitalHistory = await request(app.getHttpServer())
      .get(`/platform/gst/hsn-sac-catalog/${catalogId}/history`)
      .set('Authorization', `Bearer ${hospitalAdminToken}`);
    expect(hospitalHistory.status).toBe(403);

    const deniedEdit = await request(app.getHttpServer())
      .patch(`/platform/gst/hsn-sac-catalog/${catalogId}`)
      .set('Authorization', `Bearer ${hospitalAdminToken}`)
      .send({ description: 'Hospital admin edit' });
    expect(deniedEdit.status).toBe(403);
    const deniedVersion = await request(app.getHttpServer())
      .patch(`/platform/gst/hsn-sac-catalog/${catalogId}/versions/${versionId}`)
      .set('Authorization', `Bearer ${hospitalAdminToken}`)
      .send({ ratePercent: 1 });
    expect(deniedVersion.status).toBe(403);
    const deniedAdd = await request(app.getHttpServer())
      .post(`/platform/gst/hsn-sac-catalog/${catalogId}/versions`)
      .set('Authorization', `Bearer ${hospitalAdminToken}`)
      .send({ ratePercent: 1, effectiveFrom: addDays(today, 30) });
    expect(deniedAdd.status).toBe(403);

    // NoPermission token cannot even read.
    const deniedRead = await request(app.getHttpServer())
      .get('/platform/gst/hsn-sac-catalog')
      .set('Authorization', `Bearer ${noPermissionToken}`);
    expect(deniedRead.status).toBe(403);
  });

  it('gates tenant override writes by billing.gst-override.manage and preserves the legacy response shape', async () => {
    const today = todayInIndia();
    const future = addDays(today, 15);
    const body = {
      code: code('02'),
      description: 'Tenant override',
      category: 'HSN',
      ratePercent: 5,
    };

    // billing.manage alone (billing staff) can no longer change rates.
    const deniedStaff = await request(app.getHttpServer())
      .post('/billing/hsn-sac-rates')
      .set('Authorization', `Bearer ${billingStaffToken}`)
      .send(body);
    expect(deniedStaff.status).toBe(403);

    const created = await request(app.getHttpServer())
      .post('/billing/hsn-sac-rates')
      .set('Authorization', `Bearer ${hospitalAdminToken}`)
      .send(body);
    expect(created.status).toBe(201);
    expect(created.body).toMatchObject({
      code: code('02'),
      description: 'Tenant override',
      category: 'HSN',
      ratePercent: 5,
      isActive: true,
      effectiveFrom: today,
    });
    expect(typeof created.body.createdAt).toBe('string');
    expect(typeof created.body.updatedAt).toBe('string');
    const overrideId = created.body.id as string;

    const deniedStaffPatch = await request(app.getHttpServer())
      .patch(`/billing/hsn-sac-rates/${overrideId}`)
      .set('Authorization', `Bearer ${billingStaffToken}`)
      .send({ ratePercent: 7 });
    expect(deniedStaffPatch.status).toBe(403);

    const patched = await request(app.getHttpServer())
      .patch(`/billing/hsn-sac-rates/${overrideId}`)
      .set('Authorization', `Bearer ${hospitalAdminToken}`)
      .send({ ratePercent: 7 });
    expect(patched.status).toBe(200);
    expect(patched.body.ratePercent).toBe(7);

    const deniedStaffVersion = await request(app.getHttpServer())
      .post(`/billing/hsn-sac-rates/${overrideId}/versions`)
      .set('Authorization', `Bearer ${billingStaffToken}`)
      .send({ ratePercent: 9, effectiveFrom: future });
    expect(deniedStaffVersion.status).toBe(403);

    const added = await request(app.getHttpServer())
      .post(`/billing/hsn-sac-rates/${overrideId}/versions`)
      .set('Authorization', `Bearer ${hospitalAdminToken}`)
      .send({ ratePercent: 9, effectiveFrom: future });
    expect(added.status).toBe(201);
    expect(added.body).toMatchObject({ ratePercent: 9, effectiveFrom: future, editable: true });
    const versionId = added.body.id as string;

    const edited = await request(app.getHttpServer())
      .patch(`/billing/hsn-sac-rates/${overrideId}/versions/${versionId}`)
      .set('Authorization', `Bearer ${hospitalAdminToken}`)
      .send({ ratePercent: 10 });
    expect(edited.status).toBe(200);
    expect(edited.body.ratePercent).toBe(10);

    // Billing staff may still read the flat override list, but not the admin audit history.
    const list = await request(app.getHttpServer())
      .get('/billing/hsn-sac-rates')
      .set('Authorization', `Bearer ${billingStaffToken}`);
    expect(list.status).toBe(200);
    expect(list.body.find((entry: { code: string }) => entry.code === code('02'))).toMatchObject({
      ratePercent: 7,
      effectiveFrom: today,
    });

    const deniedHistory = await request(app.getHttpServer())
      .get(`/billing/hsn-sac-rates/${overrideId}/history`)
      .set('Authorization', `Bearer ${billingStaffToken}`);
    expect(deniedHistory.status).toBe(403);

    const history = await request(app.getHttpServer())
      .get(`/billing/hsn-sac-rates/${overrideId}/history`)
      .set('Authorization', `Bearer ${hospitalAdminToken}`);
    expect(history.status).toBe(200);
    expect(history.body.versions.map((v: { ratePercent: number }) => v.ratePercent)).toEqual([7, 10]);
    expect(history.body.auditTrail.length).toBeGreaterThanOrEqual(4);
    expect(history.body.auditTrail.every((row: { changedByAccountId: string }) => row.changedByAccountId === 'gst-http-hospital-admin')).toBe(true);
  });

  it('resolves tenant catalog → no match through HTTP (a global template is never implicit), lists templates, and imports them explicitly', async () => {
    const today = todayInIndia();
    const global = await request(app.getHttpServer())
      .post('/platform/gst/hsn-sac-catalog')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        code: code('03'),
        description: 'Global template code',
        category: 'HSN',
        ratePercent: 12,
        effectiveFrom: today,
      });
    expect(global.status).toBe(201);

    // Any billing reader may browse the template library (reference data only).
    const templates = await request(app.getHttpServer())
      .get('/billing/hsn-sac-rates/templates')
      .query({ effectiveOn: today })
      .set('Authorization', `Bearer ${billingStaffToken}`);
    expect(templates.status).toBe(200);
    expect(templates.body.find((entry: { code: string }) => entry.code === code('03'))).toMatchObject({
      description: 'Global template code',
      category: 'HSN',
      effectiveRatePercent: 12,
      effectiveFrom: today,
    });
    const badTemplates = await request(app.getHttpServer())
      .get('/billing/hsn-sac-rates/templates')
      .query({ effectiveOn: 'not-a-date' })
      .set('Authorization', `Bearer ${billingStaffToken}`);
    expect(badTemplates.status).toBe(400);

    // Billing staff can browse templates but cannot import them (admin configuration).
    const deniedImport = await request(app.getHttpServer())
      .post('/billing/hsn-sac-rates/templates/import')
      .set('Authorization', `Bearer ${billingStaffToken}`)
      .send({ codes: [code('03')] });
    expect(deniedImport.status).toBe(403);

    const tenantAOverride = await request(app.getHttpServer())
      .post('/billing/hsn-sac-rates')
      .set('Authorization', `Bearer ${hospitalAdminToken}`)
      .send({ code: code('03'), description: 'Tenant A', category: 'HSN', ratePercent: 5 });
    expect(tenantAOverride.status).toBe(201);
    const tenantAOverrideId = tenantAOverride.body.id as string;

    const resolvedA = await request(app.getHttpServer())
      .get('/billing/hsn-sac-rates/resolve')
      .query({ code: code('03'), effectiveOn: today })
      .set('Authorization', `Bearer ${hospitalAdminToken}`);
    expect(resolvedA.status).toBe(200);
    expect(resolvedA.body).toEqual({
      code: code('03'),
      matched: true,
      ratePercent: 5,
      source: 'tenant',
      effectiveFrom: today,
    });

    const resolvedB = await request(app.getHttpServer())
      .get('/billing/hsn-sac-rates/resolve')
      .query({ code: code('03'), effectiveOn: today })
      .set('Authorization', `Bearer ${tenantBToken}`);
    expect(resolvedB.status).toBe(200);
    expect(resolvedB.body).toEqual({
      code: code('03'),
      matched: false,
      ratePercent: null,
      source: null,
      effectiveFrom: null,
    });

    const listB = await request(app.getHttpServer())
      .get('/billing/hsn-sac-rates')
      .set('Authorization', `Bearer ${tenantBToken}`);
    expect(listB.status).toBe(200);
    expect(listB.body).toEqual([]);

    // Tenant B imports the template explicitly; it then resolves from B's own catalog.
    const importB = await request(app.getHttpServer())
      .post('/billing/hsn-sac-rates/templates/import')
      .set('Authorization', `Bearer ${tenantBToken}`)
      .send({ codes: [code('03')] });
    expect(importB.status).toBe(201);
    expect(importB.body.imported).toHaveLength(1);
    expect(importB.body.imported[0]).toMatchObject({
      code: code('03'),
      description: 'Global template code',
      category: 'HSN',
      ratePercent: 12,
      effectiveFrom: today,
    });
    expect(importB.body.skipped).toEqual([]);
    const resolvedBAfterImport = await request(app.getHttpServer())
      .get('/billing/hsn-sac-rates/resolve')
      .query({ code: code('03'), effectiveOn: today })
      .set('Authorization', `Bearer ${tenantBToken}`);
    expect(resolvedBAfterImport.status).toBe(200);
    expect(resolvedBAfterImport.body).toEqual({
      code: code('03'),
      matched: true,
      ratePercent: 12,
      source: 'tenant',
      effectiveFrom: today,
    });
    // A's catalog entry is untouched and still resolves its own rate.
    const resolvedA2 = await request(app.getHttpServer())
      .get('/billing/hsn-sac-rates/resolve')
      .query({ code: code('03'), effectiveOn: today })
      .set('Authorization', `Bearer ${hospitalAdminToken}`);
    expect(resolvedA2.body.ratePercent).toBe(5);

    // Import validation: an empty list is rejected by the DTO, a blank-only list by the service.
    const emptyImport = await request(app.getHttpServer())
      .post('/billing/hsn-sac-rates/templates/import')
      .set('Authorization', `Bearer ${tenantBToken}`)
      .send({ codes: [] });
    expect(emptyImport.status).toBe(400);
    const blankImport = await request(app.getHttpServer())
      .post('/billing/hsn-sac-rates/templates/import')
      .set('Authorization', `Bearer ${tenantBToken}`)
      .send({ codes: ['   '] });
    expect(blankImport.status).toBe(400);

    const crossTenantHistory = await request(app.getHttpServer())
      .get(`/billing/hsn-sac-rates/${tenantAOverrideId}/history`)
      .set('Authorization', `Bearer ${tenantBToken}`);
    expect(crossTenantHistory.status).toBe(404);

    const unmatched = await request(app.getHttpServer())
      .get('/billing/hsn-sac-rates/resolve')
      .query({ code: code('NOPE') })
      .set('Authorization', `Bearer ${tenantBToken}`);
    expect(unmatched.status).toBe(200);
    expect(unmatched.body).toEqual({
      code: code('NOPE'),
      matched: false,
      ratePercent: null,
      source: null,
      effectiveFrom: null,
    });

    const badId = await request(app.getHttpServer())
      .get('/billing/hsn-sac-rates/not-a-uuid/history')
      .set('Authorization', `Bearer ${tenantBToken}`);
    expect(badId.status).toBe(400);
  });
});
