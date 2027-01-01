import { DataSource } from 'typeorm';
import { createDataSource } from './data-source.js';
import { createTenantMigrationDataSource } from './tenant-migration-data-source.js';
import { TenantProvisioningService } from './tenant-provisioning.service.js';

/**
 * Rollback exercise for the additive tenant migrations after 0104:
 *   - 0105 doctor_schedules + doctor_leaves
 *   - 0106 hsn_sac_tax_rates
 *   - 0107 patient_consents
 *   - 0109 hsn_sac_rate_overrides + hsn_sac_rate_override_versions (renames legacy
 *     hsn_sac_tax_rates to hsn_sac_tax_rates_legacy and backfills overrides from it)
 *   - 0110 DataSharing purpose + patient_consents notice attribution columns
 *   - 0112 hsnSacCode on lab_tests, radiology_imaging_items and inventory_items
 *   - 0113 data_subject_requests + grievances (DPDP request and grievance intake)
 *   - 0114 retention_policies + breach_contacts (DPDP retention config and breach contacts)
 *
 * A scratch tenant schema is provisioned at head, sample rows are written, then each migration's
 * down() is run through TypeORM's real rollback path (`undoLastMigration()` → 0113, 0112, 0110,
 * 0109, 0107, 0106, 0105 after 0114) and the migration list is re-applied. This proves each down()
 * drops/renames cleanly
 * and that re-applying succeeds — while pinning the data-loss limit:
 *   - 0114 down() drops retention_policies and breach_contacts (losing their rows); patients
 *     survives;
 *   - 0113 down() drops both privacy intake tables (losing their rows); patients survives;
 *   - 0110 down() drops the two notice columns and deletes DataSharing consent rows (so the
 *     previous three-purpose check constraint can be restored); other consent rows survive;
 *   - 0109 down() drops override entries/versions created after the migration but renames the
 *     legacy table back with its pre-migration rows intact;
 *   - a full rollback through 0106 also drops the legacy table, so any rows in 0105–0109 tables
 *     are gone after rollback + re-apply, whereas pre-existing tables (patients) survive.
 *
 * The 0105–0107 backfill path (0104 → head) plus the 0109 legacy→override backfill live in
 * `migrate-tenants-backfill.integration-spec.ts`, deliberately in the same spec file as the other
 * `runTenantMigrations()` gate so the registry-wide runner isn't invoked from another parallel
 * file.
 */
const NEW_MIGRATION_NAMES = [
  'CreateDoctorSchedulesAndLeaves3000000000010',
  'CreateHsnSacTaxRates3000000000011',
  'CreatePatientConsents3000000000012',
  'CreateHsnSacOverrides3000000000013',
  'AddDataSharingPurposeAndNoticeCapture3000000000014',
  'AddHsnSacCodeToCatalogItems3000000000015',
  'CreatePrivacyRequestTables3000000000016',
  'CreateRetentionPolicyAndBreachContactTables3000000000017',
] as const;

// Alphabetical, matching the ORDER BY in newTableNames().
const NEW_TABLES = [
  'breach_contacts',
  'data_subject_requests',
  'doctor_leaves',
  'doctor_schedules',
  'grievances',
  'hsn_sac_rate_override_versions',
  'hsn_sac_rate_overrides',
  'hsn_sac_tax_rates_legacy',
  'patient_consents',
  'retention_policies',
];

// After 0114 has been rolled back (the retention-config tables drop), the remaining 0105–0113
// tables are the ones 0113 rollback assertions should still see.
const TABLES_AFTER_0114_DOWN = NEW_TABLES.filter(
  (name) => name !== 'breach_contacts' && name !== 'retention_policies',
);

