import { IsNumber, IsOptional, IsString, IsUUID } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreateCaseDto {
  @ApiProperty({ type: String })
  @IsUUID()
  patientId!: string;

  @ApiProperty({ type: String })
  @IsString()
  caseType!: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  eligibilityNotes?: string;

  @ApiProperty({ type: Number, required: false })
  @IsOptional()
  @IsNumber()
  subsidyPercent?: number;

  /** Deprecated — ignored when a tenant context with an accountId is active (see §25). */
  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  appliedBy?: string;
}
