import { IsNumber, IsOptional, IsString } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreateRadiologyImagingTypeDto {
  @ApiProperty({ type: String })
  @IsString()
  name!: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  procedureCoding?: string;

  @ApiProperty({ type: Number, required: false })
  @IsOptional()
  @IsNumber()
  displaySequence?: number;
}
