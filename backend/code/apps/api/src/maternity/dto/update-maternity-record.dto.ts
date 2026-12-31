import { IsDateString, IsNumber, IsOptional, IsString } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class UpdateMaternityRecordDto {
  @ApiProperty({ type: Number, required: false })
  @IsOptional()
  @IsNumber()
  gravida?: number;

  @ApiProperty({ type: Number, required: false })
  @IsOptional()
  @IsNumber()
  para?: number;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsDateString()
  lmp?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsDateString()
  edd?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  notes?: string;
}
