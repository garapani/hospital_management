import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * DPDP Act 2023 consent capture — the India compliance roadmap's highest-priority open gap.
 * One row per patient and purpose records the current decision plus when it was granted and
 * (if applicable) withdrawn. Rows are never deleted; withdrawal changes state and the generic
 * audit trail retains the history. No defaults grant consent, and Marketing is stored the same
 * way as the other purposes but is expected to be explicitly opt-in at capture time.
 *
 * The unique index makes the state model one-row-per-purpose rather than an append-only log; the
 * audit trail (already blanket-enabled for auditable entities) is the immutable history.
 */
export class CreatePatientConsents3000000000012 implements MigrationInterface {
  name = 'CreatePatientConsents3000000000012';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE patient_consents (
          id uuid DEFAULT gen_random_uuid() NOT NULL PRIMARY KEY,
          "patientId" uuid NOT NULL,
          "consentType" character varying(20) NOT NULL,
          granted boolean DEFAULT false NOT NULL,
          "grantedAt" timestamp with time zone,
          "withdrawnAt" timestamp with time zone,
          "createdAt" timestamp with time zone DEFAULT now() NOT NULL,
          "createdBy" character varying,
          "updatedAt" timestamp with time zone DEFAULT now() NOT NULL,
          "updatedBy" character varying,
          CONSTRAINT "FK_patient_consents_patient"
            FOREIGN KEY ("patientId") REFERENCES patients(id) ON DELETE CASCADE,
          CONSTRAINT "CHK_patient_consents_type"
            CHECK ("consentType" IN ('Registration', 'Treatment', 'Marketing')),
          CONSTRAINT "CHK_patient_consents_granted_state"
            CHECK (granted = false OR ("grantedAt" IS NOT NULL AND "withdrawnAt" IS NULL))
      )
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_patient_consents_patient_type" ON patient_consents ("patientId", "consentType")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE patient_consents`);
  }
}
