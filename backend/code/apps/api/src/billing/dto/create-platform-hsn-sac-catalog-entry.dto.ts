import {
  IsIn,
  IsNotEmpty,
  IsNumber,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import type { HsnSacCategory } from '../entities/hsn-sac-catalog.entity.js';

export class CreatePlatformHsnSacCatalogEntryDto {
  @ApiProperty({ type: String, example: '30049099' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(20)
  code!: string;

  @ApiProperty({ type: String, example: 'Medicaments' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  description!: string;

  @ApiProperty({ enum: ['HSN', 'SAC'] })
  @IsIn(['HSN', 'SAC'])
  category!: HsnSacCategory;

  @ApiProperty({ type: Number, minimum: 0, maximum: 100 })
  @IsNumber()
  @Min(0)
  @Max(100)
  ratePercent!: number;

  @ApiProperty({ type: String, example: '2027-04-01' })
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'effectiveFrom must be a date in YYYY-MM-DD format' })
  effectiveFrom!: string;
}
