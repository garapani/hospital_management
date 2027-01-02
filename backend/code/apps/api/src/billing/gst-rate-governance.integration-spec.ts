import { DataSource } from 'typeorm';
import {
  setupTenantTestContext,
  teardownTenantTestContext,
  TenantTestContext,
} from '../testing/tenant-test-context.js';
import { HsnSacCatalogService } from './hsn-sac-catalog.service.js';
import { HsnSacTaxRatesService } from './hsn-sac-tax-rates.service.js';
import { GstRateResolverService } from './gst-rate-resolver.service.js';
import { todayInIndia } from './gst-date.util.js';

const CODE_PREFIX = 'GSTGOVA';

function addDays(date: string, days: number): string {
  const [year, month, day] = date.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

function code(suffix: string): string {
  return `${CODE_PREFIX}${suffix}`;
}

describe('GST rate governance — tenant catalog, global template library, and explicit import (integration)', () => {
  let ctx: TenantTestContext;
  let tenantB: TenantTestContext;
  let catalog: HsnSacCatalogService;
  let overrides: HsnSacTaxRatesService;
  let resolver: GstRateResolverService;

  async function cleanPublicCatalog(dataSource: DataSource): Promise<void> {
    await dataSource.query(
      `DELETE FROM public.hsn_sac_rate_audit_log
       WHERE "catalogId" IN (SELECT id FROM public.hsn_sac_catalog WHERE code LIKE $1)`,
      [`${CODE_PREFIX}%`],
    );
    await dataSource.query(`DELETE FROM public.hsn_sac_catalog WHERE code LIKE $1`, [`${CODE_PREFIX}%`]);
  }

  function asSuperAdmin<T>(work: () => Promise<T>, correlationId = 'corr-gst-admin'): Promise<T> {
    return ctx.tenantContext.run(
      { tenantId: ctx.tenantId, accountId: 'super-admin-gst', correlationId },
      work,
    );
  }

  function asTenant<T>(
    tenant: TenantTestContext,
    work: () => Promise<T>,
    accountId = 'hospital-admin-gst',
    correlationId = 'corr-gst-tenant',
  ): Promise<T> {
    return tenant.tenantContext.run(
      { tenantId: tenant.tenantId, accountId, correlationId },
      work,
    );
  }

  beforeAll(async () => {
    ctx = await setupTenantTestContext({ namePrefix: 'gst_gov' });
    tenantB = await ctx.createTenant();
    await cleanPublicCatalog(ctx.dataSource);
    catalog = new HsnSacCatalogService(ctx.dataSource, ctx.tenantContext);
    overrides = new HsnSacTaxRatesService(ctx.tenantConnection, ctx.tenantContext);
    resolver = new GstRateResolverService(ctx.tenantConnection);
  });

  afterAll(async () => {
    await cleanPublicCatalog(ctx.dataSource);
    await teardownTenantTestContext(ctx);
  });

  describe('platform-global template library', () => {
    it('creates an entry with an initial version, resolves/list by effective date, and records an audit trail', async () => {
      const created = await asSuperAdmin(() =>
        catalog.createEntry({
          code: ` ${code('01')} `,
          description: '  Diagnostic services  ',
          category: 'SAC',
          ratePercent: 18,
          effectiveFrom: '2025-01-01',
        }),
      );
      expect(created.code).toBe(code('01'));
      expect(created.description).toBe('Diagnostic services');
      expect(created.effectiveRatePercent).toBe(18);
      expect(created.effectiveFrom).toBe('2025-01-01');

      const history = await catalog.getHistory(created.id);
      expect(history.entry).toMatchObject({
        id: created.id,
        code: code('01'),
        description: 'Diagnostic services',
        category: 'SAC',
        isActive: true,
        effectiveRatePercent: 18,
        effectiveFrom: '2025-01-01',
      });
      expect(history.versions).toHaveLength(1);
      expect(history.versions[0]).toMatchObject({
        catalogId: created.id,
        ratePercent: 18,
        effectiveFrom: '2025-01-01',
        editable: false,
        createdBy: 'super-admin-gst',
      });
      // Newest first; both rows carry the acting account and correlation id.
      expect(history.auditTrail.map((row) => row.action)).toEqual([
        'version.create',
        'catalog.create',
      ]);
      expect(history.auditTrail.every((row) => row.actorAccountId === 'super-admin-gst')).toBe(true);
      expect(history.auditTrail.every((row) => row.correlationId === 'corr-gst-admin')).toBe(true);
      expect(history.auditTrail[1].after).toMatchObject({
        code: code('01'),
        description: 'Diagnostic services',
        category: 'SAC',
        isActive: true,
      });
      expect(history.auditTrail[0].after).toMatchObject({
        catalogId: created.id,
        ratePercent: 18,
        effectiveFrom: '2025-01-01',
      });
      expect(history.auditTrail[0].versionId).toBe(history.versions[0].id);

      // Effective-date boundary: inclusive on effectiveFrom, no match before it.
      const before = await asSuperAdmin(() => catalog.list('2024-12-31'));
      const onDate = await asSuperAdmin(() => catalog.list('2025-01-01'));
      expect(before.find((entry) => entry.code === code('01'))?.effectiveRatePercent).toBeNull();
      expect(before.find((entry) => entry.code === code('01'))?.effectiveFrom).toBeNull();
      expect(onDate.find((entry) => entry.code === code('01'))?.effectiveRatePercent).toBe(18);
    });

    it('applies future-dated versions from their effective date inclusive and resolves earlier dates to the prior version', async () => {
      const today = todayInIndia();
      const day10 = addDays(today, 10);
      const day20 = addDays(today, 20);
      const created = await asSuperAdmin(() =>
        catalog.createEntry({
          code: code('02'),
          description: 'Future-dated device',
          category: 'HSN',
          ratePercent: 5,
          effectiveFrom: '2020-01-01',
        }),
      );
      const v1 = await asSuperAdmin(() =>
        catalog.addVersion(created.id, { ratePercent: 12, effectiveFrom: day10 }),
      );
      const v2 = await asSuperAdmin(() =>
        catalog.addVersion(created.id, { ratePercent: 18, effectiveFrom: day20 }),
      );
      expect(v1.editable).toBe(true);
      expect(v2.editable).toBe(true);

      const history = await catalog.getHistory(created.id);
      expect(history.versions.map((v) => [v.effectiveFrom, v.ratePercent])).toEqual([
        ['2020-01-01', 5],
        [day10, 12],
        [day20, 18],
      ]);

      // The template library itself never resolves against a tenant's invoicing catalog: a tenant
      // must explicitly import a template before its rate can apply. Effective-date boundaries
      // are verified through the template listing instead.
      expect(await asTenant(ctx, () => resolver.resolveForDate(code('02'), today))).toBeNull();
      const templateBefore = await asTenant(ctx, () => overrides.listTemplates(addDays(day10, -1)));
      const templateOnDay10 = await asTenant(ctx, () => overrides.listTemplates(day10));
      const templateBetween = await asTenant(ctx, () => overrides.listTemplates(addDays(day20, -1)));
      const templateOnDay20 = await asTenant(ctx, () => overrides.listTemplates(day20));
      expect(templateBefore.find((e) => e.code === code('02'))).toMatchObject({
        effectiveRatePercent: 5,
        effectiveFrom: '2020-01-01',
      });
      expect(templateOnDay10.find((e) => e.code === code('02'))).toMatchObject({
        effectiveRatePercent: 12,
        effectiveFrom: day10,
      });
      expect(templateBetween.find((e) => e.code === code('02'))).toMatchObject({
        effectiveRatePercent: 12,
        effectiveFrom: day10,
      });
      expect(templateOnDay20.find((e) => e.code === code('02'))).toMatchObject({
        effectiveRatePercent: 18,
        effectiveFrom: day20,
      });

      const listBefore = await asSuperAdmin(() => catalog.list(addDays(day10, -1)));
      const listOn = await asSuperAdmin(() => catalog.list(day20));
      expect(listBefore.find((e) => e.code === code('02'))?.effectiveRatePercent).toBe(5);
      expect(listOn.find((e) => e.code === code('02'))?.effectiveRatePercent).toBe(18);
    });

    it('lets the Super Admin edit today/future versions but keeps passed versions immutable', async () => {
      const today = todayInIndia();
      const day10 = addDays(today, 10);
      const created = await asSuperAdmin(() =>
        catalog.createEntry({
          code: code('03'),
          description: 'Editable future version',
          category: 'HSN',
          ratePercent: 5,
          effectiveFrom: '2020-01-01',
        }),
      );
      const history = await catalog.getHistory(created.id);
      await expect(
        asSuperAdmin(() =>
          catalog.updateVersion(created.id, history.versions[0].id, { ratePercent: 6 }),
        ),
      ).rejects.toThrow(/historical and immutable/);

      const future = await asSuperAdmin(() =>
        catalog.addVersion(created.id, { ratePercent: 12, effectiveFrom: day10 }),
      );
      const edited = await asSuperAdmin(() =>
        catalog.updateVersion(created.id, future.id, { ratePercent: 15 }),
      );
      expect(edited.ratePercent).toBe(15);
      expect(edited.effectiveFrom).toBe(day10);
      const listed = await asTenant(ctx, () => overrides.listTemplates(day10));
      expect(listed.find((e) => e.code === code('03'))).toMatchObject({
        effectiveRatePercent: 15,
        effectiveFrom: day10,
      });

      await expect(
        asSuperAdmin(() =>
          catalog.updateVersion(created.id, future.id, { effectiveFrom: '2020-02-01' }),
        ),
      ).rejects.toThrow(/in the past/);
      await expect(
        asSuperAdmin(() => catalog.addVersion(created.id, { ratePercent: 9, effectiveFrom: '2020-01-01' })),
      ).rejects.toThrow(/in the past/);
      await expect(
        asSuperAdmin(() => catalog.addVersion(created.id, { ratePercent: 9, effectiveFrom: day10 })),
      ).rejects.toThrow(/already has a rate version effective/);

      const updatedHistory = await catalog.getHistory(created.id);
      expect(updatedHistory.versions.map((v) => v.ratePercent)).toEqual([5, 15]);
      expect(updatedHistory.auditTrail[0].action).toBe('version.update');
      expect(updatedHistory.auditTrail[0].before).toMatchObject({ ratePercent: 12 });
      expect(updatedHistory.auditTrail[0].after).toMatchObject({ ratePercent: 15 });
    });

    it('edits metadata and active flag, rejects duplicate codes, and deactivates resolution when inactive', async () => {
      const created = await asSuperAdmin(() =>
        catalog.createEntry({
          code: code('04'),
          description: 'Metadata test',
          category: 'HSN',
          ratePercent: 12,
          effectiveFrom: '2020-01-01',
        }),
      );
      await expect(
        asSuperAdmin(() =>
          catalog.createEntry({
            code: code('04'),
            description: 'Duplicate',
            category: 'HSN',
            ratePercent: 5,
            effectiveFrom: '2020-01-01',
          }),
        ),
      ).rejects.toThrow(/already exists/);

      const updated = await asSuperAdmin(() =>
        catalog.updateEntry(created.id, { description: 'Renamed', isActive: false }),
      );
      expect(updated).toMatchObject({ description: 'Renamed', isActive: false });
      const inactiveTemplates = await asTenant(ctx, () => overrides.listTemplates('2026-01-01'));
      expect(inactiveTemplates.some((e) => e.code === code('04'))).toBe(false);
      expect(await asTenant(ctx, () => resolver.resolveForDate(code('04'), '2026-01-01'))).toBeNull();

      await asSuperAdmin(() => catalog.updateEntry(created.id, { isActive: true }));
      const activeTemplates = await asTenant(ctx, () => overrides.listTemplates('2026-01-01'));
      expect(activeTemplates.find((e) => e.code === code('04'))).toMatchObject({
        effectiveRatePercent: 12,
        isActive: true,
      });
      // Even an active template is advisory: it does not resolve until imported.
      expect(await asTenant(ctx, () => resolver.resolveForDate(code('04'), '2026-01-01'))).toBeNull();

      const history = await catalog.getHistory(created.id);
      expect(history.auditTrail.map((row) => row.action)).toEqual(
        expect.arrayContaining(['catalog.update', 'version.create', 'catalog.create']),
      );
      expect(history.auditTrail.filter((row) => row.action === 'catalog.update')).toHaveLength(2);
    });

    it('returns not-found for an unknown entry/version and no match for an unknown code', async () => {
      await expect(catalog.getHistory('00000000-0000-4000-8000-000000000001')).rejects.toThrow(
        /not found/,
      );
      const created = await asSuperAdmin(() =>
        catalog.createEntry({
          code: code('05'),
          description: 'Unknown version test',
          category: 'HSN',
          ratePercent: 5,
          effectiveFrom: '2020-01-01',
        }),
      );
      await expect(
        asSuperAdmin(() =>
          catalog.updateVersion(created.id, '00000000-0000-4000-8000-000000000002', {
            ratePercent: 6,
          }),
        ),
      ).rejects.toThrow(/not found/);
      expect(await asTenant(ctx, () => resolver.resolveForDate(code('NOPE'), '2026-01-01'))).toBeNull();
      expect(await asTenant(ctx, () => resolver.resolveForDate('   ', '2026-01-01'))).toBeNull();
    });
  });

  describe('tenant catalog and resolution', () => {
    it('resolves only from the tenant catalog — a global template is advisory and never leaks across tenants', async () => {
      await asSuperAdmin(() =>
        catalog.createEntry({
          code: code('10'),
          description: 'Shared global template',
          category: 'HSN',
          ratePercent: 12,
          effectiveFrom: '2020-01-01',
        }),
      );
      // The template alone does not resolve for any tenant (no implicit global fallback).
      expect(await asTenant(ctx, () => resolver.resolveForDate(code('10'), '2025-01-01'))).toBeNull();
      expect(await asTenant(tenantB, () => resolver.resolveForDate(code('10'), '2025-01-01'))).toBeNull();

      const tenantAOverride = await asTenant(ctx, () =>
        overrides.create({
          code: code('10'),
          description: 'Tenant A catalog rate',
          category: 'HSN',
          ratePercent: 5,
          effectiveFrom: '2025-01-01',
        }),
      );
      expect(tenantAOverride.code).toBe(code('10'));

      // Before the tenant entry's effective date there is no tenant match (the template still
      // does not apply).
      expect(await asTenant(ctx, () => resolver.resolveForDate(code('10'), '2024-12-31'))).toBeNull();
      // From the effective date inclusive the tenant override wins.
      expect(await asTenant(ctx, () => resolver.resolveForDate(code('10'), '2025-01-01'))).toEqual({
        code: code('10'),
        ratePercent: 5,
        source: 'tenant',
        effectiveFrom: '2025-01-01',
      });
      expect(await asTenant(ctx, () => resolver.resolveForDate(code('10'), '2030-01-01'))).toEqual({
        code: code('10'),
        ratePercent: 5,
        source: 'tenant',
        effectiveFrom: '2025-01-01',
      });
      // Tenant B has no catalog entry: it resolves nothing, never tenant A's entry.
      expect(await asTenant(tenantB, () => resolver.resolveForDate(code('10'), '2025-01-01'))).toBeNull();

      const tenantBOverride = await asTenant(tenantB, () =>
        overrides.create({
          code: code('10'),
          description: 'Tenant B catalog rate',
          category: 'HSN',
          ratePercent: 8,
          effectiveFrom: '2025-01-01',
        }),
      );
      expect(await asTenant(ctx, () => resolver.resolveForDate(code('10'), '2025-06-01'))).toMatchObject({
        ratePercent: 5,
        source: 'tenant',
      });
      expect(await asTenant(tenantB, () => resolver.resolveForDate(code('10'), '2025-06-01'))).toMatchObject({
        ratePercent: 8,
        source: 'tenant',
      });
      // Listing overrides is tenant-scoped schema data: A sees one entry, B sees its own only.
      const listA = await asTenant(ctx, () => overrides.list());
      const listB = await asTenant(tenantB, () => overrides.list());
      expect(listA.map((entry) => entry.id)).toEqual([tenantAOverride.id]);
      expect(listB.map((entry) => entry.id)).toEqual([tenantBOverride.id]);
      // History lookup cannot cross tenant schemas.
      await expect(asTenant(tenantB, () => overrides.getHistory(tenantAOverride.id))).rejects.toThrow(
        /not found/,
      );

      // A deactivated tenant entry stops resolving for tenant A; it does NOT fall through to the
      // global template library.
      await asTenant(ctx, () => overrides.update(tenantAOverride.id, { isActive: false }));
      expect(await asTenant(ctx, () => resolver.resolveForDate(code('10'), '2025-06-01'))).toBeNull();
      expect(await asTenant(tenantB, () => resolver.resolveForDate(code('10'), '2025-06-01'))).toMatchObject({
        ratePercent: 8,
        source: 'tenant',
      });
    });

    it('supports effective-dated override versions and same-day rate corrections while past versions stay immutable', async () => {
      const today = todayInIndia();
      const day10 = addDays(today, 10);
      const day20 = addDays(today, 20);
      const created = await asTenant(ctx, () =>
        overrides.create({
          code: code('11'),
          description: 'Override versioning',
          category: 'HSN',
          ratePercent: 5,
          effectiveFrom: '2020-01-01',
        }),
      );
      const future = await asTenant(ctx, () =>
        overrides.addVersion(created.id, { ratePercent: 7, effectiveFrom: day10 }),
      );
      expect(future.editable).toBe(true);
      expect(await asTenant(ctx, () => resolver.resolveForDate(code('11'), addDays(day10, -1)))).toMatchObject({
        ratePercent: 5,
        source: 'tenant',
      });
      expect(await asTenant(ctx, () => resolver.resolveForDate(code('11'), day10))).toMatchObject({
        ratePercent: 7,
        source: 'tenant',
        effectiveFrom: day10,
      });

      // Legacy PATCH with a rate change and no effectiveFrom adds/edits a version effective today.
      const patched = await asTenant(ctx, () => overrides.update(created.id, { ratePercent: 9 }));
      expect(patched.ratePercent).toBe(9);
      expect(patched.effectiveFrom).toBe(today);
      expect(await asTenant(ctx, () => resolver.resolveForDate(code('11'), today))).toMatchObject({
        ratePercent: 9,
        source: 'tenant',
        effectiveFrom: today,
      });
      // ...without disturbing the already scheduled future version.
      expect(await asTenant(ctx, () => resolver.resolveForDate(code('11'), day10))).toMatchObject({
        ratePercent: 7,
        source: 'tenant',
        effectiveFrom: day10,
      });

      // Editing the today/future version is allowed; moving it (or adding one) into the past is not.
      const editedToday = await asTenant(ctx, () =>
        overrides.updateVersion(created.id, future.id, { ratePercent: 8 }),
      );
      expect(editedToday.ratePercent).toBe(8);
      await expect(
        asTenant(ctx, () => overrides.updateVersion(created.id, future.id, { effectiveFrom: '2020-02-01' })),
      ).rejects.toThrow(/in the past/);

      const history = await asTenant(ctx, () => overrides.getHistory(created.id));
      const historical = history.versions.find((v) => v.effectiveFrom === '2020-01-01');
      expect(historical).toBeDefined();
      if (!historical) {
        throw new Error('Expected a historical override version effective 2020-01-01');
      }
      expect(historical.editable).toBe(false);
      await expect(
        asTenant(ctx, () => overrides.updateVersion(created.id, historical.id, { ratePercent: 99 })),
      ).rejects.toThrow(/historical and immutable/);
      await expect(
        asTenant(ctx, () => overrides.addVersion(created.id, { ratePercent: 4, effectiveFrom: day10 })),
      ).rejects.toThrow(/already has a rate version effective/);
      await expect(
        asTenant(ctx, () => overrides.addVersion(created.id, { ratePercent: 4, effectiveFrom: '2020-01-01' })),
      ).rejects.toThrow(/in the past/);

      const schedule = await asTenant(ctx, () =>
        overrides.addVersion(created.id, { ratePercent: 11, effectiveFrom: day20 }),
      );
      expect(schedule.editable).toBe(true);
      expect(await asTenant(ctx, () => resolver.resolveForDate(code('11'), day20))).toMatchObject({
        ratePercent: 11,
        source: 'tenant',
        effectiveFrom: day20,
      });
      await expect(
        asTenant(ctx, () => overrides.update(created.id, { effectiveFrom: day20 })),
      ).rejects.toThrow(/can only be supplied together with ratePercent/);
      await expect(
        asTenant(ctx, () => overrides.update(created.id, { ratePercent: 3, effectiveFrom: '2020-01-01' })),
      ).rejects.toThrow(/in the past/);
    });

    it('lists overrides in the legacy flat shape, rejects duplicate override codes, and falls back to the latest scheduled version before it takes effect', async () => {
      const today = todayInIndia();
      const futureDate = addDays(today, 30);
      const created = await asTenant(ctx, () =>
        overrides.create({
          code: ` ${code('12')} `,
          description: '  Legacy shape  ',
          category: 'SAC',
          ratePercent: 18,
          effectiveFrom: futureDate,
        }),
      );
      expect(created).toMatchObject({
        code: code('12'),
        description: 'Legacy shape',
        category: 'SAC',
        ratePercent: 18,
        effectiveFrom: futureDate,
        isActive: true,
      });
      const list = await asTenant(ctx, () => overrides.list());
      expect(list.find((e) => e.id === created.id)).toMatchObject({
        code: code('12'),
        ratePercent: 18,
        effectiveFrom: futureDate,
      });
      // Not effective yet: resolution finds no tenant override and no global entry.
      expect(await asTenant(ctx, () => resolver.resolveForDate(code('12'), today))).toBeNull();

      await expect(
        asTenant(ctx, () =>
          overrides.create({
            code: code('12'),
            description: 'Duplicate',
            category: 'HSN',
            ratePercent: 5,
          }),
        ),
      ).rejects.toThrow(/already exists/);
    });
  });

  describe('template library and explicit import', () => {
    it('lists only active templates with the rate effective for a date, and never resolves them implicitly', async () => {
      const today = todayInIndia();
      const day10 = addDays(today, 10);
      await asSuperAdmin(() =>
        catalog.createEntry({
          code: code('30'),
          description: 'Active template',
          category: 'HSN',
          ratePercent: 12,
          effectiveFrom: '2020-01-01',
        }),
      );
      await asSuperAdmin(() =>
        catalog.createEntry({
          code: code('31'),
          description: 'Future template',
          category: 'SAC',
          ratePercent: 18,
          effectiveFrom: day10,
        }),
      );
      const inactive = await asSuperAdmin(() =>
        catalog.createEntry({
          code: code('32'),
          description: 'Inactive template',
          category: 'HSN',
          ratePercent: 5,
          effectiveFrom: '2020-01-01',
        }),
      );
      await asSuperAdmin(() => catalog.updateEntry(inactive.id, { isActive: false }));

      const todayTemplates = await asTenant(ctx, () => overrides.listTemplates());
      expect(todayTemplates.find((e) => e.code === code('30'))).toMatchObject({
        description: 'Active template',
        category: 'HSN',
        isActive: true,
        effectiveRatePercent: 12,
        effectiveFrom: '2020-01-01',
      });
      expect(todayTemplates.find((e) => e.code === code('31'))).toMatchObject({
        effectiveRatePercent: null,
        effectiveFrom: null,
      });
      expect(todayTemplates.some((e) => e.code === code('32'))).toBe(false);

      const futureTemplates = await asTenant(ctx, () => overrides.listTemplates(day10));
      expect(futureTemplates.find((e) => e.code === code('31'))).toMatchObject({
        effectiveRatePercent: 18,
        effectiveFrom: day10,
      });

      // Advisory only: template entries do not resolve for any tenant until imported.
      expect(await asTenant(ctx, () => resolver.resolveForDate(code('30'), today))).toBeNull();
      expect(await asTenant(tenantB, () => resolver.resolveForDate(code('30'), today))).toBeNull();
    });

    it('imports selected templates with every version into only the importing tenant catalog and audits the copies', async () => {
      const today = todayInIndia();
      const day10 = addDays(today, 10);
      await asSuperAdmin(() =>
        catalog.createEntry({
          code: code('33'),
          description: 'Imported template',
          category: 'SAC',
          ratePercent: 5,
          effectiveFrom: '2020-01-01',
        }),
      );
      const template = (await asTenant(ctx, () => overrides.listTemplates())).find(
        (e) => e.code === code('33'),
      );
      if (!template) {
        throw new Error('Expected the template entry to be listed');
      }
      await asSuperAdmin(() =>
        catalog.addVersion(template.id, { ratePercent: 12, effectiveFrom: day10 }),
      );

      const result = await asTenant(ctx, () =>
        overrides.importTemplates([` ${code('33')} `, code('33')]),
      );
      expect(result.skipped).toEqual([]);
      expect(result.imported).toHaveLength(1);
      expect(result.imported[0]).toMatchObject({
        code: code('33'),
        description: 'Imported template',
        category: 'SAC',
        isActive: true,
        ratePercent: 5,
        effectiveFrom: '2020-01-01',
      });

      // Resolution now uses the tenant catalog: inclusive from the first version, and the
      // scheduled version applies from its own effective date.
      expect(await asTenant(ctx, () => resolver.resolveForDate(code('33'), today))).toEqual({
        code: code('33'),
        ratePercent: 5,
        source: 'tenant',
        effectiveFrom: '2020-01-01',
      });
      expect(await asTenant(ctx, () => resolver.resolveForDate(code('33'), day10))).toEqual({
        code: code('33'),
        ratePercent: 12,
        source: 'tenant',
        effectiveFrom: day10,
      });

      // Tenant isolation: B has nothing until it imports the same template itself.
      expect(await asTenant(tenantB, () => resolver.resolveForDate(code('33'), day10))).toBeNull();
      expect((await asTenant(tenantB, () => overrides.list())).some((e) => e.code === code('33'))).toBe(
        false,
      );
      await expect(
        asTenant(tenantB, () => overrides.getHistory(result.imported[0].id)),
      ).rejects.toThrow(/not found/);

      // The copy carries every version plus tenant audit rows (entry + each version).
      const history = await asTenant(ctx, () => overrides.getHistory(result.imported[0].id));
      expect(history.versions.map((v) => [v.effectiveFrom, v.ratePercent])).toEqual([
        ['2020-01-01', 5],
        [day10, 12],
      ]);
      expect(history.auditTrail.filter((row) => row.action === 'create')).toHaveLength(3);
      expect(
        history.auditTrail.every((row) => row.changedByAccountId === 'hospital-admin-gst'),
      ).toBe(true);

      // Re-importing never overwrites: the existing tenant entry is skipped.
      const again = await asTenant(ctx, () => overrides.importTemplates([code('33')]));
      expect(again.imported).toEqual([]);
      expect(again.skipped).toEqual([{ code: code('33'), reason: 'already-exists' }]);

      // Tenant B importing the same template creates its own independent copy.
      const importB = await asTenant(tenantB, () => overrides.importTemplates([code('33')]));
      expect(importB.imported).toHaveLength(1);
      expect(await asTenant(tenantB, () => resolver.resolveForDate(code('33'), day10))).toMatchObject({
        ratePercent: 12,
        source: 'tenant',
      });
    });

    it('skips unknown, inactive, and rate-less template codes with reasons and rejects an all-blank code list', async () => {
      const inactive = await asSuperAdmin(() =>
        catalog.createEntry({
          code: code('34'),
          description: 'Inactive template',
          category: 'HSN',
          ratePercent: 5,
          effectiveFrom: '2020-01-01',
        }),
      );
      await asSuperAdmin(() => catalog.updateEntry(inactive.id, { isActive: false }));
      await ctx.dataSource.query(
        `INSERT INTO public.hsn_sac_catalog (code, description, category, "isActive")
         VALUES ($1, 'Rate-less template', 'HSN', true)`,
        [code('35')],
      );

      const result = await asTenant(ctx, () =>
        overrides.importTemplates([code('34'), code('35'), code('NOPE')]),
      );
      expect(result.imported).toEqual([]);
      expect(result.skipped).toEqual([
        { code: code('34'), reason: 'inactive' },
        { code: code('35'), reason: 'no-rate' },
        { code: code('NOPE'), reason: 'not-found' },
      ]);
      const listedCodes = (await asTenant(ctx, () => overrides.list())).map(
        (entry) => entry.code,
      );
      expect(listedCodes).not.toEqual(
        expect.arrayContaining([code('34'), code('35'), code('NOPE')]),
      );
      await expect(asTenant(ctx, () => overrides.importTemplates(['   ']))).rejects.toThrow(
        /at least one/,
      );
    });
  });

  describe('override audit trail', () => {
    it('writes tenant audit_records for override/version changes and returns them in history', async () => {
      const today = todayInIndia();
      const created = await asTenant(
        ctx,
        () =>
          overrides.create({
            code: code('20'),
            description: 'Audited override',
            category: 'HSN',
            ratePercent: 5,
            effectiveFrom: '2020-01-01',
          }),
        'admin-audit-1',
        'corr-audit-1',
      );
      await asTenant(
        ctx,
        () => overrides.update(created.id, { description: 'Audited override v2', ratePercent: 6 }),
        'admin-audit-2',
        'corr-audit-2',
      );
      const history = await asTenant(ctx, () => overrides.getHistory(created.id));
      expect(history.versions.map((v) => [v.effectiveFrom, v.ratePercent])).toEqual([
        ['2020-01-01', 5],
        [today, 6],
      ]);
      expect(history.auditTrail.map((row) => row.action)).toEqual(
        expect.arrayContaining(['create', 'update']),
      );
      expect(history.auditTrail.every((row) => row.changedByAccountId?.startsWith('admin-audit-'))).toBe(
        true,
      );
      expect(history.auditTrail.some((row) => row.correlationId === 'corr-audit-1')).toBe(true);
      expect(history.auditTrail.some((row) => row.correlationId === 'corr-audit-2')).toBe(true);
      expect(history.auditTrail.some((row) => row.tableName === 'hsn_sac_rate_overrides')).toBe(true);
      expect(
        history.auditTrail.some((row) => row.tableName === 'hsn_sac_rate_override_versions'),
      ).toBe(true);

      const recordIds = [created.id, ...history.versions.map((version) => version.id)];
      const rows = await ctx.inTenant(() =>
        ctx.tenantConnection.runInTenantSchema((manager) =>
          manager.query(
            `SELECT "tableName", action, "changedByAccountId", diff
             FROM audit_records
             WHERE "tableName" IN ('hsn_sac_rate_overrides', 'hsn_sac_rate_override_versions')
               AND "recordId" = ANY($1::text[])
             ORDER BY "occurredAt" DESC`,
            [recordIds],
          ),
        ),
      );
      expect(rows).toHaveLength(4); // entry create, version create, entry update, version create
      expect(rows.map((row: { changedByAccountId: string }) => row.changedByAccountId)).toEqual(
        expect.arrayContaining(['admin-audit-1', 'admin-audit-2']),
      );
      const entryUpdate = rows.find(
        (row: { tableName: string; action: string }) =>
          row.tableName === 'hsn_sac_rate_overrides' && row.action === 'update',
      );
      expect(entryUpdate.diff).toEqual(
        expect.arrayContaining([
          { field: 'description', before: 'Audited override', after: 'Audited override v2' },
        ]),
      );
    });
  });
});
