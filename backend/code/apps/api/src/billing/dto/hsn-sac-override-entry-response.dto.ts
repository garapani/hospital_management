import { ApiProperty } from '@nestjs/swagger';
import type { HsnSacCategory } from '../entities/hsn-sac-catalog.entity.js';

/**
 * Legacy-compatible flat view of a tenant HSN/SAC rate override (the existing
 * `GET /billing/hsn-sac-rates` response shape, plus `effectiveFrom` for the version represented
 * by `ratePercent`). `ratePercent` is the override effective today, falling back to the latest
 * scheduled version when no version is effective yet.
 */
export class HsnSacOverrideEntryResponseDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  code!: string;

  @ApiProperty({ type: String })
  description!: string;

  @ApiProperty({ type: Number })
  ratePercent!: number;

  @ApiProperty({ enum: ['HSN', 'SAC'] })
  category!: HsnSacCategory;

  @ApiProperty({ type: Boolean })
  isActive!: boolean;

  @ApiProperty({ type: String, example: '2027-04-01' })
  effectiveFrom!: string;

  @ApiProperty({ type: String })
  createdAt!: string;

  @ApiProperty({ type: String })
  updatedAt!: string;
}
