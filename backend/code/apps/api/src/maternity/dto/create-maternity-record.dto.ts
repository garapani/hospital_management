import {
  IsDateString,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
} from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreateMaternityRecordDto {
  @ApiProperty({ type: String })
  @IsUUID()
  admissionId!: string;

  @ApiProperty({ type: String })
  @IsUUID()
  patientId!: string;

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
