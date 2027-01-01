import { Column, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';
import { AuditableEntity } from '../../database/auditable.entity.js';

/**
 * Named process owners for a DPDP personal-data breach, as required by the incident-response
 * runbook (Runbook.md §8). These are operational contacts configured by the tenant, not a
 * statutory default: an unconfigured role has no row and is returned as a null slot.
 */
export const BREACH_CONTACT_ROLES = [
  'IncidentCommander',
  'DPO',
  'Legal',
] as const;
export type BreachContactRole = (typeof BREACH_CONTACT_ROLES)[number];

/**
 * One current contact per role (unique `role`). Rows are never deleted: updating a contact
 * supersedes the previous values, which remain in the generic audit trail via `AuditableEntity`.
 */
@Entity('breach_contacts')
@Index('UQ_breach_contacts_role', ['role'], { unique: true })
export class BreachContact extends AuditableEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'varchar', length: 30 })
  role!: BreachContactRole;

  /** Full name of the named contact (trimmed, non-blank). */
  @Column({ type: 'varchar', length: 150 })
  name!: string;

  /** Reachable email; at least one of email/phone is required (enforced in service + DB). */
  @Column({ type: 'varchar', length: 254, nullable: true })
  email!: string | null;

  /** Reachable phone; at least one of email/phone is required (enforced in service + DB). */
  @Column({ type: 'varchar', length: 40, nullable: true })
  phone!: string | null;
}
