import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Phase 8.4 — DPDP consent completeness (tenant schema).
 *
 * Adds `DataSharing` to the patient-consent purposes (explicit opt-in; no rows are created or
 * granted by this migration) and adds notice attribution columns to each decision:
 *   - `noticeVersion`: version identifier of the consent notice shown for the latest decision;
 *   - `noticeContentHash`: SHA-256 (hex) of that notice's exact text — the safe snapshot
 *     reference, verifiable against the immutable platform `consent_notice_versions` row.
 *
 * Existing consent rows are preserved untouched: the two new columns start NULL for them and
 * are deliberately NOT backfilled with the current notice. Those decisions were captured before
 * a versioned notice existed, so claiming they were shown a notice would fabricate evidence; the
 * next recorded decision populates the fields. Nothing is pre-granted (no DataSharing rows are
 * inserted).
 *
 * `CHK_patient_consents_notice_reference` keeps the pair all-or-nothing and pins the hash to
 * 64 lowercase hex characters. `CHK_patient_consents_type` is widened to admit DataSharing.
 *
 * Rollback limit: down() drops the two notice columns (losing notice attribution on every row)
 * and deletes `DataSharing` rows so the previous three-value check constraint can be restored.
 * Rows for Registration/Treatment/Marketing survive. Re-applying up() restores the schema but
 * cannot restore the dropped notice/DataSharing data.
 */
export class AddDataSharingPurposeAndNoticeCapture3000000000014 implements MigrationInterface {
  name = 'AddDataSharingPurposeAndNoticeCapture3000000000014';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE patient_consents ADD COLUMN "noticeVersion" character varying(40)`,
    );
    await queryRunner.query(
      `ALTER TABLE patient_consents ADD COLUMN "noticeContentHash" character varying(64)`,
    );
    await queryRunner.query(
      `ALTER TABLE patient_consents DROP CONSTRAINT "CHK_patient_consents_type"`,
    );
    await queryRunner.query(`
      ALTER TABLE patient_consents
        ADD CONSTRAINT "CHK_patient_consents_type"
        CHECK ("consentType" IN ('Registration', 'Treatment', 'Marketing', 'DataSharing'))
    `);
    await queryRunner.query(`
      ALTER TABLE patient_consents
        ADD CONSTRAINT "CHK_patient_consents_notice_reference"
        CHECK (
          ("noticeVersion" IS NULL AND "noticeContentHash" IS NULL)
          OR (
            "noticeVersion" IS NOT NULL
            AND length("noticeVersion") > 0
            AND "noticeContentHash" IS NOT NULL
            AND "noticeContentHash" ~ '^[0-9a-f]{64}$'
          )
        )
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE patient_consents DROP CONSTRAINT IF EXISTS "CHK_patient_consents_notice_reference"`,
    );
    await queryRunner.query(
      `ALTER TABLE patient_consents DROP CONSTRAINT "CHK_patient_consents_type"`,
    );
    await queryRunner.query(
      `DELETE FROM patient_consents WHERE "consentType" = 'DataSharing'`,
    );
    await queryRunner.query(`
      ALTER TABLE patient_consents
        ADD CONSTRAINT "CHK_patient_consents_type"
        CHECK ("consentType" IN ('Registration', 'Treatment', 'Marketing'))
    `);
    await queryRunner.query(
      `ALTER TABLE patient_consents DROP COLUMN "noticeContentHash"`,
    );
    await queryRunner.query(
      `ALTER TABLE patient_consents DROP COLUMN "noticeVersion"`,
    );
  }
}
