import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';
import { AuditExcludeEntity } from '@hospital/audit-emitter';
import { AuditableEntity } from '../../database/auditable.entity.js';
import type { HsnSacCategory } from './hsn-sac-catalog.entity.js';

/**
 * Tenant-owned HSN/SAC catalog entry identity (lives in each tenant's schema). This is the only
 * catalog consulted when invoicing: when a tenant has no active entry/effective version for a
 * code, there is no catalog match (the platform-global template library is not used implicitly —
 * a tenant must explicitly import a template into this catalog first). The effective-dated rates
 * themselves live in `hsn_sac_rate_override_versions` rows; this row carries the tenant's own code
 * metadata and active flag. Table names keep the legacy `override` vocabulary for backward
 * compatibility. Created by migrating the legacy `hsn_sac_tax_rates` rows into this catalog so no
 * existing tenant rate silently became global.
 */
@Entity('hsn_sac_rate_overrides')
// Override writes are audited explicitly into the tenant's `audit_records` in the same
// transaction (the generic AuditSubscriber would only enqueue an async outbox row).
@AuditExcludeEntity()
export class HsnSacRateOverride extends AuditableEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'varchar', length: 20, unique: true })
  code!: string;

  @Column({ type: 'varchar', length: 255 })
  description!: string;

  @Column({ type: 'varchar', length: 10 })
  category!: HsnSacCategory;

  @Column({ type: 'boolean', default: true })
  isActive!: boolean;
}
