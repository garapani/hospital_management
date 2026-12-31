import { IsDateString, IsOptional, IsString, IsUUID } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreateSurgeryDto {
  @ApiProperty({ type: String })
  @IsUUID()
  patientId!: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  admissionId?: string;

  @ApiProperty({ type: String })
  @IsString()
  procedureName!: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  otRoom?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsDateString()
  scheduledAt?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  surgeonId?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  anesthesiologistId?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  notes?: string;
}
