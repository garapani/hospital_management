import { IsNumber, IsOptional, IsString, IsUUID, Min } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreateRadiologyImagingItemDto {
  // uuid column — the §107 write-path-uuid rule.
  @ApiProperty({ type: String })
  @IsUUID()
  imagingTypeId!: string;

  @ApiProperty({ type: String })
  @IsString()
  name!: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  procedureCode?: string;

  @ApiProperty({ type: Number, required: false })
  @IsOptional()
  @IsNumber()
  displaySequence?: number;

  // createItem() (radiology-catalog.service.ts:79-99) saves price with no guard at all, unlike
  // updateItemPrice()/updateItem() which both reject negative prices — this closes that gap,
  // matching the non-negative-price rule enforced everywhere else on this same field.
  @ApiProperty({ type: Number, required: false })
  @IsOptional()
  @IsNumber()
  @Min(0)
  price?: number;
}
