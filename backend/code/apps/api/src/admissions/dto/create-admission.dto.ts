import { IsOptional, IsString, IsUUID } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreateAdmissionDto {
  // uuid columns — plain strings would pass validation and turn a bad id into a raw 500 on the
  // FK (the §107 write-path-uuid rule; admissions was one of the modules the sweep missed).
  @ApiProperty({ type: String })
  @IsUUID()
  patientId!: string;

  @ApiProperty({ type: String })
  @IsString()
  admissionSource!: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsUUID()
  sourceAppointmentId?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsUUID()
  sourceTriageEntryId?: string;

  @ApiProperty({ type: String })
  @IsUUID()
  admittingDoctorId!: string;

  @ApiProperty({ type: String })
  @IsUUID()
  bedId!: string;
}
