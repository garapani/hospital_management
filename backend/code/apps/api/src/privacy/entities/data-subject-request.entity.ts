import { Column, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';
import { AuditableEntity } from '../../database/auditable.entity.js';

export const DATA_SUBJECT_REQUEST_TYPES = ['Access', 'Correction'] as const;
export type DataSubjectRequestType =
  (typeof DATA_SUBJECT_REQUEST_TYPES)[number];

export const DATA_SUBJECT_REQUEST_STATUSES = [
  'Open',
  'InProgress',
  'Completed',
  'Rejected',
] as const;
export type DataSubjectRequestStatus =
  (typeof DATA_SUBJECT_REQUEST_STATUSES)[number];

/**
 * A DPDP Act 2023 data-principal request (access or correction) recorded by staff on the
 * patient's behalf — the portal stays staff-mediated this round, so there is no patient
 * self-service surface. Rows are never deleted and extend `AuditableEntity` (not
 * `SoftDeletableEntity`): the request record is the compliance evidence, and the generic audit
 * trail (plus the patient-table correction marker written on completion) is the immutable history.
 *
 * `requestType = 'Correction'` is the DPDP-request marker for a correction: completing one writes
 * an explicit `audit_records` marker against the patient (`tableName = 'patients'`,
 * `recordId = patientId`, diff field `dpdpRequestId`). Ordinary patient CRUD is untouched — the
 * actual demographic correction is still applied through `PATCH /patients/:id`, whose audit trail
 * and semantics do not change.
 *
 * `resolvedBy`/`resolvedAt`/`resolution` are set together only on the terminal transition
 * (`Completed`/`Rejected`) from the authenticated actor; the database enforces that all-or-nothing
 * shape with `CHK_data_subject_requests_resolution_state`.
 */
@Entity('data_subject_requests')
@Index('IDX_data_subject_requests_patient', ['patientId'])
export class DataSubjectRequest extends AuditableEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'uuid' })
  patientId!: string;

  @Column({ type: 'varchar', length: 20 })
  requestType!: DataSubjectRequestType;

  @Column({ type: 'varchar', length: 20, default: 'Open' })
  status!: DataSubjectRequestStatus;

  /** Who raised the request (the patient or a representative), captured by staff. */
  @Column({ type: 'varchar', length: 150 })
  requesterName!: string;

  /** Optional relationship to the patient (e.g. Self, Spouse, Guardian). */
  @Column({ type: 'varchar', length: 50, nullable: true })
  requesterRelationship!: string | null;

  /** Optional follow-up contact for the requester (phone/email as given to staff). */
  @Column({ type: 'varchar', length: 150, nullable: true })
  requesterContact!: string | null;

  /** Requested access scope, or the correction being requested. */
  @Column({ type: 'text' })
  description!: string;

  /** Outcome recorded when the request reaches Completed or Rejected. */
  @Column({ type: 'text', nullable: true })
  resolution!: string | null;

  /** Staff actor who resolved the request (the authenticated principal, never client-supplied). */
  @Column({ type: 'varchar', nullable: true })
  resolvedBy!: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  resolvedAt!: Date | null;
}
