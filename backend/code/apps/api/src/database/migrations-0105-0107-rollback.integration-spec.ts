import { DataSource } from 'typeorm';
import { createDataSource } from './data-source.js';
import { createTenantMigrationDataSource } from './tenant-migration-data-source.js';
import { TenantProvisioningService } from './tenant-provisioning.service.js';

/**
 * Phase 7.2 rollback exercise for the three additive tenant migrations:
 *   - 0105 doctor_schedules + doctor_leaves
 *   - 0106 hsn_sac_tax_rates
 *   - 0107 patient_consents
 *
 * A scratch tenant schema is provisioned at head, sample rows are written to all three new tables,
 * then each migration's down() is run through TypeORM's real rollback path
 * (`undoLastMigration()` → 0107, 0106, 0105) and the migration list is re-applied. This proves the
 * down() methods drop their tables cleanly, that their `migrations` rows are removed, and that
 * re-applying succeeds — while pinning the data-loss limit: rows in those tables are gone after
 * rollback + re-apply, whereas pre-existing tables (patients) survive untouched.
 *
 * The 0105–0107 backfill path (0104 → head) lives in
 * `migrate-tenants-backfill.integration-spec.ts`, deliberately in the same spec file as the other
 * `runTenantMigrations()` gate so the registry-wide runner isn't invoked from a third parallel file.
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

async function withTenantSchema<T>(
  schemaName: string,
  work: (migrationDataSource: DataSource) => Promise<T>,
): Promise<T> {
  const migrationDataSource = createTenantMigrationDataSource(schemaName);
  await migrationDataSource.initialize();
  try {
    return await work(migrationDataSource);
  } finally {
    await migrationDataSource.destroy();
  }
}

async function newTableNames(
  migrationDataSource: DataSource,
  schemaName: string,
): Promise<string[]> {
  const rows: { table_name: string }[] = await migrationDataSource.query(
    `SELECT table_name FROM information_schema.tables
     WHERE table_schema = $1 AND table_name = ANY($2)
     ORDER BY table_name`,
    [schemaName, NEW_TABLES],
  );
  return rows.map((row) => row.table_name);
}

async function newMigrationNames(
  migrationDataSource: DataSource,
): Promise<string[]> {
  // Unqualified `migrations` resolves to the tenant schema first: search_path is
  // `<tenant_schema>,public`, and the tenant schema's tracking table is the one that matters.
  const rows: { name: string }[] = await migrationDataSource.query(
    `SELECT name FROM migrations WHERE name = ANY($1) ORDER BY id`,
    [NEW_MIGRATION_NAMES],
  );
  return rows.map((row) => row.name);
}

async function newTableRowCounts(migrationDataSource: DataSource): Promise<{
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
  }[] = await migrationDataSource.query(
    `SELECT
         (SELECT count(*) FROM doctor_schedules)::text AS schedules,
         (SELECT count(*) FROM doctor_leaves)::text AS leaves,
         (SELECT count(*) FROM hsn_sac_tax_rates)::text AS rates,
         (SELECT count(*) FROM patient_consents)::text AS consents`,
  );
  return counts;
}

describe('migrations 0105–0107 rollback and re-apply in a scratch schema (integration)', () => {
  let dataSource: DataSource;
  let tenantProvisioning: TenantProvisioningService;
  const rollbackId = 'test_rollback_0105_0107';
  const rollbackSchema = `tenant_${rollbackId}`;

  async function cleanup(): Promise<void> {
    await dataSource.query(`DROP SCHEMA IF EXISTS "${rollbackSchema}" CASCADE`);
    await dataSource.query(`DROP ROLE IF EXISTS "${rollbackSchema}"`);
    await dataSource.query(`DELETE FROM tenants WHERE "hospitalId" = $1`, [
      rollbackId,
    ]);
  }

  beforeAll(async () => {
    dataSource = createDataSource();
    await dataSource.initialize();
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

  it('runs each down() in a scratch schema, removes migration rows, and re-applies cleanly', async () => {
    await tenantProvisioning.provisionTenantSchema(rollbackId);

    await withTenantSchema(rollbackSchema, async (ds) => {
      const [{ id: patientId }]: { id: string }[] = await ds.query(
        `INSERT INTO patients ("patientNo", "firstName", "lastName", gender, "phoneNumber")
         VALUES ('ROLLBACK-0001', 'Rollback', 'Patient', 'Male', '9000000102')
         RETURNING id`,
      );
      await ds.query(
        `INSERT INTO doctor_schedules ("doctorId", "dayOfWeek", "startTime", "endTime")
         VALUES ('00000000-0000-4000-8000-0000000000e1', 1, '09:00', '17:00')`,
      );
      await ds.query(
        `INSERT INTO doctor_leaves ("doctorId", "leaveDate", reason)
         VALUES ('00000000-0000-4000-8000-0000000000e1', '2027-01-15', 'Rollback exercise')`,
      );
      await ds.query(
        `INSERT INTO hsn_sac_tax_rates (code, description, "ratePercent", category, "createdBy")
         VALUES ('RB-3004', 'Rollback exercise', 12, 'HSN', 'rollback-test')`,
      );
      await ds.query(
        `INSERT INTO patient_consents ("patientId", "consentType", granted, "grantedAt")
         VALUES ($1, 'Treatment', true, now())`,
        [patientId],
      );
    });

    const migrationDataSource = createTenantMigrationDataSource(rollbackSchema);
    await migrationDataSource.initialize();
    try {
      expect(await newTableNames(migrationDataSource, rollbackSchema)).toEqual(
        NEW_TABLES,
      );
      expect(await newMigrationNames(migrationDataSource)).toEqual([
        ...NEW_MIGRATION_NAMES,
      ]);

      // 0107 down(): patient_consents drops and its migration row is removed.
      await migrationDataSource.undoLastMigration();
      expect(await newTableNames(migrationDataSource, rollbackSchema)).toEqual([
        'doctor_leaves',
        'doctor_schedules',
        'hsn_sac_tax_rates',
      ]);
      expect(await newMigrationNames(migrationDataSource)).toEqual([
        NEW_MIGRATION_NAMES[0],
        NEW_MIGRATION_NAMES[1],
      ]);

      // 0106 down(): hsn_sac_tax_rates drops.
      await migrationDataSource.undoLastMigration();
      expect(await newTableNames(migrationDataSource, rollbackSchema)).toEqual([
        'doctor_leaves',
        'doctor_schedules',
      ]);
      expect(await newMigrationNames(migrationDataSource)).toEqual([
        NEW_MIGRATION_NAMES[0],
      ]);

      // 0105 down(): both doctor tables drop.
      await migrationDataSource.undoLastMigration();
      expect(await newTableNames(migrationDataSource, rollbackSchema)).toEqual(
        [],
      );
      expect(await newMigrationNames(migrationDataSource)).toEqual([]);

      // The rollback only touches the three new migrations: unrelated existing data survives.
      const patientsBeforeReapply: { patientNo: string }[] =
        await migrationDataSource.query(`SELECT "patientNo" FROM patients`);
      expect(patientsBeforeReapply).toEqual([{ patientNo: 'ROLLBACK-0001' }]);

      // Re-apply: each up() runs cleanly again and recreates its table + migration row.
      await migrationDataSource.runMigrations({ transaction: 'each' });
      expect(await newTableNames(migrationDataSource, rollbackSchema)).toEqual(
        NEW_TABLES,
      );
      expect(await newMigrationNames(migrationDataSource)).toEqual([
        ...NEW_MIGRATION_NAMES,
      ]);

      // Data-loss limit: anything written to the three tables before rollback is gone after the
      // drop + re-create; only data in pre-existing tables (patients here) survives.
      expect(await newTableRowCounts(migrationDataSource)).toEqual({
        schedules: '0',
        leaves: '0',
        rates: '0',
        consents: '0',
      });
      const patientsAfterReapply: { patientNo: string }[] =
        await migrationDataSource.query(`SELECT "patientNo" FROM patients`);
      expect(patientsAfterReapply).toEqual([{ patientNo: 'ROLLBACK-0001' }]);

      // The re-applied schema is usable again under the same constraints.
      await migrationDataSource.query(
        `INSERT INTO doctor_schedules ("doctorId", "dayOfWeek", "startTime", "endTime")
         VALUES ('00000000-0000-4000-8000-0000000000e1', 1, '09:00', '17:00')`,
      );
      const [{ count }]: { count: string }[] = await migrationDataSource.query(
        `SELECT count(*)::text AS count FROM doctor_schedules`,
      );
      expect(count).toBe('1');
    } finally {
      await migrationDataSource.destroy();
    }
  }, 120000);
});
