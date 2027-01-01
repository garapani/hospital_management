import { DataSource } from 'typeorm';
import { createDataSource } from './data-source.js';
import { TenantProvisioningService } from './tenant-provisioning.service.js';

describe('TenantProvisioningService (integration)', () => {
  let dataSource: DataSource;
  let service: TenantProvisioningService;
  const tenantId = 'provisioning_svc_test';
  const schemaName = `tenant_${tenantId}`;

  beforeAll(async () => {
    dataSource = createDataSource();
    await dataSource.initialize();
    service = new TenantProvisioningService(dataSource);
    await dataSource.query(`DROP SCHEMA IF EXISTS "${schemaName}" CASCADE`);
    await dataSource.query(`DROP ROLE IF EXISTS "${schemaName}"`);
  });

  afterAll(async () => {
    await dataSource.query(`DROP SCHEMA IF EXISTS "${schemaName}" CASCADE`);
    await dataSource.query(`DROP ROLE IF EXISTS "${schemaName}"`);
    await dataSource.destroy();
  });

  it('creates the schema, the role, and runs every tenant migration', async () => {
    await service.provisionTenantSchema(tenantId);

    const schemaRows = await dataSource.query(
      `SELECT 1 FROM information_schema.schemata WHERE schema_name = $1`,
      [schemaName],
    );
    expect(schemaRows).toHaveLength(1);

    const roleRows = await dataSource.query(
      `SELECT 1 FROM pg_roles WHERE rolname = $1`,
      [schemaName],
    );
    expect(roleRows).toHaveLength(1);

    // accounts table (from the first tenant migration) exists in the new schema
    const tableRows = await dataSource.query(
      `SELECT 1 FROM information_schema.tables WHERE table_schema = $1 AND table_name = 'accounts'`,
      [schemaName],
    );
    expect(tableRows).toHaveLength(1);
  });

  it('grants the role SELECT/INSERT/UPDATE/DELETE on the schema it just created', async () => {
    const grantRows = await dataSource.query(
      `SELECT privilege_type FROM information_schema.role_table_grants
       WHERE table_schema = $1 AND table_name = 'accounts' AND grantee = $2
       ORDER BY privilege_type`,
      [schemaName, schemaName],
    );
    const privileges = grantRows.map(
      (r: { privilege_type: string }) => r.privilege_type,
    );
    expect(privileges).toEqual(
      expect.arrayContaining(['DELETE', 'INSERT', 'SELECT', 'UPDATE']),
    );
  });

  it('grants hospital_db_user membership in the tenant role, so SET ROLE succeeds', async () => {
    const queryRunner = dataSource.createQueryRunner();
    await queryRunner.connect();
    try {
      await queryRunner.startTransaction();
      await expect(
        queryRunner.query(`SET LOCAL ROLE "${schemaName}"`),
      ).resolves.not.toThrow();
      await queryRunner.rollbackTransaction();
    } finally {
      await queryRunner.release();
    }
  });

  it('provisions the doctor availability, HSN/SAC governance, patient-consent, privacy, and retention-configuration tables with their key constraints', async () => {
    await service.provisionTenantSchema(tenantId);

    const tables: { table_name: string }[] = await dataSource.query(
      `SELECT table_name FROM information_schema.tables
       WHERE table_schema = $1
         AND table_name IN ('breach_contacts', 'data_subject_requests', 'doctor_schedules', 'doctor_leaves', 'grievances', 'hsn_sac_tax_rates_legacy', 'hsn_sac_rate_overrides', 'hsn_sac_rate_override_versions', 'patient_consents', 'retention_policies')
       ORDER BY table_name`,
      [schemaName],
    );
    expect(tables.map((row) => row.table_name)).toEqual([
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
    ]);

    const migrationRows: { name: string }[] = await dataSource.query(
      `SELECT name FROM "${schemaName}".migrations
       WHERE name IN (
         'CreateDoctorSchedulesAndLeaves3000000000010',
         'CreateHsnSacTaxRates3000000000011',
         'CreatePatientConsents3000000000012',
         'CreateHsnSacOverrides3000000000013',
         'AddDataSharingPurposeAndNoticeCapture3000000000014',
         'CreatePrivacyRequestTables3000000000016',
         'CreateRetentionPolicyAndBreachContactTables3000000000017'
       )
       ORDER BY id`,
    );
    expect(migrationRows.map((row) => row.name)).toEqual([
      'CreateDoctorSchedulesAndLeaves3000000000010',
      'CreateHsnSacTaxRates3000000000011',
      'CreatePatientConsents3000000000012',
      'CreateHsnSacOverrides3000000000013',
      'AddDataSharingPurposeAndNoticeCapture3000000000014',
      'CreatePrivacyRequestTables3000000000016',
      'CreateRetentionPolicyAndBreachContactTables3000000000017',
    ]);

    const constraints: { conname: string; contype: string }[] =
      await dataSource.query(
        `SELECT c.conname, c.contype::text AS contype
       FROM pg_constraint c
       JOIN pg_class r ON r.oid = c.conrelid
       JOIN pg_namespace n ON n.oid = r.relnamespace
       WHERE n.nspname = $1
         AND r.relname IN ('breach_contacts', 'data_subject_requests', 'doctor_schedules', 'doctor_leaves', 'grievances', 'hsn_sac_tax_rates_legacy', 'hsn_sac_rate_overrides', 'hsn_sac_rate_override_versions', 'patient_consents', 'retention_policies')
       ORDER BY c.conname`,
        [schemaName],
      );
    const constraintNames = constraints.map((row) => row.conname);
    expect(constraintNames).toEqual(
      expect.arrayContaining([
        'doctor_schedules_pkey',
        'chk_doctor_schedules_day_of_week',
        'chk_doctor_schedules_slot_duration',
        'doctor_leaves_pkey',
        'PK_hsn_sac_tax_rates_id',
        'UQ_hsn_sac_tax_rates_code',
        'CHK_hsn_sac_tax_rates_category',
        'CHK_hsn_sac_tax_rates_rate_percent',
        'PK_hsn_sac_rate_overrides_id',
        'UQ_hsn_sac_rate_overrides_code',
        'CHK_hsn_sac_rate_overrides_category',
        'PK_hsn_sac_rate_override_versions_id',
        'FK_hsn_sac_rate_override_versions_override',
        'UQ_hsn_sac_rate_override_versions_effective',
        'CHK_hsn_sac_rate_override_versions_rate_percent',
        'patient_consents_pkey',
        'CHK_patient_consents_type',
        'CHK_patient_consents_granted_state',
        'CHK_patient_consents_notice_reference',
        'PK_data_subject_requests_id',
        'FK_data_subject_requests_patient',
        'CHK_data_subject_requests_type',
        'CHK_data_subject_requests_status',
        'CHK_data_subject_requests_nonempty',
        'CHK_data_subject_requests_resolution_state',
        'PK_grievances_id',
        'FK_grievances_patient',
        'CHK_grievances_status',
        'CHK_grievances_nonempty',
        'CHK_grievances_resolution_state',
        'PK_retention_policies_id',
        'UQ_retention_policies_category',
        'CHK_retention_policies_category',
        'CHK_retention_policies_duration',
        'CHK_retention_policies_enabled_duration',
        'CHK_retention_policies_notes_nonblank',
        'PK_breach_contacts_id',
        'UQ_breach_contacts_role',
        'CHK_breach_contacts_role',
        'CHK_breach_contacts_nonempty',
        'CHK_breach_contacts_contact_method',
      ]),
    );

    // The patient-consents foreign key must still point at this schema's patients table.
    const foreignKeys: { conname: string; referenced_table: string }[] =
      await dataSource.query(
        `SELECT c.conname, ref.relname AS referenced_table
       FROM pg_constraint c
       JOIN pg_class r ON r.oid = c.conrelid
       JOIN pg_namespace n ON n.oid = r.relnamespace
       JOIN pg_class ref ON ref.oid = c.confrelid
       WHERE n.nspname = $1 AND r.relname = 'patient_consents' AND c.contype = 'f'`,
        [schemaName],
      );
    expect(foreignKeys).toEqual([
      { conname: 'FK_patient_consents_patient', referenced_table: 'patients' },
    ]);

    const privacyForeignKeys: {
      table_name: string;
      conname: string;
      referenced_table: string;
    }[] = await dataSource.query(
      `SELECT r.relname AS table_name, c.conname, ref.relname AS referenced_table
       FROM pg_constraint c
       JOIN pg_class r ON r.oid = c.conrelid
       JOIN pg_namespace n ON n.oid = r.relnamespace
       JOIN pg_class ref ON ref.oid = c.confrelid
       WHERE n.nspname = $1
         AND r.relname IN ('data_subject_requests', 'grievances')
         AND c.contype = 'f'
       ORDER BY r.relname`,
      [schemaName],
    );
    expect(privacyForeignKeys).toEqual([
      {
        table_name: 'data_subject_requests',
        conname: 'FK_data_subject_requests_patient',
        referenced_table: 'patients',
      },
      {
        table_name: 'grievances',
        conname: 'FK_grievances_patient',
        referenced_table: 'patients',
      },
    ]);

    const indexNames: string[] = (
      await dataSource.query(
        `SELECT indexname FROM pg_indexes
         WHERE schemaname = $1
           AND tablename IN ('breach_contacts', 'data_subject_requests', 'doctor_schedules', 'doctor_leaves', 'grievances', 'hsn_sac_tax_rates_legacy', 'hsn_sac_rate_overrides', 'hsn_sac_rate_override_versions', 'patient_consents', 'retention_policies')
         ORDER BY indexname`,
        [schemaName],
      )
    ).map((row: { indexname: string }) => row.indexname);
    expect(indexNames).toEqual(
      expect.arrayContaining([
        'UQ_doctor_schedules_doctor_day_start',
        'IDX_doctor_schedules_doctor_id',
        'IDX_doctor_leaves_doctor_id',
        'IDX_doctor_leaves_doctor_date',
        'UQ_hsn_sac_rate_override_versions_effective',
        'UQ_patient_consents_patient_type',
        'IDX_data_subject_requests_patient',
        'IDX_grievances_patient',
        'UQ_retention_policies_category',
        'UQ_breach_contacts_role',
      ]),
    );
  });

  it('lets the tenant role read and write every new table after fresh provisioning', async () => {
    await service.provisionTenantSchema(tenantId);

    const queryRunner = dataSource.createQueryRunner();
    await queryRunner.connect();
    try {
      await queryRunner.startTransaction();
      // Everything below runs as the tenant's own NOLOGIN role — the same role production
      // requests SET LOCAL ROLE into — not as the privileged migration user.
      await queryRunner.query(`SET LOCAL ROLE "${schemaName}"`);

      const [{ id: patientId }]: { id: string }[] = await queryRunner.query(
        `INSERT INTO patients ("patientNo", "firstName", "lastName", gender, "phoneNumber")
         VALUES ('PROV-0001', 'Provision', 'Role', 'Female', '9000000901')
         RETURNING id`,
      );
      await queryRunner.query(
        `INSERT INTO doctor_schedules ("doctorId", "dayOfWeek", "startTime", "endTime")
         VALUES ('00000000-0000-4000-8000-0000000000e1', 1, '09:00', '17:00')`,
      );
      await queryRunner.query(
        `INSERT INTO doctor_leaves ("doctorId", "leaveDate", reason)
         VALUES ('00000000-0000-4000-8000-0000000000e1', '2027-01-15', 'Provisioning test')`,
      );
      const [{ id: overrideId }]: { id: string }[] = await queryRunner.query(
        `INSERT INTO hsn_sac_rate_overrides (code, description, category, "createdBy")
         VALUES ('PROV-3004', 'Provisioning test', 'HSN', 'provisioning-test')
         RETURNING id`,
      );
      await queryRunner.query(
        `INSERT INTO hsn_sac_rate_override_versions ("overrideId", "ratePercent", "effectiveFrom", "createdBy")
         VALUES ($1, 12, '1970-01-01', 'provisioning-test')`,
        [overrideId],
      );
      await queryRunner.query(
        `INSERT INTO patient_consents ("patientId", "consentType", granted, "grantedAt")
         VALUES ($1, 'Registration', true, now())`,
        [patientId],
      );
      await queryRunner.query(
        `INSERT INTO data_subject_requests ("patientId", "requestType", "requesterName", description)
         VALUES ($1, 'Access', 'Provisioning Test', 'Provisioning test request')`,
        [patientId],
      );
      await queryRunner.query(
        `INSERT INTO grievances ("patientId", subject, description, "requesterName")
         VALUES ($1, 'Provisioning test grievance', 'Provisioning test grievance details', 'Provisioning Test')`,
        [patientId],
      );
      await queryRunner.query(
        `INSERT INTO retention_policies (category, enabled, "retentionDays")
         VALUES ('Patients', true, 30)`,
      );
      await queryRunner.query(
        `INSERT INTO breach_contacts (role, name, email)
         VALUES ('DPO', 'Provisioning DPO', 'dpo@example.com')`,
      );

      const [{ schedules, leaves, overrides, versions, consents, requests, grievances, retentionPolicies, breachContacts }]: {
        schedules: string;
        leaves: string;
        overrides: string;
        versions: string;
        consents: string;
        requests: string;
        grievances: string;
        retentionPolicies: string;
        breachContacts: string;
      }[] = await queryRunner.query(
        `SELECT
           (SELECT count(*) FROM doctor_schedules)::text AS schedules,
           (SELECT count(*) FROM doctor_leaves)::text AS leaves,
           (SELECT count(*) FROM hsn_sac_rate_overrides)::text AS overrides,
           (SELECT count(*) FROM hsn_sac_rate_override_versions)::text AS versions,
           (SELECT count(*) FROM patient_consents)::text AS consents,
           (SELECT count(*) FROM data_subject_requests)::text AS requests,
           (SELECT count(*) FROM grievances)::text AS grievances,
           (SELECT count(*) FROM retention_policies)::text AS "retentionPolicies",
           (SELECT count(*) FROM breach_contacts)::text AS "breachContacts"`,
      );
      expect({ schedules, leaves, overrides, versions, consents, requests, grievances, retentionPolicies, breachContacts }).toEqual({
        schedules: '1',
        leaves: '1',
        overrides: '1',
        versions: '1',
        consents: '1',
        requests: '1',
        grievances: '1',
        retentionPolicies: '1',
        breachContacts: '1',
      });

      // The tenant role can read the platform-global catalog (needed by effective-rate
      // resolution inside the tenant-role transaction) but not the global audit log.
      const catalogSelect = await queryRunner.query(
        `SELECT (SELECT count(*) FROM public.hsn_sac_catalog)::text AS catalog,
                (SELECT count(*) FROM public.hsn_sac_rate_versions)::text AS versions`,
      );
      expect(catalogSelect[0]).toEqual({ catalog: '0', versions: '0' });
      // The tenant role can read the platform-global consent notice versions (recorded at
      // migration time) but cannot write them.
      const noticeSelect: { count: string }[] = await queryRunner.query(
        `SELECT count(*)::text AS count FROM public.consent_notice_versions`,
      );
      expect(Number(noticeSelect[0].count)).toBeGreaterThanOrEqual(1);
      await expect(
        queryRunner.query(`SELECT count(*) FROM public.hsn_sac_rate_audit_log`),
      ).rejects.toThrow(/permission denied/);

      await queryRunner.rollbackTransaction();
    } finally {
      await queryRunner.release();
    }

    // A denied write aborts its transaction, so prove the notice table's write denial in its
    // own transaction as the tenant role.
    const writeProbe = dataSource.createQueryRunner();
    await writeProbe.connect();
    try {
      await writeProbe.startTransaction();
      await writeProbe.query(`SET LOCAL ROLE "${schemaName}"`);
      await expect(
        writeProbe.query(
          `INSERT INTO public.consent_notice_versions (version, title, body)
           VALUES ('tenant-should-not-write', 'x', 'x')`,
        ),
      ).rejects.toThrow(/permission denied/);
      await writeProbe.rollbackTransaction();
    } finally {
      await writeProbe.release();
    }
  });

  it('rejects an unsafe tenant id', async () => {
    await expect(
      service.provisionTenantSchema('bad; DROP TABLE tenants;'),
    ).rejects.toThrow('Refusing to provision unsafe tenant id');
  });
});
