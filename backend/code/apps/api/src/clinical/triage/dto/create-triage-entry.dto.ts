import {
  IsBoolean,
  IsDateString,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Min,
} from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreateTriageEntryDto {
  // uuid column — the §107 write-path-uuid rule.
  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsUUID()
  patientId?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  firstName?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  lastName?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  gender?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  estimatedAge?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  arrivalMode?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  broughtBy?: string;

  @ApiProperty({ type: Boolean, required: false })
  @IsOptional()
  @IsBoolean()
  isPoliceCase?: boolean;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  chiefComplaint?: string;

  // int column (ESI scale) sorted ASC to drive the live ED queue's urgency order
  // (triage.service.ts:112) — a negative/zero/decimal value would sort ahead of a real ESI-1
  // patient or splice between real levels, corrupting queue ordering.
  @ApiProperty({ type: Number, required: false })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(5)
  acuityLevel?: number;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  colorCode?: string;

  /** Deprecated — ignored when a tenant context with an accountId is active. */
  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  triagedBy?: string;

  @ApiProperty({ type: Date, required: false })
  @IsOptional()
  @IsDateString()
  triagedAt?: Date;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  status?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  dischargeRemarks?: string;
}
