import {
  IsArray,
  IsDateString,
  IsOptional,
  IsString,
  IsUUID,
} from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreateDischargeSummaryDto {
  // uuid/timestamptz columns — plain strings would 500 on the FK/date casts (§107 rule).
  @ApiProperty({ type: String })
  @IsUUID()
  admissionId!: string;

  @ApiProperty({ type: String })
  @IsUUID()
  patientId!: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  primaryDiagnosis?: string;

  @ApiProperty({ type: [String], required: false })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  secondaryDiagnoses?: string[];

  @ApiProperty({ type: [String], required: false })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  proceduresPerformed?: string[];

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  hospitalCourse?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  dischargeMedications?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  followUpInstructions?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  warningSigns?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  activityRestrictions?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsDateString()
  followUpAppointmentDate?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsUUID()
  followUpDoctorId?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  dietRecommendations?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  additionalNotes?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  preparedBy?: string;
}

export class UpdateDischargeSummaryDto {
  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  primaryDiagnosis?: string;

  @ApiProperty({ type: [String], required: false })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  secondaryDiagnoses?: string[];

  @ApiProperty({ type: [String], required: false })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  proceduresPerformed?: string[];

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  hospitalCourse?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  dischargeMedications?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  followUpInstructions?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  warningSigns?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  activityRestrictions?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsDateString()
  followUpAppointmentDate?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsUUID()
  followUpDoctorId?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  dietRecommendations?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  additionalNotes?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  reviewedBy?: string;
}

export class ReviewDischargeSummaryDto {
  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  reviewedBy?: string;
}
