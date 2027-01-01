import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Phase 8.1 — tenant-scoped HSN/SAC rate overrides with effective-dated versions.
 *
 * The legacy tenant table `hsn_sac_tax_rates` is the starting point. Every non-deleted legacy row
 * becomes an override entry plus one version effective from `1970-01-01` (the legacy model had no
 * effective date and its single rate applied at all times, so the epoch preserves every existing
 * lookup). The legacy table is RENAMED to `hsn_sac_tax_rates_legacy`, not dropped, and its rows
 * are left untouched: it is the rollback safety copy (down() renames it back) and retains any
 * soft-deleted legacy rows that are intentionally not migrated.
 *
 * Existing tenant rows are deliberately not promoted to the platform-global catalog (0108): one
 * tenant's negotiated rate must never silently become another tenant's rate. The global catalog
 * starts empty and is populated by the Super Admin through the global API. A tenant with a
 * migrated override keeps exactly its previous effective rate, because override precedence beats
 * the global catalog for the invoice date.
 *
 * Rollback limit: down() drops the two new tables (losing override entries/versions created after
 * this migration) and restores the original `hsn_sac_tax_rates` table with its pre-migration rows
 * intact. It does not need to restore data because this migration never removed any.
 */
export class CreateHsnSacOverrides3000000000013 implements MigrationInterface {
  name = 'CreateHsnSacOverrides3000000000013';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "hsn_sac_tax_rates" RENAME TO "hsn_sac_tax_rates_legacy"`);

    await queryRunner.query(`
      CREATE TABLE "hsn_sac_rate_overrides" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "code" character varying(20) NOT NULL,
        "description" character varying(255) NOT NULL,
        "category" character varying(10) NOT NULL,
        "isActive" boolean NOT NULL DEFAULT true,
        "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "createdBy" character varying,
        "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updatedBy" character varying,
        CONSTRAINT "PK_hsn_sac_rate_overrides_id" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_hsn_sac_rate_overrides_code" UNIQUE ("code"),
        CONSTRAINT "CHK_hsn_sac_rate_overrides_category" CHECK ("category" IN ('HSN', 'SAC'))
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "hsn_sac_rate_override_versions" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "overrideId" uuid NOT NULL,
        "ratePercent" numeric(5,2) NOT NULL DEFAULT 0,
        "effectiveFrom" date NOT NULL,
        "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "createdBy" character varying,
        "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updatedBy" character varying,
        CONSTRAINT "PK_hsn_sac_rate_override_versions_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_hsn_sac_rate_override_versions_override" FOREIGN KEY ("overrideId")
          REFERENCES "hsn_sac_rate_overrides" ("id") ON DELETE CASCADE,
        CONSTRAINT "UQ_hsn_sac_rate_override_versions_effective" UNIQUE ("overrideId", "effectiveFrom"),
        CONSTRAINT "CHK_hsn_sac_rate_override_versions_rate_percent"
          CHECK ("ratePercent" >= 0 AND "ratePercent" <= 100)
      )
    `);

    // One override per normalized legacy code. Legacy rows already store trimmed uppercase codes
    // through the service, but DISTINCT ON + ON CONFLICT keeps the migration deterministic even
    // for hand-inserted mixed-case duplicates.
    await queryRunner.query(`
      INSERT INTO "hsn_sac_rate_overrides"
        ("code", "description", "category", "isActive", "createdAt", "createdBy", "updatedAt", "updatedBy")
      SELECT DISTINCT ON (UPPER(TRIM(l."code")))
        UPPER(TRIM(l."code")),
        l."description",
        l."category",
        l."isActive",
        l."createdAt",
        COALESCE(l."createdBy", 'system'),
        l."updatedAt",
        l."updatedBy"
      FROM "hsn_sac_tax_rates_legacy" l
      WHERE l."deletedAt" IS NULL
      ORDER BY UPPER(TRIM(l."code")), l."createdAt" ASC, l."id" ASC
      ON CONFLICT ("code") DO NOTHING
    `);

    await queryRunner.query(`
      INSERT INTO "hsn_sac_rate_override_versions"
        ("overrideId", "ratePercent", "effectiveFrom", "createdAt", "createdBy", "updatedAt", "updatedBy")
      SELECT DISTINCT ON (o."id")
        o."id",
        l."ratePercent",
        DATE '1970-01-01',
        l."createdAt",
        COALESCE(l."createdBy", 'system'),
        l."updatedAt",
        l."updatedBy"
      FROM "hsn_sac_tax_rates_legacy" l
      JOIN "hsn_sac_rate_overrides" o ON o."code" = UPPER(TRIM(l."code"))
      WHERE l."deletedAt" IS NULL
      ORDER BY o."id", l."createdAt" ASC, l."id" ASC
      ON CONFLICT ("overrideId", "effectiveFrom") DO NOTHING
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "hsn_sac_rate_override_versions"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "hsn_sac_rate_overrides"`);
    await queryRunner.query(`ALTER TABLE "hsn_sac_tax_rates_legacy" RENAME TO "hsn_sac_tax_rates"`);
  }
}
