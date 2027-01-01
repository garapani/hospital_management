import { DataSource } from 'typeorm';
import { createDataSource } from './data-source.js';
import { createTenantMigrationDataSource } from './tenant-migration-data-source.js';
import { TenantProvisioningService } from './tenant-provisioning.service.js';
import { TENANT_MIGRATIONS } from './migrations/index.js';
import { CreateConsentNoticeVersions4000000000003 } from './migrations/0111-create-consent-notice-versions.js';

/**
 * Phase 8.4 migration safety:
 *  - tenant 0110 (DataSharing purpose + notice attribution columns) is applied to a schema that
 *    already holds pre-8.4 consent rows: the rows survive untouched with NULL notice fields, no
 *    DataSharing row is invented, and the new constraints accept/reject the right shapes;
 *  - platform 0111 (versioned consent notice text) up/down/re-apply drill in a scratch schema:
 *    seeds v1, grants tenants SELECT only, enforces uniqueness/non-empty text, and drops cleanly.
 *
 * The 0110 down() rollback is exercised by `migrations-0105-0107-rollback.integration-spec.ts`
 * alongside the other additive tenant migrations.
 */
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

describe('tenant migration 0110 preserves existing consent rows and adds DataSharing + notice capture (integration)', () => {
  let dataSource: DataSource;
  let tenantProvisioning: TenantProvisioningService;
  const hospitalId = 'test_consent_0110_backfill';
  const schemaName = `tenant_${hospitalId}`;

  async function cleanup(): Promise<void> {
    await dataSource.query(`DROP SCHEMA IF EXISTS "${schemaName}" CASCADE`);
    await dataSource.query(`DROP ROLE IF EXISTS "${schemaName}"`);
  }

  beforeAll(async () => {
    dataSource = createDataSource();
    await dataSource.initialize();
    tenantProvisioning = new TenantProvisioningService(dataSource);
    await cleanup();
  }, 120000);

  afterAll(async () => {
    await cleanup();
    await dataSource.destroy();
  }, 120000);

  it('applies 0110 to a pre-8.4 schema, keeps existing rows untouched, invents no consent, and enforces the new checks', async () => {
    const migrationIndex = TENANT_MIGRATIONS.findIndex(
      (migration) =>
        migration.name === 'AddDataSharingPurposeAndNoticeCapture3000000000014',
    );
    expect(migrationIndex).toBeGreaterThan(0);
    await tenantProvisioning.provisionTenantSchema(
      hospitalId,
      TENANT_MIGRATIONS.slice(0, migrationIndex),
    );

    const legacyGrantedAt = '2026-12-30T10:00:00.000Z';
    let patientId = '';
    await withTenantSchema(schemaName, async (ds) => {
      const [{ id }]: { id: string }[] = await ds.query(
        `INSERT INTO patients ("patientNo", "firstName", "lastName", gender, "phoneNumber")
         VALUES ('CONSENT-0001', 'Legacy', 'Consent', 'Female', '9000000401')
         RETURNING id`,
      );
      patientId = id;
      await ds.query(
        `INSERT INTO patient_consents ("patientId", "consentType", granted, "grantedAt")
         VALUES ($1, 'Registration', true, $2), ($1, 'Treatment', true, $2), ($1, 'Marketing', false, NULL)`,
        [patientId, legacyGrantedAt],
      );
      // Pre-0110: the notice columns do not exist yet.
      const columnsBefore: { column_name: string }[] = await ds.query(
        `SELECT column_name FROM information_schema.columns
         WHERE table_schema = $1 AND table_name = 'patient_consents'
           AND column_name IN ('noticeVersion', 'noticeContentHash')`,
        [schemaName],
      );
      expect(columnsBefore).toEqual([]);
      const rowsBefore = await ds.query(
        `SELECT "consentType", granted, "grantedAt", "withdrawnAt" FROM patient_consents ORDER BY "consentType"`,
      );
      expect(
        await ds.query(
          `SELECT name FROM migrations WHERE name = 'AddDataSharingPurposeAndNoticeCapture3000000000014'`,
        ),
      ).toEqual([]);
      expect(rowsBefore).toHaveLength(3);
    });

    await withTenantSchema(schemaName, async (ds) => {
      await ds.runMigrations({ transaction: 'each' });

      const applied: { name: string }[] = await ds.query(
        `SELECT name FROM migrations WHERE name = 'AddDataSharingPurposeAndNoticeCapture3000000000014'`,
      );
      expect(applied).toHaveLength(1);

      // Existing three rows are preserved byte-for-byte in the business columns, with NULL
      // notice attribution (never backfilled) and no DataSharing row invented.
      const rows: {
        consentType: string;
        granted: boolean;
        grantedAt: Date | string | null;
        withdrawnAt: Date | string | null;
        noticeVersion: string | null;
        noticeContentHash: string | null;
      }[] = await ds.query(
        `SELECT "consentType", granted, "grantedAt", "withdrawnAt", "noticeVersion", "noticeContentHash"
         FROM patient_consents ORDER BY "consentType"`,
      );
      expect(
        rows.map((row) => [
          row.consentType,
          row.granted,
          row.grantedAt ? new Date(row.grantedAt).toISOString() : null,
          row.withdrawnAt,
          row.noticeVersion,
          row.noticeContentHash,
        ]),
      ).toEqual([
        ['Marketing', false, null, null, null, null],
        ['Registration', true, legacyGrantedAt, null, null, null],
        ['Treatment', true, legacyGrantedAt, null, null, null],
      ]);

      // The widened constraint accepts DataSharing with valid notice attribution.
      await ds.query(
        `INSERT INTO patient_consents ("patientId", "consentType", granted, "grantedAt", "noticeVersion", "noticeContentHash")
         VALUES ($1, 'DataSharing', true, now(), 'v1', repeat('f', 64))`,
        [patientId],
      );

      // Unknown purposes, one-sided notice references, and malformed hashes are rejected.
      const [{ id: rejectionPatientId }]: { id: string }[] = await ds.query(
        `INSERT INTO patients ("patientNo", "firstName", "lastName", gender, "phoneNumber")
         VALUES ('CONSENT-0002', 'Constraint', 'Probe', 'Male', '9000000402')
         RETURNING id`,
      );
      await expect(
        ds.query(
          `INSERT INTO patient_consents ("patientId", "consentType", granted, "grantedAt")
           VALUES ($1, 'Advertising', true, now())`,
          [rejectionPatientId],
        ),
      ).rejects.toThrow(/CHK_patient_consents_type/);
      await expect(
        ds.query(
          `INSERT INTO patient_consents ("patientId", "consentType", granted, "grantedAt", "noticeVersion")
           VALUES ($1, 'Registration', false, NULL, 'v1')`,
          [rejectionPatientId],
        ),
      ).rejects.toThrow(/CHK_patient_consents_notice_reference/);
      await expect(
        ds.query(
          `INSERT INTO patient_consents ("patientId", "consentType", granted, "grantedAt", "noticeVersion", "noticeContentHash")
           VALUES ($1, 'Treatment', false, NULL, 'v1', 'not-a-sha256')`,
          [rejectionPatientId],
        ),
      ).rejects.toThrow(/CHK_patient_consents_notice_reference/);

      const [{ dataSharing }]: { dataSharing: string }[] = await ds.query(
        `SELECT count(*)::text AS "dataSharing" FROM patient_consents WHERE "consentType" = 'DataSharing'`,
      );
      expect(dataSharing).toBe('1');
    });
  }, 120000);
});

