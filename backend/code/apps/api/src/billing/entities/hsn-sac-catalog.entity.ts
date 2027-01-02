import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';
import { AuditExcludeEntity } from '@hospital/audit-emitter';
import { AuditableEntity } from '../../database/auditable.entity.js';

export type HsnSacCategory = 'HSN' | 'SAC';

/**
 * Platform-global HSN/SAC template library identity (public schema, editable only by Super
 * Admin). Advisory reference data only: tenants explicitly import a template into their own
 * catalog before it applies to invoices (Tech Lead decision 2027-01-02). Rates live in
 * effective-dated `hsn_sac_rate_versions` rows; this row only carries the code, description,
 * category and active flag. Never holds tenant-specific data — each tenant's own catalog lives in
 * its schema's `hsn_sac_rate_overrides` table.
 */
@Entity('hsn_sac_catalog')
// Global catalogue changes are audited explicitly into `hsn_sac_rate_audit_log`; the generic
// tenant outbox audit pipeline cannot write to it (its publisher only supports tenant schemas).
@AuditExcludeEntity()
export class HsnSacCatalog extends AuditableEntity {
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
