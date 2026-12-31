import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';
import { AuditExcludeEntity } from '@hospital/audit-emitter';

export type AuditAction = 'create' | 'update' | 'delete' | 'read';

@Entity('audit_records')
@AuditExcludeEntity()
export class AuditRecord {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column()
  tableName!: string;

  @Column()
  recordId!: string;

  @Column({ type: 'varchar', length: 20 })
  action!: AuditAction;

  @Column({ type: 'varchar', nullable: true })
  changedByAccountId!: string | null;

  @Column({ type: 'varchar', nullable: true })
  correlationId!: string | null;

  @Column({ type: 'jsonb' })
  diff!: unknown;

  @Column({ type: 'timestamptz' })
  occurredAt!: Date;
}
