import { ApiProperty } from '@nestjs/swagger';

export class HsnSacTaxRatesHsnSacTaxRateResponseDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  code!: string;

  @ApiProperty({ type: String })
  description!: string;

  @ApiProperty({ type: Number })
  ratePercent!: number;

  @ApiProperty({ enum: ['HSN', 'SAC'] })
  category!: 'HSN' | 'SAC';

  @ApiProperty({ type: Boolean })
  isActive!: boolean;

  @ApiProperty({ type: String })
  effectiveFrom!: string;

  @ApiProperty({ type: String })
  createdAt!: string;

  @ApiProperty({ type: String })
  updatedAt!: string;
}
