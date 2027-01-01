import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';
import { AuditExcludeEntity } from '@hospital/audit-emitter';

/**
 * Append-only audit trail for platform-global HSN/SAC catalog changes (public schema). Written
 * explicitly by `HsnSacCatalogService` in the same transaction as the catalog/version change —
 * the generic tenant outbox `AuditSubscriber` deliberately does not write platform-schema rows.
 * No foreign keys: this trail must remain intact even if a catalog row were ever cleaned up.
 */
@Entity('hsn_sac_rate_audit_log')
@AuditExcludeEntity()
export class HsnSacRateAudit {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'uuid' })
  catalogId!: string;

  @Column({ type: 'uuid', nullable: true })
  versionId!: string | null;

  @Column({ type: 'varchar', length: 40 })
  action!: string;

  @Column({ type: 'varchar', nullable: true })
  actorAccountId!: string | null;

  @Column({ type: 'varchar', nullable: true })
  correlationId!: string | null;

  @Column({ type: 'jsonb', nullable: true })
  before!: unknown;

  @Column({ type: 'jsonb', nullable: true })
  after!: unknown;

  @CreateDateColumn({ type: 'timestamptz', name: 'occurredAt' })
  occurredAt!: Date;
}
