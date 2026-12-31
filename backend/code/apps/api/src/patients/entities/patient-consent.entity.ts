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

  @ManyToOne('Patient', (patient: Patient) => patient.consents, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'patientId' })
  patient!: Patient;
}
