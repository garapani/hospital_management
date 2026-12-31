import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateDoctorSchedulesAndLeaves3000000000010 implements MigrationInterface {
  name = 'CreateDoctorSchedulesAndLeaves3000000000010';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE doctor_schedules (
        id uuid DEFAULT uuid_generate_v4() NOT NULL,
        "doctorId" uuid NOT NULL,
        "dayOfWeek" smallint NOT NULL,
        "startTime" character varying(5) NOT NULL,
        "endTime" character varying(5) NOT NULL,
        "slotDurationMinutes" integer DEFAULT 30 NOT NULL,
        "isActive" boolean DEFAULT true NOT NULL,
        "createdAt" timestamp with time zone DEFAULT now() NOT NULL,
        "updatedAt" timestamp with time zone DEFAULT now() NOT NULL,
        CONSTRAINT doctor_schedules_pkey PRIMARY KEY (id),
        CONSTRAINT chk_doctor_schedules_day_of_week CHECK ("dayOfWeek" BETWEEN 0 AND 6),
        CONSTRAINT chk_doctor_schedules_slot_duration CHECK ("slotDurationMinutes" >= 5)
      )
    `);
    await queryRunner.query(`CREATE INDEX "IDX_doctor_schedules_doctor_id" ON doctor_schedules ("doctorId")`);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_doctor_schedules_doctor_day_start" ON doctor_schedules ("doctorId", "dayOfWeek", "startTime")`,
    );

    await queryRunner.query(`
      CREATE TABLE doctor_leaves (
        id uuid DEFAULT uuid_generate_v4() NOT NULL,
        "doctorId" uuid NOT NULL,
        "leaveDate" date NOT NULL,
        "startTime" character varying(5),
        "endTime" character varying(5),
        reason text,
        "createdAt" timestamp with time zone DEFAULT now() NOT NULL,
        "updatedAt" timestamp with time zone DEFAULT now() NOT NULL,
        CONSTRAINT doctor_leaves_pkey PRIMARY KEY (id)
      )
    `);
    await queryRunner.query(`CREATE INDEX "IDX_doctor_leaves_doctor_id" ON doctor_leaves ("doctorId")`);
    await queryRunner.query(`CREATE INDEX "IDX_doctor_leaves_doctor_date" ON doctor_leaves ("doctorId", "leaveDate")`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS doctor_leaves`);
    await queryRunner.query(`DROP TABLE IF EXISTS doctor_schedules`);
  }
}
