import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateHsnSacTaxRates3000000000011 implements MigrationInterface {
  name = 'CreateHsnSacTaxRates3000000000011';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "hsn_sac_tax_rates" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "code" character varying(20) NOT NULL,
        "description" character varying(255) NOT NULL,
        "ratePercent" numeric(5,2) NOT NULL DEFAULT 0,
        "category" character varying(10) NOT NULL,
        "isActive" boolean NOT NULL DEFAULT true,
        "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "createdBy" character varying NOT NULL,
        "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updatedBy" character varying,
        "deletedAt" TIMESTAMP WITH TIME ZONE,
        "deletedBy" character varying,
        CONSTRAINT "PK_hsn_sac_tax_rates_id" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_hsn_sac_tax_rates_code" UNIQUE ("code"),
        CONSTRAINT "CHK_hsn_sac_tax_rates_category" CHECK ("category" IN ('HSN', 'SAC')),
        CONSTRAINT "CHK_hsn_sac_tax_rates_rate_percent" CHECK ("ratePercent" >= 0 AND "ratePercent" <= 100)
      )
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "hsn_sac_tax_rates"`);
  }
}
