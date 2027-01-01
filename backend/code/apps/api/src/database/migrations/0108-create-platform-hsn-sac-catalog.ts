import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Phase 8.1 — platform-global GST rate governance (public schema).
 *
 * `hsn_sac_catalog` holds the canonical HSN/SAC code metadata; `hsn_sac_rate_versions` holds the
 * effective-dated rate history (one row per effective date per code, never deleted). The global
 * catalog starts empty: existing tenant-scoped `hsn_sac_tax_rates` rows are migrated into each
 * tenant's own overrides (migration 0109), NOT promoted into the global catalog — one hospital's
 * negotiated rate must never silently become another hospital's tax rate.
 *
 * `hsn_sac_rate_audit_log` is the append-only audit trail for global catalog/version changes,
 * written explicitly by the service in the same transaction: the tenant outbox audit publisher
 * does not support public-schema writes.
 *
 * Tenant roles may SELECT the catalog and its versions (resolution runs inside the tenant-role
 * transaction with `search_path = tenant_x, public`), but never the audit log and never write.
 */
export class CreatePlatformHsnSacCatalog4000000000002 implements MigrationInterface {
  name = 'CreatePlatformHsnSacCatalog4000000000002';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "hsn_sac_catalog" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "code" character varying(20) NOT NULL,
        "description" character varying(255) NOT NULL,
        "category" character varying(10) NOT NULL,
        "isActive" boolean NOT NULL DEFAULT true,
        "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "createdBy" character varying,
        "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updatedBy" character varying,
        CONSTRAINT "PK_hsn_sac_catalog_id" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_hsn_sac_catalog_code" UNIQUE ("code"),
        CONSTRAINT "CHK_hsn_sac_catalog_category" CHECK ("category" IN ('HSN', 'SAC'))
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "hsn_sac_rate_versions" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "catalogId" uuid NOT NULL,
        "ratePercent" numeric(5,2) NOT NULL DEFAULT 0,
        "effectiveFrom" date NOT NULL,
        "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "createdBy" character varying,
        "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updatedBy" character varying,
        CONSTRAINT "PK_hsn_sac_rate_versions_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_hsn_sac_rate_versions_catalog" FOREIGN KEY ("catalogId")
          REFERENCES "hsn_sac_catalog" ("id") ON DELETE CASCADE,
        CONSTRAINT "UQ_hsn_sac_rate_versions_catalog_effective" UNIQUE ("catalogId", "effectiveFrom"),
        CONSTRAINT "CHK_hsn_sac_rate_versions_rate_percent"
          CHECK ("ratePercent" >= 0 AND "ratePercent" <= 100)
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "hsn_sac_rate_audit_log" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "catalogId" uuid NOT NULL,
        "versionId" uuid,
        "action" character varying(40) NOT NULL,
        "actorAccountId" character varying,
        "correlationId" character varying,
        "before" jsonb,
        "after" jsonb,
        "occurredAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT clock_timestamp(),
        CONSTRAINT "PK_hsn_sac_rate_audit_log_id" PRIMARY KEY ("id")
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "IDX_hsn_sac_rate_audit_log_catalog" ON "hsn_sac_rate_audit_log" ("catalogId", "occurredAt")`,
    );

    // Read-only access for every tenant role: resolution reads the global catalog inside the
    // tenant-role transaction. Audit rows stay unreadable to tenants (the global history endpoint
    // reads them via the platform connection).
    await queryRunner.query(
      `GRANT SELECT ON TABLE "hsn_sac_catalog", "hsn_sac_rate_versions" TO PUBLIC`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "hsn_sac_rate_audit_log"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "hsn_sac_rate_versions"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "hsn_sac_catalog"`);
  }
}
