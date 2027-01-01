import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';
import { AuditExcludeEntity } from '@hospital/audit-emitter';
import { AuditableEntity } from '../../database/auditable.entity.js';
import { numericTransformer } from './numeric.transformer.js';
import { dateOnlyTransformer } from '../gst-date.util.js';

/**
 * One effective-dated rate version for a platform-global HSN/SAC catalog code (public schema).
 * A version is the effective rate from its `effectiveFrom` date (inclusive) until the next
 * version's `effectiveFrom`; rows are never deleted, and versions whose effective date has
 * passed are immutable history.
 */
@Entity('hsn_sac_rate_versions')
@AuditExcludeEntity()
export class HsnSacRateVersion extends AuditableEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'uuid' })
  catalogId!: string;

  @Column({ type: 'numeric', precision: 5, scale: 2, default: 0, transformer: numericTransformer })
  ratePercent!: number;

  /** YYYY-MM-DD (inclusive first day the rate applies). */
  @Column({ type: 'date', transformer: dateOnlyTransformer })
  effectiveFrom!: string;
}
