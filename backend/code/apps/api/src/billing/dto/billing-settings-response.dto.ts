import { ApiProperty } from '@nestjs/swagger';

export class BillingSettingsResponseDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  gstin!: string;

  @ApiProperty({ type: String })
  stateCode!: string;

  @ApiProperty({ type: String })
  hospitalLegalName!: string;

  @ApiProperty({
    type: Number,
    description:
      'Default GST rate applied to auto-captured invoice lines when the item has no HSN/SAC code or no matching effective catalog rate (0 = exempt).',
  })
  defaultTaxPercent!: number;

  @ApiProperty({ type: String, format: 'date-time' })
  createdAt!: string;

  @ApiProperty({ type: String, nullable: true })
  createdBy!: string | null;

  @ApiProperty({ type: String, format: 'date-time' })
  updatedAt!: string;

  @ApiProperty({ type: String, nullable: true })
  updatedBy!: string | null;

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  deletedAt!: string | null;
}
