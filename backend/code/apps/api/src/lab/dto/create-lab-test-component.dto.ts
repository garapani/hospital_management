import { IsNumber, IsOptional, IsString } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreateLabTestComponentDto {
  @ApiProperty({ type: String })
  @IsString()
  name!: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  unit?: string;

  @ApiProperty({ type: Number, required: false })
  @IsOptional()
  @IsNumber()
  referenceRangeLow?: number;

  @ApiProperty({ type: Number, required: false })
  @IsOptional()
  @IsNumber()
  referenceRangeHigh?: number;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  referenceRangeText?: string;

  @ApiProperty({ type: Number, required: false })
  @IsOptional()
  @IsNumber()
  displaySequence?: number;
}