// After 0113 has also been rolled back (the privacy tables drop), the remaining 0105–0112 tables
// are the ones 0110/0109/0107/0106/0105 rollback assertions should still see.
const TABLES_AFTER_0113_DOWN = NEW_TABLES.filter(
  (name) =>
    name !== 'breach_contacts' &&
    name !== 'data_subject_requests' &&
    name !== 'grievances' &&
    name !== 'retention_policies',
);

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
  legacyRates: string;
  overrides: string;
  overrideVersions: string;
  consents: string;
  dataSubjectRequests: string;
  grievances: string;
  breachContacts: string;
  retentionPolicies: string;
}> {
  const [counts]: {
    schedules: string;
    leaves: string;
    legacyRates: string;
    overrides: string;
    overrideVersions: string;
    consents: string;
    dataSubjectRequests: string;
    grievances: string;
    breachContacts: string;
    retentionPolicies: string;
  }[] = await migrationDataSource.query(
    `SELECT
         (SELECT count(*) FROM doctor_schedules)::text AS schedules,
         (SELECT count(*) FROM doctor_leaves)::text AS leaves,
         (SELECT count(*) FROM hsn_sac_tax_rates_legacy)::text AS "legacyRates",
         (SELECT count(*) FROM hsn_sac_rate_overrides)::text AS overrides,
         (SELECT count(*) FROM hsn_sac_rate_override_versions)::text AS "overrideVersions",
         (SELECT count(*) FROM patient_consents)::text AS consents,
         (SELECT count(*) FROM data_subject_requests)::text AS "dataSubjectRequests",
         (SELECT count(*) FROM grievances)::text AS grievances,
         (SELECT count(*) FROM breach_contacts)::text AS "breachContacts",
         (SELECT count(*) FROM retention_policies)::text AS "retentionPolicies"`,
  );
  return counts;
}

