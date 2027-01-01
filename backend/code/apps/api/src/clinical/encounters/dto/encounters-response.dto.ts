import { ApiProperty } from '@nestjs/swagger';

export class EncountersClinicalNoteResponseDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  patientId!: string;

  @ApiProperty({ type: String, required: false })
  appointmentId?: string;

  @ApiProperty({ type: String })
  doctorId!: string;

  @ApiProperty({ type: String, required: false })
  chiefComplaint?: string;

  @ApiProperty({ type: String, required: false })
  historyOfPresentingIllness?: string;

  @ApiProperty({ type: String, required: false })
  physicalExamination?: string;

  @ApiProperty({ type: String, required: false })
  plan?: string;

  @ApiProperty({ type: String })
  status!: string;

  @ApiProperty({ type: String })
  createdAt!: string;

  @ApiProperty({ type: String })
  updatedAt!: string;
}

export class EncountersClinicalNoteListResponseDtoDataItemDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  patientId!: string;

  @ApiProperty({ type: String, required: false })
  appointmentId?: string;

  @ApiProperty({ type: String })
  doctorId!: string;

  @ApiProperty({ type: String, required: false })
  chiefComplaint?: string;

  @ApiProperty({ type: String, required: false })
  historyOfPresentingIllness?: string;

  @ApiProperty({ type: String, required: false })
  physicalExamination?: string;

  @ApiProperty({ type: String, required: false })
  plan?: string;

  @ApiProperty({ type: String })
  status!: string;

  @ApiProperty({ type: String })
  createdAt!: string;

  @ApiProperty({ type: String })
  updatedAt!: string;
}

export class EncountersClinicalNoteListResponseDtoMetaDto {
  @ApiProperty({ type: Number })
  total!: number;

  @ApiProperty({ type: Number })
  page!: number;

  @ApiProperty({ type: Number })
  limit!: number;

  @ApiProperty({ type: Number })
  totalPages!: number;
}

export class EncountersClinicalNoteListResponseDto {
  @ApiProperty({
    type: () => [EncountersClinicalNoteListResponseDtoDataItemDto],
  })
  data!: EncountersClinicalNoteListResponseDtoDataItemDto[];

  @ApiProperty({ type: () => EncountersClinicalNoteListResponseDtoMetaDto })
  meta!: EncountersClinicalNoteListResponseDtoMetaDto;
}

export class EncountersDiagnosisResponseDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  patientId!: string;

  @ApiProperty({ type: String, required: false })
  appointmentId?: string;

  @ApiProperty({ type: String })
  doctorId!: string;

  @ApiProperty({ type: String, required: false })
  icd10Code?: string;

  @ApiProperty({ type: String })
  description!: string;

  @ApiProperty({ type: Boolean })
  isPrimary!: boolean;

  @ApiProperty({ type: String })
  createdAt!: string;

  @ApiProperty({ type: String })
  updatedAt!: string;
}

export class EncountersDeleteDiagnosisResponseDto {
  @ApiProperty({ type: Boolean })
  success!: boolean;
}

export class EncountersDiagnosisListResponseDtoDataItemDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  patientId!: string;

  @ApiProperty({ type: String, required: false })
  appointmentId?: string;

  @ApiProperty({ type: String })
  doctorId!: string;

  @ApiProperty({ type: String, required: false })
  icd10Code?: string;

  @ApiProperty({ type: String })
  description!: string;

  @ApiProperty({ type: Boolean })
  isPrimary!: boolean;

  @ApiProperty({ type: String })
  createdAt!: string;

  @ApiProperty({ type: String })
  updatedAt!: string;
}

export class EncountersDiagnosisListResponseDtoMetaDto {
  @ApiProperty({ type: Number })
  total!: number;

  @ApiProperty({ type: Number })
  page!: number;

  @ApiProperty({ type: Number })
  limit!: number;

  @ApiProperty({ type: Number })
  totalPages!: number;
}

export class EncountersDiagnosisListResponseDto {
  @ApiProperty({ type: () => [EncountersDiagnosisListResponseDtoDataItemDto] })
  data!: EncountersDiagnosisListResponseDtoDataItemDto[];

  @ApiProperty({ type: () => EncountersDiagnosisListResponseDtoMetaDto })
  meta!: EncountersDiagnosisListResponseDtoMetaDto;
}

export class EncountersPrescriptionResponseDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  patientId!: string;

  @ApiProperty({ type: String, required: false })
  appointmentId?: string;

  @ApiProperty({ type: String })
  doctorId!: string;

  @ApiProperty({ type: String })
  medicationName!: string;

  @ApiProperty({ type: String })
  dosage!: string;

  @ApiProperty({ type: String })
  frequency!: string;

  @ApiProperty({ type: String })
  route!: string;

  @ApiProperty({ type: Number })
  durationDays!: number;

  @ApiProperty({ type: String, required: false })
  notes?: string;

  @ApiProperty({ type: String })
  status!: string;

  @ApiProperty({ type: String })
  createdAt!: string;

  @ApiProperty({ type: String })
  updatedAt!: string;
}

export class EncountersDeletePrescriptionResponseDto {
  @ApiProperty({ type: Boolean })
  success!: boolean;
}

export class EncountersPrescriptionListResponseDtoDataItemDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  patientId!: string;

  @ApiProperty({ type: String, required: false })
  appointmentId?: string;

  @ApiProperty({ type: String })
  doctorId!: string;

  @ApiProperty({ type: String })
  medicationName!: string;

  @ApiProperty({ type: String })
  dosage!: string;

  @ApiProperty({ type: String })
  frequency!: string;

  @ApiProperty({ type: String })
  route!: string;

  @ApiProperty({ type: Number })
  durationDays!: number;

  @ApiProperty({ type: String, required: false })
  notes?: string;

  @ApiProperty({ type: String })
  status!: string;

  @ApiProperty({ type: String })
  createdAt!: string;

  @ApiProperty({ type: String })
  updatedAt!: string;
}

export class EncountersPrescriptionListResponseDtoMetaDto {
  @ApiProperty({ type: Number })
  total!: number;

  @ApiProperty({ type: Number })
  page!: number;

  @ApiProperty({ type: Number })
  limit!: number;

  @ApiProperty({ type: Number })
  totalPages!: number;
}

export class EncountersPrescriptionListResponseDto {
  @ApiProperty({
    type: () => [EncountersPrescriptionListResponseDtoDataItemDto],
  })
  data!: EncountersPrescriptionListResponseDtoDataItemDto[];

  @ApiProperty({ type: () => EncountersPrescriptionListResponseDtoMetaDto })
  meta!: EncountersPrescriptionListResponseDtoMetaDto;
}
