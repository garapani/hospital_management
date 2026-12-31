import { IsNumber, IsOptional, IsString } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class UpdateRadiologyImagingItemDto {
  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  name?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  procedureCode?: string;

  @ApiProperty({ type: Number, required: false })
  @IsOptional()
  @IsNumber()
  displaySequence?: number;

  /** Selling price in INR; null = not priced yet. */
  @ApiProperty({ type: Number, required: false })
  @IsOptional()
  @IsNumber()
  price?: number;
}
