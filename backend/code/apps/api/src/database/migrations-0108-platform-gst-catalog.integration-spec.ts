import { DataSource } from 'typeorm';
import { createTenantMigrationDataSource } from './tenant-migration-data-source.js';
import { CreatePlatformHsnSacCatalog4000000000002 } from './migrations/0108-create-platform-hsn-sac-catalog.js';

/**
 * Rollback / re-apply drill for platform migration 0108 (global HSN/SAC catalog, versions and
 * audit log). Platform tables live in `public`; to exercise up()/down() without touching the live
 * public tables, the migration is run through a scratch schema on the search_path so every
 * unqualified DDL/GRANT statement resolves to the scratch schema. Down() must remove exactly the
 * three tables, and re-running up() must recreate them under the same constraints/grants.
 */
const SCRATCH_SCHEMA = 'test_gst_platform_migration_0108';

describe('platform migration 0108 GST catalog up/down/re-apply in a scratch schema (integration)', () => {
  let adminDataSource: DataSource;
  let scratchDataSource: DataSource;

  async function runMigration(direction: 'up' | 'down'): Promise<void> {
    const migration = new CreatePlatformHsnSacCatalog4000000000002();
    const runner = scratchDataSource.createQueryRunner();
    await runner.connect();
    await runner.startTransaction();
    try {
      if (direction === 'up') {
        await migration.up(runner);
      } else {
        await migration.down(runner);
      }
      await runner.commitTransaction();
    } catch (error) {
      await runner.rollbackTransaction();
      throw error;
    } finally {
      await runner.release();
    }
  }

  async function scratchTables(): Promise<string[]> {
    const rows: { table_name: string }[] = await scratchDataSource.query(
      `SELECT table_name FROM information_schema.tables
       WHERE table_schema = $1 AND table_type = 'BASE TABLE'
       ORDER BY table_name`,
      [SCRATCH_SCHEMA],
    );
    return rows.map((row) => row.table_name);
  }

  beforeAll(async () => {
    adminDataSource = createTenantMigrationDataSource(SCRATCH_SCHEMA);
    await adminDataSource.initialize();
    await adminDataSource.query(`DROP SCHEMA IF EXISTS "${SCRATCH_SCHEMA}" CASCADE`);
    await adminDataSource.query(`CREATE SCHEMA "${SCRATCH_SCHEMA}"`);
    await adminDataSource.destroy();

    scratchDataSource = createTenantMigrationDataSource(SCRATCH_SCHEMA);
    await scratchDataSource.initialize();
  }, 120000);

  afterAll(async () => {
    if (scratchDataSource?.isInitialized) {
      await scratchDataSource.destroy();
    }
    const cleanupDataSource = createTenantMigrationDataSource(SCRATCH_SCHEMA);
    await cleanupDataSource.initialize();
    try {
      await cleanupDataSource.query(`DROP SCHEMA IF EXISTS "${SCRATCH_SCHEMA}" CASCADE`);
    } finally {
      await cleanupDataSource.destroy();
    }
  }, 120000);

  it('creates the three public GST tables, grants tenant read access to catalog/versions, drops them on down, and re-applies cleanly', async () => {
    expect(await scratchTables()).toEqual([]);

    await runMigration('up');
    expect(await scratchTables()).toEqual([
      'hsn_sac_catalog',
      'hsn_sac_rate_audit_log',
      'hsn_sac_rate_versions',
    ]);

    // Tenant roles (PUBLIC) may SELECT the catalog + versions for effective-rate resolution, but
    // no write privilege and no read on the audit log.
    const grants: { table_name: string; privilege_type: string; grantee: string }[] =
      await scratchDataSource.query(
        `SELECT table_name, privilege_type, grantee
         FROM information_schema.table_privileges
         WHERE table_schema = $1 AND grantee = 'PUBLIC'
         ORDER BY table_name, privilege_type`,
        [SCRATCH_SCHEMA],
      );
    expect(grants).toEqual([
      { table_name: 'hsn_sac_catalog', privilege_type: 'SELECT', grantee: 'PUBLIC' },
      { table_name: 'hsn_sac_rate_versions', privilege_type: 'SELECT', grantee: 'PUBLIC' },
    ]);

    // Constraints/indexes and defaults are in place.
    const constraints: string[] = (
      await scratchDataSource.query(
        `SELECT c.conname
         FROM pg_constraint c
         JOIN pg_class r ON r.oid = c.conrelid
         JOIN pg_namespace n ON n.oid = r.relnamespace
         WHERE n.nspname = $1
         ORDER BY c.conname`,
        [SCRATCH_SCHEMA],
      )
    ).map((row: { conname: string }) => row.conname);
    expect(constraints).toEqual(
      expect.arrayContaining([
        'PK_hsn_sac_catalog_id',
        'UQ_hsn_sac_catalog_code',
        'CHK_hsn_sac_catalog_category',
        'PK_hsn_sac_rate_versions_id',
        'FK_hsn_sac_rate_versions_catalog',
        'UQ_hsn_sac_rate_versions_catalog_effective',
        'CHK_hsn_sac_rate_versions_rate_percent',
        'PK_hsn_sac_rate_audit_log_id',
      ]),
    );
    const [{ id: catalogId }]: { id: string }[] = await scratchDataSource.query(
      `INSERT INTO hsn_sac_catalog (code, description, category) VALUES ('SCR-3004', 'Scratch', 'HSN') RETURNING id`,
    );
    await scratchDataSource.query(
      `INSERT INTO hsn_sac_rate_versions ("catalogId", "ratePercent", "effectiveFrom")
       VALUES ($1, 12, '2027-01-01')`,
      [catalogId],
    );
    const [{ count }]: { count: string }[] = await scratchDataSource.query(
      `SELECT count(*)::text AS count FROM hsn_sac_rate_versions`,
    );
    expect(count).toBe('1');

    await runMigration('down');
    expect(await scratchTables()).toEqual([]);

    await runMigration('up');
    expect(await scratchTables()).toEqual([
      'hsn_sac_catalog',
      'hsn_sac_rate_audit_log',
      'hsn_sac_rate_versions',
    ]);
    const [{ count: recreatedCount }]: { count: string }[] = await scratchDataSource.query(
      `SELECT count(*)::text AS count FROM hsn_sac_catalog`,
    );
    expect(recreatedCount).toBe('0');
  }, 120000);
});
