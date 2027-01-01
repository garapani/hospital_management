import { ApiProperty } from '@nestjs/swagger';

/** Shape of a tenant `audit_records` row written for override changes. */
export class HsnSacAuditRecordResponseDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  tableName!: string;

  @ApiProperty({ type: String })
  recordId!: string;

  @ApiProperty({ enum: ['create', 'update', 'delete', 'read'] })
  action!: string;

  @ApiProperty({ type: String, nullable: true })
  changedByAccountId!: string | null;

  @ApiProperty({ type: String, nullable: true })
  correlationId!: string | null;

  @ApiProperty({ type: Object })
  diff!: unknown;

  @ApiProperty({ type: String })
  occurredAt!: string;
}
