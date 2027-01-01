import { IsNumber, IsOptional, IsString, MaxLength } from 'class-validator';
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

  /** Send null (or a blank string) to clear the code. */
  @ApiProperty({
    type: String,
    required: false,
    nullable: true,
    maxLength: 20,
    description: 'HSN/SAC code used to resolve the GST rate at charge-capture; null clears it.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  hsnSacCode?: string | null;
}
