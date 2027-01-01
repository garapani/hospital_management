import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';
import { AuditExcludeEntity } from '@hospital/audit-emitter';
import { AuditableEntity } from '../../database/auditable.entity.js';
import { numericTransformer } from './numeric.transformer.js';
import { dateOnlyTransformer } from '../gst-date.util.js';

/**
 * One effective-dated tenant override rate version (tenant schema). The tenant override wins over
 * the platform-global catalog for the invoice date when it is active and has a version with
 * `effectiveFrom <= invoiceDate`; otherwise the global effective rate applies, otherwise there is
 * no catalog match.
 */
@Entity('hsn_sac_rate_override_versions')
@AuditExcludeEntity()
export class HsnSacRateOverrideVersion extends AuditableEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'uuid' })
  overrideId!: string;

  @Column({ type: 'numeric', precision: 5, scale: 2, default: 0, transformer: numericTransformer })
  ratePercent!: number;

  /** YYYY-MM-DD (inclusive first day the override rate applies). */
  @Column({ type: 'date', transformer: dateOnlyTransformer })
  effectiveFrom!: string;
}
