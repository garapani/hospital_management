import { IsBoolean, IsOptional, IsString, IsUUID } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreateDiagnosisDto {
  // uuid columns — the §107 write-path-uuid rule.
  @ApiProperty({ type: String })
  @IsUUID()
  patientId!: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsUUID()
  appointmentId?: string;

  // Not trusted from the caller — see CreateNoteDto.doctorId.
  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsUUID()
  doctorId?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  icd10Code?: string;

  @ApiProperty({ type: String })
  @IsString()
  description!: string;

  @ApiProperty({ type: Boolean, required: false })
  @IsOptional()
  @IsBoolean()
  isPrimary?: boolean;
}
