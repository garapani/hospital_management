import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { TenantContextService } from '@hospital/tenant-context';
import { createDataSource } from './data-source.js';
import { runTenantMigrations } from './migrate-tenants.js';
import { TenantProvisioningService } from './tenant-provisioning.service.js';
import { TenantConnectionService } from './tenant-connection.service.js';
import { seedPackagesCatalog } from '../packages/seed-packages-catalog.js';
import { Tenant } from '../tenants/entities/tenant.entity.js';
import { Account } from '../accounts/entities/account.entity.js';
import { createTenantMigrationDataSource } from './tenant-migration-data-source.js';
import { TENANT_MIGRATIONS } from './migrations/index.js';

/**
 * Verification gate for the 2026-08-23 incident: migration 0057 (AddAccountPatientLink) shipped
 * and was registered in TENANT_MIGRATIONS, but `api:migrate-tenants` was never re-run against
 * already-provisioned tenant schemas, so `accounts.patientId` was missing everywhere and every
 * login failed with "column Account.patientId does not exist" (folded into a generic 401 by
 * AuthService.login's anti-enumeration catch). The existing integration suite never caught this
 * because every test provisions a *fresh* schema against the *current* TENANT_MIGRATIONS list —
 * there was no test simulating a tenant that predates a migration.
 *
 * This spec closes that hole: it provisions a schema behind head, then runs the exact
 * `runTenantMigrations()` production code path and proves it backfills the schema to head —
 * including that the app's real Account entity (via TypeORM, not just a raw column check) can be
 * queried afterward. If a future tenant migration silently fails to apply, gets misordered, or
 * the runner regresses, this test goes red.
 *
 * Post-squash adaptation (2026-08-27, Development-Standards.md §108): the migration history
 * (0001-0092) was squashed into a single immutable tenant baseline, so there is no historical
 * migration point left to freeze a schema at — the canonical "behind head" state is now a schema
 * provisioned with an EMPTY migration list (bare schema, no tenant tables). The runner must still
 * discover the whole baseline as pending and apply it, and the Account entity must load after.
 */
describe('runTenantMigrations backfill gate (integration)', () => {
  let dataSource: DataSource;
  let tenantProvisioning: TenantProvisioningService;
  let tenantContext: TenantContextService;
  let tenantConnection: TenantConnectionService;
  const hospitalId = 'test_migrate_tenants_backfill_gate';
  const schemaName = `tenant_${hospitalId}`;

  async function cleanup(): Promise<void> {
    await dataSource.query(`DROP SCHEMA IF EXISTS "${schemaName}" CASCADE`);
    await dataSource.query(`DROP ROLE IF EXISTS "${schemaName}"`);
    await dataSource.query(`DELETE FROM tenants WHERE "hospitalId" = $1`, [
      hospitalId,
    ]);
  }

  async function provisionBareSchema(): Promise<void> {
    // A schema with NO tenant migrations applied — the post-squash "stuck behind head" state.
    await tenantProvisioning.provisionTenantSchema(hospitalId, []);
    await dataSource.getRepository(Tenant).save({
      hospitalId,
      hospitalName: 'Migrate Tenants Backfill Gate Test',
      status: 'active',
    });
  }

  function loadAccounts(): Promise<Account[]> {
    return tenantContext.run(
      { tenantId: hospitalId, correlationId: 'migrate-tenants-backfill-gate' },
      () =>
        tenantConnection.runInTenantSchema((manager) =>
          manager.getRepository(Account).find(),
        ),
    );
  }

  beforeAll(async () => {
    dataSource = createDataSource();
    await dataSource.initialize();
    // The Tenant row saved by provisionBareSchema() carries the default packageCode 'basic',
    // whose FK requires the packages catalog rows (seeded by script since the 2026-08-27 squash,
    // Development-Standards.md §108) — not provided by the harness here (this spec provisions
    // directly), so seed them explicitly.
    await seedPackagesCatalog(dataSource);
    tenantProvisioning = new TenantProvisioningService(dataSource);
    tenantContext = new TenantContextService();
    tenantConnection = new TenantConnectionService(dataSource, tenantContext);
    await cleanup();
  }, 120000);

  afterEach(async () => {
    await cleanup();
  }, 120000);

  afterAll(async () => {
    await dataSource.destroy();
  }, 120000);

  it('reproduces the incident: a bare schema (behind head) cannot load the Account entity', async () => {
    await provisionBareSchema();

    const columns: { column_name: string }[] = await dataSource.query(
      `SELECT column_name FROM information_schema.columns WHERE table_schema = $1 AND table_name = 'accounts' AND column_name = 'patientId'`,
      [schemaName],
    );
    expect(columns).toHaveLength(0);

    // Reading through the real Account entity fails outright against a schema with no tenant
    // migrations, exactly as AuthService.login did in prod.
    await expect(loadAccounts()).rejects.toThrow(/does not exist/i);
  }, 120000);

  it('closes the gap: runTenantMigrations() backfills the tenant and the Account entity loads', async () => {
    await provisionBareSchema();

    const result = await runTenantMigrations();
    expect(result.tenantsSkipped).not.toContain(hospitalId);

    const columns: { column_name: string }[] = await dataSource.query(
      `SELECT column_name FROM information_schema.columns WHERE table_schema = $1 AND table_name = 'accounts' AND column_name = 'patientId'`,
      [schemaName],
    );
    expect(columns).toHaveLength(1);

    await expect(loadAccounts()).resolves.toEqual([]);
  }, 120000);
});

