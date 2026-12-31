import { IsInt, IsOptional, IsString, IsUUID, Min } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreatePrescriptionDto {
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

  @ApiProperty({ type: String })
  @IsString()
  medicationName!: string;

  @ApiProperty({ type: String })
  @IsString()
  dosage!: string;

  @ApiProperty({ type: String })
  @IsString()
  frequency!: string;

  @ApiProperty({ type: String })
  @IsString()
  route!: string;

  // int column — a negative/decimal value is nonsensical for a prescription's duration.
  @ApiProperty({ type: Number })
  @IsInt()
  @Min(1)
  durationDays!: number;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  notes?: string;
}
