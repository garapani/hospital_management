import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Phase 8.6 — DPDP retention-policy configuration and named breach contacts (tenant schema).
 *
 * Creates two tenant-scoped tables:
 *   - `retention_policies`: one admin-configured row per data category (Patients, Clinical,
 *     Billing, Lab, Radiology). No rows are seeded: an absent row means the category is
 *     unconfigured and disabled, and no statutory duration is baked in. Enabling a category
 *     requires a positive `retentionDays` (also enforced by CHECK constraints). Evaluation is
 *     dry-run/flagging only — this migration touches no patient/clinical/billing/lab/radiology
 *     row and no code path deletes them.
 *   - `breach_contacts`: one named contact per role (IncidentCommander, DPO, Legal) with a
 *     non-blank name and at least one of email/phone. No rows are seeded; unconfigured roles are
 *     reported as null slots.
 *
 * Both tables carry the standard audit columns (`AuditableEntity`) and are never soft-deleted;
 * changes are captured by the generic audit trail. Existing tables/data are untouched and
 * nothing is backfilled.
 *
 * Rollback limit: down() drops both tables, losing every configured retention policy, evaluation
 * history in their audit rows' source config, and breach contact recorded after this migration.
 * Patients, clinical, billing, lab and radiology data are untouched.
 */
export class CreateRetentionPolicyAndBreachContactTables3000000000017 implements MigrationInterface {
  name = 'CreateRetentionPolicyAndBreachContactTables3000000000017';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "retention_policies" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "category" character varying(40) NOT NULL,
        "enabled" boolean NOT NULL DEFAULT false,
        "retentionDays" integer,
        "notes" text,
        "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "createdBy" character varying,
        "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updatedBy" character varying,
        CONSTRAINT "PK_retention_policies_id" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_retention_policies_category" UNIQUE ("category"),
        CONSTRAINT "CHK_retention_policies_category"
          CHECK ("category" IN ('Patients', 'Clinical', 'Billing', 'Lab', 'Radiology')),
        CONSTRAINT "CHK_retention_policies_duration"
          CHECK ("retentionDays" IS NULL OR ("retentionDays" >= 1 AND "retentionDays" <= 36500)),
        CONSTRAINT "CHK_retention_policies_enabled_duration"
          CHECK (NOT "enabled" OR "retentionDays" IS NOT NULL),
        CONSTRAINT "CHK_retention_policies_notes_nonblank"
          CHECK ("notes" IS NULL OR length(btrim("notes")) > 0)
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "breach_contacts" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "role" character varying(30) NOT NULL,
        "name" character varying(150) NOT NULL,
        "email" character varying(254),
        "phone" character varying(40),
        "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "createdBy" character varying,
        "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updatedBy" character varying,
        CONSTRAINT "PK_breach_contacts_id" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_breach_contacts_role" UNIQUE ("role"),
        CONSTRAINT "CHK_breach_contacts_role"
          CHECK ("role" IN ('IncidentCommander', 'DPO', 'Legal')),
        CONSTRAINT "CHK_breach_contacts_nonempty"
          CHECK (
            length(btrim("name")) > 0
            AND ("email" IS NULL OR length(btrim("email")) > 0)
            AND ("phone" IS NULL OR length(btrim("phone")) > 0)
          ),
        CONSTRAINT "CHK_breach_contacts_contact_method"
          CHECK ("email" IS NOT NULL OR "phone" IS NOT NULL)
      )
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "breach_contacts"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "retention_policies"`);
  }
}
