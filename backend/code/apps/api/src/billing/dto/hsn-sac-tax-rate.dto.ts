import {
  IsBoolean,
  IsIn,
  IsISO8601,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import type { HsnSacCategory } from '../entities/hsn-sac-tax-rate.entity.js';

export class CreateHsnSacTaxRateDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(20)
  code!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  description!: string;

  @IsNumber()
  @Min(0)
  @Max(100)
  ratePercent!: number;

  @IsIn(['HSN', 'SAC'])
  category!: HsnSacCategory;
}

export class UpdateHsnSacTaxRateDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  description?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  ratePercent?: number;

  @IsOptional()
  @IsIn(['HSN', 'SAC'])
  category?: HsnSacCategory;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class GstSummaryQueryDto {
  @IsOptional()
  @IsISO8601()
  from?: string;

  @IsOptional()
  @IsISO8601()
  to?: string;
}
