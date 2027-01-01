import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { AuditableEntity } from '../../database/auditable.entity.js';
import type { Patient } from './patient.entity.js';

export const PATIENT_CONSENT_TYPES = [
  'Registration',
  'Treatment',
  'Marketing',
  'DataSharing',
] as const;
export type PatientConsentType = (typeof PATIENT_CONSENT_TYPES)[number];

/**
 * One current-state row per patient and purpose. Rows are never deleted: a withdrawal flips
 * `granted` and records `withdrawnAt`; previous decisions remain in the generic audit trail.
 * This is deliberately not a soft-deletable entity — deleting a consent would erase the evidence
 * that consent was ever granted, which is the opposite of what a DPDP consent record is for.
 */
@Entity('patient_consents')
@Index('UQ_patient_consents_patient_type', ['patientId', 'consentType'], {
  unique: true,
})
export class PatientConsent extends AuditableEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'uuid' })
  patientId!: string;

  @Column({ type: 'varchar', length: 20 })
  consentType!: PatientConsentType;

  @Column({ type: 'boolean', default: false })
  granted!: boolean;

  @Column({ type: 'timestamptz', nullable: true })
  grantedAt!: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  withdrawnAt!: Date | null;

  /**
   * Version of the consent notice shown for the latest decision on this purpose, plus a SHA-256
   * hash of its exact text (the "safe snapshot reference"): the notice lives in the platform
   * `consent_notice_versions` table, and the version + hash let a reader prove which wording was
   * presented without duplicating the full notice on every patient row. Both are nullable only
   * for rows captured before versioned notices existed — those are never backfilled (we cannot
   * truthfully claim a notice was shown); the next recorded decision populates them.
   */
  @Column({ type: 'varchar', length: 40, nullable: true })
  noticeVersion!: string | null;

  @Column({ type: 'varchar', length: 64, nullable: true })
  noticeContentHash!: string | null;

  @ManyToOne('Patient', (patient: Patient) => patient.consents, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'patientId' })
  patient!: Patient;
}
