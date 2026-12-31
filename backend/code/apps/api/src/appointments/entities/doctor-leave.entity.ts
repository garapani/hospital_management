import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

@Entity('doctor_leaves')
export class DoctorLeave {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Index()
  @Column({ type: 'uuid' })
  doctorId!: string;

  /** YYYY-MM-DD */
  @Column({ type: 'date' })
  leaveDate!: string;

  /** Nullable 24-hour HH:MM — null means full-day leave */
  @Column({ type: 'varchar', length: 5, nullable: true })
  startTime!: string | null;

  /** Nullable 24-hour HH:MM — null means full-day leave */
  @Column({ type: 'varchar', length: 5, nullable: true })
  endTime!: string | null;

  @Column({ type: 'text', nullable: true })
  reason!: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt!: Date;
}
