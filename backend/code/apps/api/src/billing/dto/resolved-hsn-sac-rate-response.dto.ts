import { ApiProperty } from '@nestjs/swagger';

export class ResolvedHsnSacRateResponseDto {
  @ApiProperty({ type: String })
  code!: string;

  @ApiProperty({ type: Boolean, description: "False when this tenant's own HSN/SAC catalog has no effective rate for the code and date." })
  matched!: boolean;

  @ApiProperty({ type: Number, nullable: true })
  ratePercent!: number | null;

  @ApiProperty({ enum: ['tenant'], nullable: true, description: "Always 'tenant' when matched: the tenant's own catalog is the only invoicing source (global template entries are not used unless imported)." })
  source!: 'tenant' | null;

  @ApiProperty({ type: String, nullable: true, example: '2027-04-01' })
  effectiveFrom!: string | null;
}
