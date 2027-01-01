import { IsBoolean, IsIn, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import type { HsnSacCategory } from '../entities/hsn-sac-catalog.entity.js';

export class UpdatePlatformHsnSacCatalogEntryDto {
  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  description?: string;

  @ApiProperty({ enum: ['HSN', 'SAC'], required: false })
  @IsOptional()
  @IsIn(['HSN', 'SAC'])
  category?: HsnSacCategory;

  @ApiProperty({ type: Boolean, required: false })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
