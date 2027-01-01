import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Phase 8.5 — DPDP data-principal requests and grievance intake (tenant schema).
 *
 * Creates two tenant-scoped, never-deleted intake tables linked to the tenant's `patients` row:
 *   - `data_subject_requests`: access/correction requests with lifecycle
 *     Open -> InProgress -> Completed/Rejected;
 *   - `grievances`: grievances with lifecycle Open -> InProgress -> Resolved/Rejected.
 *
 * Both carry the requester's details, a description, an optional resolution, the resolving
 * staff actor/timestamp, and audit columns. CHECK constraints pin the status/type enums and the
 * all-or-nothing terminal resolution shape (terminal status requires a non-blank `resolution`,
 * `resolvedBy`, and `resolvedAt`; non-terminal status forbids all three). The patient foreign
 * key is `ON DELETE RESTRICT` — unlike consent rows it does not cascade, so a stray hard delete
 * of a patient can never silently destroy the request/grievance evidence. Patients are soft
 * deleted in this system, so ordinary patient deactivation is unaffected.
 *
 * The generic audit trail is enabled by the entity base class (`AuditableEntity`) plus the
 * application-layer patient-table marker written when a Correction request completes; no audit
 * rows are created by this migration. Existing tables/data are untouched and nothing is
 * backfilled.
 *
 * Rollback limit: down() drops both tables, losing every data-subject request and grievance
 * recorded after this migration. No other table (patients, clinical, billing) is touched.
 */
export class CreatePrivacyRequestTables3000000000016 implements MigrationInterface {
  name = 'CreatePrivacyRequestTables3000000000016';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "data_subject_requests" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "patientId" uuid NOT NULL,
        "requestType" character varying(20) NOT NULL,
        "status" character varying(20) NOT NULL DEFAULT 'Open',
        "requesterName" character varying(150) NOT NULL,
        "requesterRelationship" character varying(50),
        "requesterContact" character varying(150),
        "description" text NOT NULL,
        "resolution" text,
        "resolvedBy" character varying,
        "resolvedAt" TIMESTAMP WITH TIME ZONE,
        "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "createdBy" character varying,
        "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updatedBy" character varying,
        CONSTRAINT "PK_data_subject_requests_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_data_subject_requests_patient"
          FOREIGN KEY ("patientId") REFERENCES patients(id) ON DELETE RESTRICT,
        CONSTRAINT "CHK_data_subject_requests_type"
          CHECK ("requestType" IN ('Access', 'Correction')),
        CONSTRAINT "CHK_data_subject_requests_status"
          CHECK ("status" IN ('Open', 'InProgress', 'Completed', 'Rejected')),
        CONSTRAINT "CHK_data_subject_requests_nonempty"
          CHECK (
            length(btrim("requesterName")) > 0
            AND length(btrim("description")) > 0
          ),
        CONSTRAINT "CHK_data_subject_requests_resolution_state"
          CHECK (
            (
              "status" IN ('Completed', 'Rejected')
              AND "resolution" IS NOT NULL
              AND length(btrim("resolution")) > 0
              AND "resolvedBy" IS NOT NULL
              AND length(btrim("resolvedBy")) > 0
              AND "resolvedAt" IS NOT NULL
            )
            OR (
              "status" IN ('Open', 'InProgress')
              AND "resolution" IS NULL
              AND "resolvedBy" IS NULL
              AND "resolvedAt" IS NULL
            )
          )
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "IDX_data_subject_requests_patient" ON "data_subject_requests" ("patientId")`,
    );

    await queryRunner.query(`
      CREATE TABLE "grievances" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "patientId" uuid NOT NULL,
        "subject" character varying(200) NOT NULL,
        "description" text NOT NULL,
        "status" character varying(20) NOT NULL DEFAULT 'Open',
        "requesterName" character varying(150) NOT NULL,
        "requesterRelationship" character varying(50),
        "requesterContact" character varying(150),
        "resolution" text,
        "resolvedBy" character varying,
        "resolvedAt" TIMESTAMP WITH TIME ZONE,
        "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "createdBy" character varying,
        "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updatedBy" character varying,
        CONSTRAINT "PK_grievances_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_grievances_patient"
          FOREIGN KEY ("patientId") REFERENCES patients(id) ON DELETE RESTRICT,
        CONSTRAINT "CHK_grievances_status"
          CHECK ("status" IN ('Open', 'InProgress', 'Resolved', 'Rejected')),
        CONSTRAINT "CHK_grievances_nonempty"
          CHECK (
            length(btrim("subject")) > 0
            AND length(btrim("description")) > 0
            AND length(btrim("requesterName")) > 0
          ),
        CONSTRAINT "CHK_grievances_resolution_state"
          CHECK (
            (
              "status" IN ('Resolved', 'Rejected')
              AND "resolution" IS NOT NULL
              AND length(btrim("resolution")) > 0
              AND "resolvedBy" IS NOT NULL
              AND length(btrim("resolvedBy")) > 0
              AND "resolvedAt" IS NOT NULL
            )
            OR (
              "status" IN ('Open', 'InProgress')
              AND "resolution" IS NULL
              AND "resolvedBy" IS NULL
              AND "resolvedAt" IS NULL
            )
          )
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "IDX_grievances_patient" ON "grievances" ("patientId")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "grievances"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "data_subject_requests"`);
  }
}
