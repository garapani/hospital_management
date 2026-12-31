import {
  IsDateString,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
} from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreateVaccinationRecordDto {
  @ApiProperty({ type: String })
  @IsUUID()
  patientId!: string;

  @ApiProperty({ type: String })
  @IsString()
  vaccine!: string;

  @ApiProperty({ type: Number, required: false })
  @IsOptional()
  @IsNumber()
  doseNumber?: number;

  /** ISO date (YYYY-MM-DD) on which the dose was administered. */
  @ApiProperty({ type: String })
  @IsDateString()
  administeredDate!: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  batchNumber?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  notes?: string;

  /** Deprecated — ignored when a tenant context with an accountId is active (see §25). */
  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  administeredBy?: string;
}
