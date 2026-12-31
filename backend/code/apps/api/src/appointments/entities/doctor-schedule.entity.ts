import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

@Entity('doctor_schedules')
@Index('UQ_doctor_schedules_doctor_day_start', ['doctorId', 'dayOfWeek', 'startTime'], { unique: true })
export class DoctorSchedule {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Index()
  @Column({ type: 'uuid' })
  doctorId!: string;

  /** 0 = Sunday .. 6 = Saturday */
  @Column({ type: 'smallint' })
  dayOfWeek!: number;

  /** 24-hour HH:MM */
  @Column({ type: 'varchar', length: 5 })
  startTime!: string;

  /** 24-hour HH:MM */
  @Column({ type: 'varchar', length: 5 })
  endTime!: string;

  @Column({ type: 'integer', default: 30 })
  slotDurationMinutes!: number;

  @Column({ type: 'boolean', default: true })
  isActive!: boolean;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt!: Date;
}
