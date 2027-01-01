import { ApiProperty } from '@nestjs/swagger';

export class AdmissionsAdmissionResponseDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  patientId!: string;

  @ApiProperty({ type: String })
  admissionSource!: string;

  @ApiProperty({ type: String, nullable: true })
  sourceAppointmentId!: string;

  @ApiProperty({ type: String, nullable: true })
  sourceTriageEntryId!: string;

  @ApiProperty({ type: String })
  admittingDoctorId!: string;

  @ApiProperty({ type: String })
  wardId!: string;

  @ApiProperty({ type: String })
  bedId!: string;

  @ApiProperty({ type: String })
  admissionDate!: string;

  @ApiProperty({ type: String })
  status!: string;

  @ApiProperty({ type: String, nullable: true })
  dischargeDate!: string;

  @ApiProperty({ type: String, nullable: true })
  dischargeType!: string;

  @ApiProperty({ type: String, nullable: true })
  dischargeCondition!: string;

  @ApiProperty({ type: String, nullable: true })
  dischargeSummary!: string;

  @ApiProperty({ type: String, nullable: true })
  dischargedBy!: string;

  @ApiProperty({ type: String })
  createdAt!: string;

  @ApiProperty({ type: String })
  updatedAt!: string;
}

export class AdmissionsAdmissionListResponseDtoDataItemDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  patientId!: string;

  @ApiProperty({ type: String })
  admissionSource!: string;

  @ApiProperty({ type: String, nullable: true })
  sourceAppointmentId!: string;

  @ApiProperty({ type: String, nullable: true })
  sourceTriageEntryId!: string;

  @ApiProperty({ type: String })
  admittingDoctorId!: string;

  @ApiProperty({ type: String })
  wardId!: string;

  @ApiProperty({ type: String })
  bedId!: string;

  @ApiProperty({ type: String })
  admissionDate!: string;

  @ApiProperty({ type: String })
  status!: string;

  @ApiProperty({ type: String, nullable: true })
  dischargeDate!: string;

  @ApiProperty({ type: String, nullable: true })
  dischargeType!: string;

  @ApiProperty({ type: String, nullable: true })
  dischargeCondition!: string;

  @ApiProperty({ type: String, nullable: true })
  dischargeSummary!: string;

  @ApiProperty({ type: String, nullable: true })
  dischargedBy!: string;

  @ApiProperty({ type: String })
  createdAt!: string;

  @ApiProperty({ type: String })
  updatedAt!: string;
}

export class AdmissionsAdmissionListResponseDtoMetaDto {
  @ApiProperty({ type: Number })
  total!: number;

  @ApiProperty({ type: Number })
  page!: number;

  @ApiProperty({ type: Number })
  limit!: number;

  @ApiProperty({ type: Number })
  totalPages!: number;
}

export class AdmissionsAdmissionListResponseDto {
  @ApiProperty({ type: () => [AdmissionsAdmissionListResponseDtoDataItemDto] })
  data!: AdmissionsAdmissionListResponseDtoDataItemDto[];

  @ApiProperty({ type: () => AdmissionsAdmissionListResponseDtoMetaDto })
  meta!: AdmissionsAdmissionListResponseDtoMetaDto;
}

export class AdmissionsActiveAdmissionResponseDto {
  @ApiProperty({ type: String })
  patientDisplayName!: string;

  @ApiProperty({ type: String })
  patientNo!: string;

  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  patientId!: string;

  @ApiProperty({ type: String })
  admissionSource!: string;

  @ApiProperty({ type: String, nullable: true })
  sourceAppointmentId!: string;

  @ApiProperty({ type: String, nullable: true })
  sourceTriageEntryId!: string;

  @ApiProperty({ type: String })
  admittingDoctorId!: string;

  @ApiProperty({ type: String })
  wardId!: string;

  @ApiProperty({ type: String })
  bedId!: string;

  @ApiProperty({ type: String })
  admissionDate!: string;

  @ApiProperty({ type: String })
  status!: string;

  @ApiProperty({ type: String, nullable: true })
  dischargeDate!: string;

  @ApiProperty({ type: String, nullable: true })
  dischargeType!: string;

  @ApiProperty({ type: String, nullable: true })
  dischargeCondition!: string;

  @ApiProperty({ type: String, nullable: true })
  dischargeSummary!: string;

  @ApiProperty({ type: String, nullable: true })
  dischargedBy!: string;

  @ApiProperty({ type: String })
  createdAt!: string;

  @ApiProperty({ type: String })
  updatedAt!: string;
}

export class AdmissionsDischargeSummaryResponseDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  admissionId!: string;

  @ApiProperty({ type: String })
  patientId!: string;

  @ApiProperty({ type: String, nullable: true })
  primaryDiagnosis!: string;

  @ApiProperty({ type: [String] })
  secondaryDiagnoses!: string[];

  @ApiProperty({ type: [String] })
  proceduresPerformed!: string[];

  @ApiProperty({ type: String, nullable: true })
  hospitalCourse!: string;

  @ApiProperty({ type: String, nullable: true })
  dischargeMedications!: string;

  @ApiProperty({ type: String, nullable: true })
  followUpInstructions!: string;

  @ApiProperty({ type: String, nullable: true })
  warningSigns!: string;

  @ApiProperty({ type: String, nullable: true })
  activityRestrictions!: string;

  @ApiProperty({ type: String, nullable: true })
  followUpAppointmentDate!: string;

  @ApiProperty({ type: String, nullable: true })
  followUpDoctorId!: string;

  @ApiProperty({ type: String, nullable: true })
  dietRecommendations!: string;

  @ApiProperty({ type: String, nullable: true })
  additionalNotes!: string;

  @ApiProperty({ type: String })
  preparedBy!: string;

  @ApiProperty({ type: String, nullable: true })
  reviewedBy!: string;

  @ApiProperty({ type: String, nullable: true })
  reviewedAt!: string;

  @ApiProperty({ type: String })
  createdAt!: string;

  @ApiProperty({ type: String })
  updatedAt!: string;
}
