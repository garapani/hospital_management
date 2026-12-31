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
import { ApiProperty } from '@nestjs/swagger';
import type { HsnSacCategory } from '../entities/hsn-sac-tax-rate.entity.js';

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
}

export class GstSummaryQueryDto {
  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsISO8601()
  from?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsISO8601()
  to?: string;
}