describe('platform migration 0111 consent notice versions up/down/re-apply in a scratch schema (integration)', () => {
  const SCRATCH_SCHEMA = 'test_consent_notice_0111';
  let adminDataSource: DataSource;
  let scratchDataSource: DataSource;

  async function runMigration(direction: 'up' | 'down'): Promise<void> {
    const migration = new CreateConsentNoticeVersions4000000000003();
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
    await adminDataSource.query(
      `DROP SCHEMA IF EXISTS "${SCRATCH_SCHEMA}" CASCADE`,
    );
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
      await cleanupDataSource.query(
        `DROP SCHEMA IF EXISTS "${SCRATCH_SCHEMA}" CASCADE`,
      );
    } finally {
      await cleanupDataSource.destroy();
    }
  }, 120000);

  it('creates the notice versions table with the v1 seed and tenant SELECT-only grant, rejects invalid rows, drops on down, and re-applies cleanly', async () => {
    expect(await scratchTables()).toEqual([]);

    await runMigration('up');
    expect(await scratchTables()).toEqual(['consent_notice_versions']);

    const grants: {
      table_name: string;
      privilege_type: string;
      grantee: string;
    }[] = await scratchDataSource.query(
      `SELECT table_name, privilege_type, grantee
         FROM information_schema.table_privileges
         WHERE table_schema = $1 AND grantee = 'PUBLIC'
         ORDER BY table_name, privilege_type`,
      [SCRATCH_SCHEMA],
    );
    expect(grants).toEqual([
      {
        table_name: 'consent_notice_versions',
        privilege_type: 'SELECT',
        grantee: 'PUBLIC',
      },
    ]);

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
        'PK_consent_notice_versions_id',
        'UQ_consent_notice_versions_version',
        'CHK_consent_notice_versions_nonempty',
      ]),
    );

    const seeded: {
      version: string;
      title: string;
      body: string;
      createdBy: string;
      effectiveFrom: Date | string;
    }[] = await scratchDataSource.query(
      `SELECT version, title, body, "createdBy", "effectiveFrom" FROM consent_notice_versions`,
    );
    expect(seeded).toHaveLength(1);
    expect(seeded[0].version).toBe('v1');
    expect(seeded[0].title).toBe('Patient Privacy and Consent Notice');
    expect(seeded[0].createdBy).toBe('migration:0111');
    expect(seeded[0].body).toContain('DataSharing');
    expect(Number.isNaN(new Date(seeded[0].effectiveFrom).getTime())).toBe(
      false,
    );

    await scratchDataSource.query(
      `INSERT INTO consent_notice_versions (version, title, body, "effectiveFrom")
       VALUES ('v2', 'Updated notice', 'Updated body', now() + interval '1 day')`,
    );
    await expect(
      scratchDataSource.query(
        `INSERT INTO consent_notice_versions (version, title, body) VALUES ('v2', 'Duplicate', 'Body')`,
      ),
    ).rejects.toThrow(/UQ_consent_notice_versions_version/);
    await expect(
      scratchDataSource.query(
        `INSERT INTO consent_notice_versions (version, title, body) VALUES ('v3', 'Empty body', '   ')`,
      ),
    ).rejects.toThrow(/CHK_consent_notice_versions_nonempty/);

    await runMigration('down');
    expect(await scratchTables()).toEqual([]);

    await runMigration('up');
    expect(await scratchTables()).toEqual(['consent_notice_versions']);
    const [{ count }]: { count: string }[] = await scratchDataSource.query(
      `SELECT count(*)::text AS count FROM consent_notice_versions`,
    );
    expect(count).toBe('1');
  }, 120000);
});
