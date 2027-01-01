import { IsNumber, IsOptional, IsString, MaxLength, Min, IsUUID } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreateInventoryItemDto {
  @ApiProperty({ type: String })
  @IsUUID()
  subCategoryId!: string;

  @ApiProperty({ type: String })
  @IsString()
  name!: string;

  @ApiProperty({ type: String })
  @IsString()
  code!: string;

  @ApiProperty({ type: String })
  @IsString()
  unitOfMeasure!: string;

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

  @ApiProperty({
    type: String,
    required: false,
    nullable: true,
    maxLength: 20,
    description: 'HSN/SAC code used to resolve the GST rate at charge-capture (trimmed/uppercased).',
  })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  hsnSacCode?: string | null;
}
