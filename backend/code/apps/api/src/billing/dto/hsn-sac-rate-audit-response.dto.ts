import { ApiProperty } from '@nestjs/swagger';

export class HsnSacRateAuditResponseDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String, example: 'version.create' })
  action!: string;

  @ApiProperty({ type: String, nullable: true })
  versionId!: string | null;

  @ApiProperty({ type: String, nullable: true })
  actorAccountId!: string | null;

  @ApiProperty({ type: String, nullable: true })
  correlationId!: string | null;

  @ApiProperty({ type: Object, nullable: true })
  before!: unknown;

  @ApiProperty({ type: Object, nullable: true })
  after!: unknown;

  @ApiProperty({ type: String })
  occurredAt!: string;
}
