import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Phase 8.4 — versioned DPDP consent notice text (platform/public schema).
 *
 * `consent_notice_versions` is the append-only notice history: each row is one published
 * version with its full text and an effective timestamp. The current notice is the row with the
 * greatest `effectiveFrom <= now()`. A wording update inserts a new version; existing rows are
 * never edited. The initial `v1` row is a baseline operational notice — legal counsel should
 * confirm the final wording before production (recorded in Runbook §8), and any change ships as
 * a new version rather than editing v1.
 *
 * Tenant roles get SELECT only (notice lookup runs inside the tenant-role transaction, just
 * like the GST catalog); they can neither write nor delete notice versions. The table is
 * `@AuditExcludeEntity()` in code because the generic tenant audit publisher cannot write
 * public-schema rows. No tenant data lives here.
 *
 * Rollback: down() drops the table, including all notice versions (consent rows keep their
 * recorded version/hash strings but can no longer resolve them).
 */
export class CreateConsentNoticeVersions4000000000003 implements MigrationInterface {
  name = 'CreateConsentNoticeVersions4000000000003';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "consent_notice_versions" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "version" character varying(40) NOT NULL,
        "title" character varying(255) NOT NULL,
        "body" text NOT NULL,
        "effectiveFrom" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "createdBy" character varying,
        CONSTRAINT "PK_consent_notice_versions_id" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_consent_notice_versions_version" UNIQUE ("version"),
        CONSTRAINT "CHK_consent_notice_versions_nonempty"
          CHECK (length(btrim("version")) > 0 AND length(btrim("title")) > 0 AND length(btrim("body")) > 0)
      )
    `);

    await queryRunner.query(
      `
      INSERT INTO "consent_notice_versions"
        ("version", "title", "body", "effectiveFrom", "createdBy")
      VALUES ('v1', $1, $2, now(), 'migration:0111')
      `,
      [
        'Patient Privacy and Consent Notice',
        [
          'Your personal data (identity, contact, health and billing information) is collected and processed by this hospital to register you as a patient and to provide treatment and related healthcare services.',
          '',
          'We will use your contact details to send you marketing or promotional communications only if you explicitly opt in to the Marketing purpose. We will share your personal data with third parties (for example insurers, external laboratories or service providers) only if you explicitly opt in to the DataSharing purpose, or where the law requires it.',
          '',
          'Registration and Treatment consent is captured for providing care. You may decline or withdraw consent for any purpose at any time by informing hospital staff. Declining Marketing or DataSharing consent will not affect your access to treatment.',
          '',
          'You can ask to access or correct your personal data, or raise a grievance, by contacting hospital staff. This notice is versioned; the version shown to you when you make a consent decision is recorded with that decision.',
        ].join('\n'),
      ],
    );

    // Read-only access for every tenant role: current-notice lookup happens inside the
    // tenant-role transaction. Nothing is writable by tenants.
    await queryRunner.query(
      `GRANT SELECT ON TABLE "consent_notice_versions" TO PUBLIC`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "consent_notice_versions"`);
  }
}
