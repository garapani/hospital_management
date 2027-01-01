import {
  IsBoolean,
  IsIn,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import type { HsnSacCategory } from '../entities/hsn-sac-catalog.entity.js';

export class CreateHsnSacTaxRateDto {
  @ApiProperty({ type: String })
  @IsString()
  @IsNotEmpty()
  @MaxLength(20)
  code!: string;

  @ApiProperty({ type: String })
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  description!: string;

  @ApiProperty({ type: Number })
  @IsNumber()
  @Min(0)
  @Max(100)
  ratePercent!: number;

  @ApiProperty({ enum: ['HSN', 'SAC'] })
  @IsIn(['HSN', 'SAC'])
  category!: HsnSacCategory;

  // Optional for backward compatibility with the existing frontend/API: when omitted the
  // tenant override version is effective from today (India business date).
  @ApiProperty({ type: String, required: false, example: '2027-04-01' })
  @IsOptional()
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'effectiveFrom must be a date in YYYY-MM-DD format',
  })
  effectiveFrom?: string;
}

export class UpdateHsnSacTaxRateDto {
  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  description?: string;

  @ApiProperty({ type: Number, required: false })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  ratePercent?: number;

  @ApiProperty({ enum: ['HSN', 'SAC'], required: false })
  @IsOptional()
  @IsIn(['HSN', 'SAC'])
  category?: HsnSacCategory;

  @ApiProperty({ type: Boolean, required: false })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  // When ratePercent changes (or is supplied with effectiveFrom), a tenant override version is
  // created/updated effective from this date (default: today, India business date). Past-dated
  // versions are immutable.
  @ApiProperty({ type: String, required: false, example: '2027-04-01' })
  @IsOptional()
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'effectiveFrom must be a date in YYYY-MM-DD format',
  })
  effectiveFrom?: string;
}

export class GstSummaryQueryDto {
  @ApiProperty({
    type: String,
    required: false,
    description: 'Inclusive start date of the invoice date range (YYYY-MM-DD).',
  })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'from must be a date in YYYY-MM-DD format',
  })
  from?: string;

  @ApiProperty({
    type: String,
    required: false,
    description: 'Inclusive end date of the invoice date range (YYYY-MM-DD).',
  })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'to must be a date in YYYY-MM-DD format',
  })
  to?: string;
}
