import { ApiProperty } from '@nestjs/swagger';
import type { HsnSacCategory } from '../entities/hsn-sac-catalog.entity.js';

/**
 * One active entry in the platform-global HSN/SAC template library as seen by a tenant. It is
 * advisory reference data: nothing here applies to an invoice until the tenant imports the code
 * into its own catalog.
 */
export class HsnSacTemplateEntryResponseDto {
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

  @ApiProperty({
    type: Number,
    nullable: true,
    description:
      'Template rate effective on the requested date; null when no version is effective yet.',
  })
  effectiveRatePercent!: number | null;

  @ApiProperty({ type: String, nullable: true, example: '2027-04-01' })
  effectiveFrom!: string | null;
}