/**
 * Phase 7.2 additive tables: 0105 (doctor schedules + leaves), 0106 (HSN/SAC tax rates) and 0107
 * (patient consents) are CREATE TABLE only, so there is no row backfill — existing tenant data is
 * preserved and the new tables start empty. This test provisions a schema at 0104, runs the real
 * registry-wide `runTenantMigrations()` runner, and proves it brings the schema to head.
 *
 * Kept in this file (rather than a separate spec) so it doesn't add another parallel Jest worker
 * invoking the registry-wide runner — two workers doing so can race on creating a freshly
 * provisioned schema's `migrations` table. Only the first pass below goes through the runner; the
 * idempotency re-check uses the tenant's own runMigrations().
 */
const NEW_MIGRATION_NAMES = [
  'CreateDoctorSchedulesAndLeaves3000000000010',
  'CreateHsnSacTaxRates3000000000011',
  'CreatePatientConsents3000000000012',
] as const;

// Alphabetical, matching the ORDER BY in newTableNames().
const NEW_TABLES = [
  'doctor_leaves',
  'doctor_schedules',
  'hsn_sac_tax_rates',
  'patient_consents',
];

describe('runTenantMigrations backfills migrations 0105–0107 (additive tenant tables)', () => {
  let dataSource: DataSource;
  let tenantProvisioning: TenantProvisioningService;
  const hospitalId = 'test_migrate_tenants_0105_0107';
  const schemaName = `tenant_${hospitalId}`;

  async function cleanup(): Promise<void> {
    await dataSource.query(`DROP SCHEMA IF EXISTS "${schemaName}" CASCADE`);
    await dataSource.query(`DROP ROLE IF EXISTS "${schemaName}"`);
    await dataSource.query(`DELETE FROM tenants WHERE "hospitalId" = $1`, [
      hospitalId,
    ]);
  }

  async function withTenantSchema<T>(
    work: (ds: DataSource) => Promise<T>,
  ): Promise<T> {
    const ds = createTenantMigrationDataSource(schemaName);
    await ds.initialize();
    try {
      return await work(ds);
    } finally {
      await ds.destroy();
    }
  }

  async function newTableNames(ds: DataSource): Promise<string[]> {
    const rows: { table_name: string }[] = await ds.query(
      `SELECT table_name FROM information_schema.tables
       WHERE table_schema = $1 AND table_name = ANY($2)
       ORDER BY table_name`,
      [schemaName, NEW_TABLES],
    );
    return rows.map((row) => row.table_name);
  }

  async function newMigrationNames(ds: DataSource): Promise<string[]> {
    // Unqualified `migrations` resolves to the tenant schema first (search_path
    // `<tenant_schema>,public`), which is the tracking table that matters here.
    const rows: { name: string }[] = await ds.query(
      `SELECT name FROM migrations WHERE name = ANY($1) ORDER BY id`,
      [NEW_MIGRATION_NAMES],
    );
    return rows.map((row) => row.name);
  }

  async function newTableRowCounts(ds: DataSource): Promise<{
    schedules: string;
    leaves: string;
    rates: string;
    consents: string;
  }> {
    const [counts]: {
      schedules: string;
      leaves: string;
      rates: string;
      consents: string;
    }[] = await ds.query(
      `SELECT
           (SELECT count(*) FROM doctor_schedules)::text AS schedules,
           (SELECT count(*) FROM doctor_leaves)::text AS leaves,
           (SELECT count(*) FROM hsn_sac_tax_rates)::text AS rates,
           (SELECT count(*) FROM patient_consents)::text AS consents`,
    );
    return counts;
  }

  beforeAll(async () => {
    dataSource = createDataSource();
    await dataSource.initialize();
    await seedPackagesCatalog(dataSource);
    tenantProvisioning = new TenantProvisioningService(dataSource);
    await cleanup();
  }, 120000);

  afterEach(async () => {
    await cleanup();
  }, 120000);

  afterAll(async () => {
    await cleanup();
    await dataSource.destroy();
  }, 120000);

  it('applies 0105–0107 to a schema at 0104, preserves existing rows, backfills no rows, and is idempotent', async () => {
    const prefix = TENANT_MIGRATIONS.slice(
      0,
      TENANT_MIGRATIONS.findIndex(
        (migration) =>
          migration.name === 'CreateDoctorSchedulesAndLeaves3000000000010',
      ),
    );
    expect(prefix).toHaveLength(TENANT_MIGRATIONS.length - 3);

    await tenantProvisioning.provisionTenantSchema(hospitalId, prefix);
    await dataSource.getRepository(Tenant).save({
      hospitalId,
      hospitalName: 'Migrate Tenants 0105-0107 Test',
      status: 'active',
    });

    // Existing tenant data written before 0105–0107 reach the schema.
    await withTenantSchema(async (ds) => {
      await ds.query(
        `INSERT INTO patients ("patientNo", "firstName", "lastName", gender, "phoneNumber")
         VALUES ('EXIST-0001', 'Existing', 'Patient', 'Female', '9000000101')`,
      );
      expect(await newTableNames(ds)).toEqual([]);
      expect(await newMigrationNames(ds)).toEqual([]);
    });

    const result = await runTenantMigrations();
    expect(result.tenantsSkipped).not.toContain(hospitalId);

    await withTenantSchema(async (ds) => {
      expect(await newTableNames(ds)).toEqual(NEW_TABLES);
      expect(await newMigrationNames(ds)).toEqual([...NEW_MIGRATION_NAMES]);

      // 0105–0107 only CREATE TABLE: no row backfill, so the new tables stay empty and the
      // pre-existing patient row is unchanged.
      const patients: { patientNo: string; firstName: string }[] =
        await ds.query(
          `SELECT "patientNo", "firstName" FROM patients WHERE "patientNo" = 'EXIST-0001'`,
        );
      expect(patients).toEqual([
        { patientNo: 'EXIST-0001', firstName: 'Existing' },
      ]);
      expect(await newTableRowCounts(ds)).toEqual({
        schedules: '0',
        leaves: '0',
        rates: '0',
        consents: '0',
      });
    });

    // A second pass over the same schema is a no-op: the tenant's own runMigrations() (what the
    // runner executes per schema) finds nothing pending, adds no migration rows, and leaves data
    // intact. Only this first pass goes through the registry-wide runner, to keep the runner's
    // concurrent-use window in this spec file as small as possible.
    await withTenantSchema(async (ds) => {
      await ds.runMigrations({ transaction: 'each' });
      expect(await newMigrationNames(ds)).toEqual([...NEW_MIGRATION_NAMES]);
      expect(await newTableNames(ds)).toEqual(NEW_TABLES);
      const [{ count }]: { count: string }[] = await ds.query(
        `SELECT count(*)::text AS count FROM patients`,
      );
      expect(count).toBe('1');
    });
  }, 120000);
});
