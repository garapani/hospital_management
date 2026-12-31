import {
  IsDateString,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
} from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { FIXED_ASSET_CONDITIONS } from '../entities/fixed-asset.entity.js';
import type { FixedAssetCondition } from '../entities/fixed-asset.entity.js';

export class UpdateFixedAssetDto {
  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  name?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsDateString()
  purchaseDate?: string;

  @ApiProperty({ type: Number, required: false })
  @IsOptional()
  @IsNumber()
  purchaseCost?: number;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  supplierName?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  departmentId?: string;

  @ApiProperty({
    enum: ['In Service', 'Under Repair', 'Retired'],
    required: false,
  })
  @IsOptional()
  @IsIn(FIXED_ASSET_CONDITIONS)
  condition?: FixedAssetCondition;

  @ApiProperty({ type: Number, required: false })
  @IsOptional()
  @IsNumber()
  usefulLifeYears?: number;

  @ApiProperty({ type: Number, required: false })
  @IsOptional()
  @IsNumber()
  salvageValue?: number;
}
