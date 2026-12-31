import { IsOptional, IsString, IsUUID } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreateNoteDto {
  // uuid columns — the §107 write-path-uuid rule.
  @ApiProperty({ type: String })
  @IsUUID()
  patientId!: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsUUID()
  appointmentId?: string;

  // Not trusted from the caller: the authenticated clinician's account (from the verified
  // JWT) wins. This is only a fallback for non-HTTP callers (service specs) that run without
  // a tenant context — see EncountersService.resolveActor.
  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsUUID()
  doctorId?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  chiefComplaint?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  historyOfPresentingIllness?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  physicalExamination?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  plan?: string;
}
