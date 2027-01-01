import { Column, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';
import { AuditableEntity } from '../../database/auditable.entity.js';

/**
 * Technical data categories the retention-policy configuration/evaluation can cover. These are
 * evaluation buckets mapped to existing tenant tables (see `retention.service.ts`), not statutory
 * durations: every duration and the enabled state are tenant-admin settings and start disabled.
 */
export const RETENTION_CATEGORIES = [
  'Patients',
  'Clinical',
  'Billing',
  'Lab',
  'Radiology',
] as const;
export type RetentionCategory = (typeof RETENTION_CATEGORIES)[number];

/** Technical sanity bound only; the actual duration is always the tenant's admin setting. */
export const MAX_RETENTION_DAYS = 36500;
export const MAX_RETENTION_NOTES_LENGTH = 500;

/**
 * Tenant-level DPDP retention policy for one data category (Phase 8.6). A missing row means the
 * category is unconfigured and disabled; there is no seeded default and no statutory duration
 * baked into the platform. Enabling a category requires an admin to supply `retentionDays`.
 *
 * This round is evaluation/flagging only: no code path deletes PHI, clinical or billing records
 * and this entity has no delete API. Extends `AuditableEntity` (never soft-deleted) so the
 * generic audit trail retains the policy's change history.
 */
@Entity('retention_policies')
@Index('UQ_retention_policies_category', ['category'], { unique: true })
export class RetentionPolicy extends AuditableEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'varchar', length: 40 })
  category!: RetentionCategory;

  @Column({ type: 'boolean', default: false })
  enabled!: boolean;

  /** Tenant-chosen retention window in days; null while unconfigured or when disabled unset. */
  @Column({ type: 'integer', nullable: true })
  retentionDays!: number | null;

  /** Free-text note documenting the tenant's chosen policy basis (not a statutory default). */
  @Column({ type: 'text', nullable: true })
  notes!: string | null;
}
