import { ApiProperty } from '@nestjs/swagger';

export class ResolvedHsnSacRateResponseDto {
  @ApiProperty({ type: String })
  code!: string;

  @ApiProperty({ type: Boolean, description: 'False when neither a tenant override nor the global catalog has an effective rate for the date.' })
  matched!: boolean;

  @ApiProperty({ type: Number, nullable: true })
  ratePercent!: number | null;

  @ApiProperty({ enum: ['tenant', 'global'], nullable: true, description: 'Which precedence layer supplied the rate.' })
  source!: 'tenant' | 'global' | null;

  @ApiProperty({ type: String, nullable: true, example: '2027-04-01' })
  effectiveFrom!: string | null;
}
