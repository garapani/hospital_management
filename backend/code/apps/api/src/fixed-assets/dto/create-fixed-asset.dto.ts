import {
  IsDateString,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
} from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { FIXED_ASSET_CONDITIONS } from '../entities/fixed-asset.entity.js';
import type { FixedAssetCondition } from '../entities/fixed-asset.entity.js';

export class CreateFixedAssetDto {
  // uuid column — the §107 write-path-uuid rule.
  @ApiProperty({ type: String })
  @IsUUID()
  categoryId!: string;

  @ApiProperty({ type: String })
  @IsString()
  name!: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ type: String })
  @IsDateString()
  purchaseDate!: string;

  @ApiProperty({ type: Number })
  @IsNumber()
  purchaseCost!: number;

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
