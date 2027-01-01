import { IsNumber, IsOptional, IsString, MaxLength, Min } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class UpdateInventoryItemDto {
  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  name?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  code?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  unitOfMeasure?: string;

  @ApiProperty({ type: Number, required: false })
  @IsOptional()
  @IsNumber()
  @Min(0)
  reorderLevel?: number;

  @ApiProperty({ type: Number, required: false })
  @IsOptional()
  @IsNumber()
  @Min(0)
  minimumStock?: number;

  @ApiProperty({ type: Number, required: false })
  @IsOptional()
  @IsNumber()
  @Min(0)
  salePrice?: number;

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
