import { ApiProperty } from '@nestjs/swagger';

export class AuditAuditRecordListResponseDtoDataItemDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  tableName!: string;

  @ApiProperty({ type: String })
  recordId!: string;

  @ApiProperty({ enum: ['create', 'update', 'delete', 'read'] })
  action!: 'create' | 'update' | 'delete' | 'read';

  @ApiProperty({ type: String, nullable: true })
  changedByAccountId!: string;

  @ApiProperty({ type: String, nullable: true })
  correlationId!: string;

  @ApiProperty({ type: String })
  diff!: string;

  @ApiProperty({ type: String })
  occurredAt!: string;
}

export class AuditAuditRecordListResponseDtoMetaDto {
  @ApiProperty({ type: Number })
  total!: number;

  @ApiProperty({ type: Number })
  page!: number;

  @ApiProperty({ type: Number })
  limit!: number;

  @ApiProperty({ type: Number })
  totalPages!: number;
}

export class AuditAuditRecordListResponseDto {
  @ApiProperty({ type: () => [AuditAuditRecordListResponseDtoDataItemDto] })
  data!: AuditAuditRecordListResponseDtoDataItemDto[];

  @ApiProperty({ type: () => AuditAuditRecordListResponseDtoMetaDto })
  meta!: AuditAuditRecordListResponseDtoMetaDto;
}