describe('migrations 0105–0107 and 0109 rollback and re-apply in a scratch schema (integration)', () => {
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

  it('runs each down() in a scratch schema, removes migration rows, preserves legacy rows on 0109 rollback, and re-applies cleanly', async () => {
    await tenantProvisioning.provisionTenantSchema(rollbackId);

    let rollbackPatientId = '';
    await withTenantSchema(rollbackSchema, async (ds) => {
      const [{ id: patientId }]: { id: string }[] = await ds.query(
        `INSERT INTO patients ("patientNo", "firstName", "lastName", gender, "phoneNumber")
         VALUES ('ROLLBACK-0001', 'Rollback', 'Patient', 'Male', '9000000102')
         RETURNING id`,
      );
      rollbackPatientId = patientId;
      await ds.query(
        `INSERT INTO doctor_schedules ("doctorId", "dayOfWeek", "startTime", "endTime")
         VALUES ('00000000-0000-4000-8000-0000000000e1', 1, '09:00', '17:00')`,
      );
      await ds.query(
        `INSERT INTO doctor_leaves ("doctorId", "leaveDate", reason)
         VALUES ('00000000-0000-4000-8000-0000000000e1', '2027-01-15', 'Rollback exercise')`,
      );
      // A legacy-shape row sitting in the safety-copy table, plus a new-style override row.
      await ds.query(
        `INSERT INTO hsn_sac_tax_rates_legacy (code, description, "ratePercent", category, "createdBy")
         VALUES ('RB-3004', 'Rollback exercise', 12, 'HSN', 'rollback-test')`,
      );
      const [{ id: overrideId }]: { id: string }[] = await ds.query(
        `INSERT INTO hsn_sac_rate_overrides (code, description, category, "createdBy")
         VALUES ('RB-9993', 'Rollback override', 'SAC', 'rollback-test') RETURNING id`,
      );
      await ds.query(
        `INSERT INTO hsn_sac_rate_override_versions ("overrideId", "ratePercent", "effectiveFrom", "createdBy")
         VALUES ($1, 18, '1970-01-01', 'rollback-test')`,
        [overrideId],
      );
      await ds.query(
        `INSERT INTO patient_consents ("patientId", "consentType", granted, "grantedAt", "noticeVersion", "noticeContentHash")
         VALUES ($1, 'Treatment', true, now(), 'v1', repeat('a', 64))`,
        [patientId],
      );
      await ds.query(
        `INSERT INTO patient_consents ("patientId", "consentType", granted, "grantedAt", "noticeVersion", "noticeContentHash")
         VALUES ($1, 'DataSharing', true, now(), 'v1', repeat('b', 64))`,
        [patientId],
      );
      await ds.query(
        `INSERT INTO lab_tests ("categoryId", name, code, "specimenType", "hsnSacCode")
         VALUES (gen_random_uuid(), 'Rollback Lab', 'RB-LAB', 'Blood', 'RB-3004')`,
      );
      await ds.query(
        `INSERT INTO radiology_imaging_items ("imagingTypeId", name, "procedureCode", "hsnSacCode")
         VALUES (gen_random_uuid(), 'Rollback X-Ray', 'RB-XR', 'RB-9993')`,
      );
      await ds.query(
        `INSERT INTO inventory_items ("subCategoryId", name, code, "unitOfMeasure", "hsnSacCode")
         VALUES (gen_random_uuid(), 'Rollback Drug', 'RB-DRUG', 'Tablet', 'RB-3005')`,
      );
      await ds.query(
        `INSERT INTO data_subject_requests ("patientId", "requestType", "requesterName", description)
         VALUES ($1, 'Access', 'Rollback Patient', 'Rollback request')`,
        [patientId],
      );
      await ds.query(
        `INSERT INTO grievances ("patientId", subject, description, "requesterName")
         VALUES ($1, 'Rollback grievance', 'Rollback grievance details', 'Rollback Patient')`,
        [patientId],
      );
      await ds.query(
        `INSERT INTO retention_policies (category, enabled, "retentionDays")
         VALUES ('Patients', true, 30)`,
      );
      await ds.query(
        `INSERT INTO breach_contacts (role, name, email)
         VALUES ('DPO', 'Rollback DPO', 'rollback-dpo@example.com')`,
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
      const hsnColumnsAtHead: { table_name: string; column_name: string }[] =
        await migrationDataSource.query(
          `SELECT table_name, column_name FROM information_schema.columns
           WHERE table_schema = $1 AND column_name = 'hsnSacCode'
             AND table_name = ANY($2)
           ORDER BY table_name`,
          [
            rollbackSchema,
            ['inventory_items', 'lab_tests', 'radiology_imaging_items'],
          ],
        );
      expect(hsnColumnsAtHead).toEqual([
        { table_name: 'inventory_items', column_name: 'hsnSacCode' },
        { table_name: 'lab_tests', column_name: 'hsnSacCode' },
        { table_name: 'radiology_imaging_items', column_name: 'hsnSacCode' },
      ]);

      // 0114 down(): retention_policies + breach_contacts drop (losing their rows) and the
      // migration row is removed; the patient row and the other 0105–0113 tables survive.
      await migrationDataSource.undoLastMigration();
      expect(await newTableNames(migrationDataSource, rollbackSchema)).toEqual(
        TABLES_AFTER_0114_DOWN,
      );
      expect(await newMigrationNames(migrationDataSource)).toEqual([
        NEW_MIGRATION_NAMES[0],
        NEW_MIGRATION_NAMES[1],
        NEW_MIGRATION_NAMES[2],
        NEW_MIGRATION_NAMES[3],
        NEW_MIGRATION_NAMES[4],
        NEW_MIGRATION_NAMES[5],
        NEW_MIGRATION_NAMES[6],
      ]);
      const patientsAfter0114Down: { patientNo: string }[] =
        await migrationDataSource.query(`SELECT "patientNo" FROM patients`);
      expect(patientsAfter0114Down).toEqual([{ patientNo: 'ROLLBACK-0001' }]);

      // 0113 down(): both privacy intake tables drop (losing their rows) and the migration row
      // is removed; the patient row and the other 0105–0112 tables survive.
      await migrationDataSource.undoLastMigration();
      expect(await newTableNames(migrationDataSource, rollbackSchema)).toEqual(
        TABLES_AFTER_0113_DOWN,
      );
      expect(await newMigrationNames(migrationDataSource)).toEqual([
        NEW_MIGRATION_NAMES[0],
        NEW_MIGRATION_NAMES[1],
        NEW_MIGRATION_NAMES[2],
        NEW_MIGRATION_NAMES[3],
        NEW_MIGRATION_NAMES[4],
        NEW_MIGRATION_NAMES[5],
      ]);
      const patientsAfter0113Down: { patientNo: string }[] =
        await migrationDataSource.query(`SELECT "patientNo" FROM patients`);
      expect(patientsAfter0113Down).toEqual([{ patientNo: 'ROLLBACK-0001' }]);

      // 0112 down(): the per-item HSN/SAC columns drop (losing assigned codes) and the migration
      // row is removed; the catalog item rows themselves survive.
      await migrationDataSource.undoLastMigration();
      expect(await newMigrationNames(migrationDataSource)).toEqual([
        NEW_MIGRATION_NAMES[0],
        NEW_MIGRATION_NAMES[1],
        NEW_MIGRATION_NAMES[2],
        NEW_MIGRATION_NAMES[3],
        NEW_MIGRATION_NAMES[4],
      ]);
      const hsnColumnsAfter0112Down: { table_name: string }[] =
        await migrationDataSource.query(
          `SELECT table_name FROM information_schema.columns
           WHERE table_schema = $1 AND column_name = 'hsnSacCode'
             AND table_name = ANY($2)`,
          [
            rollbackSchema,
            ['inventory_items', 'lab_tests', 'radiology_imaging_items'],
          ],
        );
      expect(hsnColumnsAfter0112Down).toEqual([]);
      const labRowsAfter0112Down: { code: string }[] =
        await migrationDataSource.query(`SELECT code FROM lab_tests`);
      expect(labRowsAfter0112Down).toEqual([{ code: 'RB-LAB' }]);

      // 0110 down(): notice attribution columns drop and DataSharing rows are removed so the
      // previous three-purpose check constraint can be restored. Other consent rows survive.
      await migrationDataSource.undoLastMigration();
      expect(await newMigrationNames(migrationDataSource)).toEqual([
        NEW_MIGRATION_NAMES[0],
        NEW_MIGRATION_NAMES[1],
        NEW_MIGRATION_NAMES[2],
        NEW_MIGRATION_NAMES[3],
      ]);
      expect(await newTableNames(migrationDataSource, rollbackSchema)).toEqual(
        TABLES_AFTER_0113_DOWN,
      );
      const noticeColumnsAfter0110Down: { column_name: string }[] =
        await migrationDataSource.query(
          `SELECT column_name FROM information_schema.columns
           WHERE table_schema = $1 AND table_name = 'patient_consents'
             AND column_name IN ('noticeVersion', 'noticeContentHash')`,
          [rollbackSchema],
        );
      expect(noticeColumnsAfter0110Down).toEqual([]);
      const consentRowsAfter0110Down: { consentType: string }[] =
        await migrationDataSource.query(
          `SELECT "consentType" FROM patient_consents ORDER BY "consentType"`,
        );
      expect(consentRowsAfter0110Down).toEqual([{ consentType: 'Treatment' }]);
      await expect(
        migrationDataSource.query(
          `INSERT INTO patient_consents ("patientId", "consentType", granted, "grantedAt")
           VALUES ($1, 'DataSharing', true, now())`,
          [rollbackPatientId],
        ),
      ).rejects.toThrow(/CHK_patient_consents_type/);

      // 0109 down(): override tables drop; the legacy table is renamed back and its rows survive.
      await migrationDataSource.undoLastMigration();
      expect(await newTableNames(migrationDataSource, rollbackSchema)).toEqual([
        'doctor_leaves',
        'doctor_schedules',
        'patient_consents',
      ]);
      expect(await newMigrationNames(migrationDataSource)).toEqual([
        NEW_MIGRATION_NAMES[0],
        NEW_MIGRATION_NAMES[1],
        NEW_MIGRATION_NAMES[2],
      ]);
      const legacyRowsAfter0109Down: { code: string; ratePercent: string }[] =
        await migrationDataSource.query(
          `SELECT code, "ratePercent" FROM hsn_sac_tax_rates WHERE code = 'RB-3004'`,
        );
      expect(legacyRowsAfter0109Down).toEqual([
        { code: 'RB-3004', ratePercent: '12.00' },
      ]);

      // 0107 down(): patient_consents drops and its migration row is removed.
      await migrationDataSource.undoLastMigration();
      expect(await newTableNames(migrationDataSource, rollbackSchema)).toEqual([
        'doctor_leaves',
        'doctor_schedules',
      ]);
      expect(await newMigrationNames(migrationDataSource)).toEqual([
        NEW_MIGRATION_NAMES[0],
        NEW_MIGRATION_NAMES[1],
      ]);

      // 0106 down(): the (restored) hsn_sac_tax_rates table drops.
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

      // The rollback only touches the new migrations: unrelated existing data survives.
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
      const hsnColumnsAfterReapply: { table_name: string }[] =
        await migrationDataSource.query(
          `SELECT table_name FROM information_schema.columns
           WHERE table_schema = $1 AND column_name = 'hsnSacCode'
             AND table_name = ANY($2)
           ORDER BY table_name`,
          [
            rollbackSchema,
            ['inventory_items', 'lab_tests', 'radiology_imaging_items'],
          ],
        );
      expect(hsnColumnsAfterReapply).toEqual([
        { table_name: 'inventory_items' },
        { table_name: 'lab_tests' },
        { table_name: 'radiology_imaging_items' },
      ]);
      const labRowsAfterReapply: { code: string; hsnSacCode: string | null }[] =
        await migrationDataSource.query(`SELECT code, "hsnSacCode" FROM lab_tests`);
      expect(labRowsAfterReapply).toEqual([{ code: 'RB-LAB', hsnSacCode: null }]);

      // Data-loss limit: full rollback + re-apply loses rows in the 0105–0109 tables (including
      // the legacy safety-copy row, dropped with 0106); only pre-existing tables (patients) survive.
      expect(await newTableRowCounts(migrationDataSource)).toEqual({
        schedules: '0',
        leaves: '0',
        legacyRates: '0',
        overrides: '0',
        overrideVersions: '0',
        consents: '0',
        dataSubjectRequests: '0',
        grievances: '0',
        breachContacts: '0',
        retentionPolicies: '0',
      });
      const patientsAfterReapply: { patientNo: string }[] =
        await migrationDataSource.query(`SELECT "patientNo" FROM patients`);
      expect(patientsAfterReapply).toEqual([{ patientNo: 'ROLLBACK-0001' }]);

      // The re-applied schema is usable again under the same new constraints.
      const [{ id: newOverrideId }]: { id: string }[] =
        await migrationDataSource.query(
          `INSERT INTO hsn_sac_rate_overrides (code, description, category, "createdBy")
         VALUES ('RB-9993', 'Rollback override', 'SAC', 'rollback-test') RETURNING id`,
        );
      await migrationDataSource.query(
        `INSERT INTO hsn_sac_rate_override_versions ("overrideId", "ratePercent", "effectiveFrom", "createdBy")
         VALUES ($1, 18, '1970-01-01', 'rollback-test')`,
        [newOverrideId],
      );
      await migrationDataSource.query(
        `INSERT INTO doctor_schedules ("doctorId", "dayOfWeek", "startTime", "endTime")
         VALUES ('00000000-0000-4000-8000-0000000000e1', 1, '09:00', '17:00')`,
      );
      const [{ count }]: { count: string }[] = await migrationDataSource.query(
        `SELECT count(*)::text AS count FROM doctor_schedules`,
      );
      expect(count).toBe('1');
      const [{ overrideCount }]: { overrideCount: string }[] =
        await migrationDataSource.query(
          `SELECT count(*)::text AS "overrideCount" FROM hsn_sac_rate_override_versions`,
        );
      expect(overrideCount).toBe('1');
      // The re-applied privacy tables accept a new request/grievance under the new constraints.
      await migrationDataSource.query(
        `INSERT INTO data_subject_requests ("patientId", "requestType", "requesterName", description)
         VALUES ($1, 'Correction', 'Rollback Patient', 'Reapply check')`,
        [rollbackPatientId],
      );
      const [{ dsrCount }]: { dsrCount: string }[] =
        await migrationDataSource.query(
          `SELECT count(*)::text AS "dsrCount" FROM data_subject_requests`,
        );
      expect(dsrCount).toBe('1');
      // The re-applied retention-configuration tables accept new rows under their constraints.
      await migrationDataSource.query(
        `INSERT INTO retention_policies (category, enabled, "retentionDays")
         VALUES ('Patients', false, NULL)`,
      );
      await migrationDataSource.query(
        `INSERT INTO breach_contacts (role, name, phone)
         VALUES ('Legal', 'Rollback Legal', '+91 90000 00000')`,
      );
      const [{ policyCount, contactCount }]: {
        policyCount: string;
        contactCount: string;
      }[] = await migrationDataSource.query(
        `SELECT
           (SELECT count(*) FROM retention_policies)::text AS "policyCount",
           (SELECT count(*) FROM breach_contacts)::text AS "contactCount"`,
      );
      expect(policyCount).toBe('1');
      expect(contactCount).toBe('1');
    } finally {
      await migrationDataSource.destroy();
    }
  }, 120000);
});
