import { Column, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';
import { AuditableEntity } from '../../database/auditable.entity.js';

export const GRIEVANCE_STATUSES = [
  'Open',
  'InProgress',
  'Resolved',
  'Rejected',
] as const;
export type GrievanceStatus = (typeof GRIEVANCE_STATUSES)[number];

/**
 * A DPDP Act 2023 grievance raised by (or for) a patient and recorded by staff — staff-mediated
 * intake, no patient-portal surface this round. Like `DataSubjectRequest`, rows are never deleted
 * and extend `AuditableEntity` so the generic audit trail is the immutable history.
 *
 * `resolvedBy`/`resolvedAt`/`resolution` are set together only on the terminal transition
 * (`Resolved`/`Rejected`) from the authenticated actor; the database enforces that shape with
 * `CHK_grievances_resolution_state`.
 */
@Entity('grievances')
@Index('IDX_grievances_patient', ['patientId'])
export class Grievance extends AuditableEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'uuid' })
  patientId!: string;

  @Column({ type: 'varchar', length: 200 })
  subject!: string;

  @Column({ type: 'text' })
  description!: string;

  @Column({ type: 'varchar', length: 20, default: 'Open' })
  status!: GrievanceStatus;

  /** Who raised the grievance (the patient or a representative), captured by staff. */
  @Column({ type: 'varchar', length: 150 })
  requesterName!: string;

  /** Optional relationship to the patient (e.g. Self, Spouse, Guardian). */
  @Column({ type: 'varchar', length: 50, nullable: true })
  requesterRelationship!: string | null;

  /** Optional follow-up contact for the requester (phone/email as given to staff). */
  @Column({ type: 'varchar', length: 150, nullable: true })
  requesterContact!: string | null;

  /** Outcome recorded when the grievance reaches Resolved or Rejected. */
  @Column({ type: 'text', nullable: true })
  resolution!: string | null;

  /** Staff actor who resolved the grievance (the authenticated principal, never client-supplied). */
  @Column({ type: 'varchar', nullable: true })
  resolvedBy!: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  resolvedAt!: Date | null;
}
