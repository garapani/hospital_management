import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Phase 8.2 — per-item HSN/SAC code on billable Lab/Radiology/Pharmacy catalog items (tenant schema).
 *
 * Adds a nullable `hsnSacCode` varchar(20) to `lab_tests`, `radiology_imaging_items` and
 * `inventory_items`. The code is set through each catalog's existing create/update API and is
 * resolved at charge-capture against the effective HSN/SAC catalog for the invoice date (tenant
 * override → platform-global → `billing_settings.defaultTaxPercent` fallback). Existing items start
 * with NULL — nothing is backfilled or guessed, so they keep the default-tax fallback until an
 * admin assigns a code.
 *
 * Rollback limit: down() drops the three columns, losing every per-item HSN/SAC code assigned
 * after this migration. No other catalog data is touched.
 */
export class AddHsnSacCodeToCatalogItems3000000000015 implements MigrationInterface {
  name = 'AddHsnSacCodeToCatalogItems3000000000015';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "lab_tests" ADD COLUMN "hsnSacCode" character varying(20)`,
    );
    await queryRunner.query(
      `ALTER TABLE "radiology_imaging_items" ADD COLUMN "hsnSacCode" character varying(20)`,
    );
    await queryRunner.query(
      `ALTER TABLE "inventory_items" ADD COLUMN "hsnSacCode" character varying(20)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "inventory_items" DROP COLUMN "hsnSacCode"`,
    );
    await queryRunner.query(
      `ALTER TABLE "radiology_imaging_items" DROP COLUMN "hsnSacCode"`,
    );
    await queryRunner.query(
      `ALTER TABLE "lab_tests" DROP COLUMN "hsnSacCode"`,
    );
  }
}
