import { ApiProperty } from '@nestjs/swagger';
import type { HsnSacCategory } from '../entities/hsn-sac-catalog.entity.js';

export class HsnSacCatalogEntryResponseDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  code!: string;

  @ApiProperty({ type: String })
  description!: string;

  @ApiProperty({ enum: ['HSN', 'SAC'] })
  category!: HsnSacCategory;

  @ApiProperty({ type: Boolean })
  isActive!: boolean;

  @ApiProperty({ type: Number, nullable: true, description: 'Effective rate for effectiveOn (default today, India date), or null when no version is effective yet.' })
  effectiveRatePercent!: number | null;

  @ApiProperty({ type: String, nullable: true, description: 'effectiveFrom of the version behind effectiveRatePercent.' })
  effectiveFrom!: string | null;

  @ApiProperty({ type: String })
  createdAt!: string;

  @ApiProperty({ type: String })
  updatedAt!: string;
}
