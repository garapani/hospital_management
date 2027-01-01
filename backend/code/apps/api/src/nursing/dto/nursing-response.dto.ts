import { ApiProperty } from '@nestjs/swagger';

export class NursingNursingTaskListResponseDtoDataItemDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  admissionId!: string;

  @ApiProperty({ type: String })
  taskType!: string;

  @ApiProperty({ type: String })
  description!: string;

  @ApiProperty({ type: String, nullable: true })
  dueAt!: string;

  @ApiProperty({ enum: ['Cancelled', 'InProgress', 'Completed', 'Pending'] })
  status!: 'Cancelled' | 'InProgress' | 'Completed' | 'Pending';

  @ApiProperty({ type: String, nullable: true })
  assignedTo!: string;

  @ApiProperty({ type: String, nullable: true })
  completedBy!: string;

  @ApiProperty({ type: String, nullable: true })
  completedAt!: string;
}

export class NursingNursingTaskListResponseDtoMetaDto {
  @ApiProperty({ type: Number })
  total!: number;

  @ApiProperty({ type: Number })
  page!: number;

  @ApiProperty({ type: Number })
  limit!: number;

  @ApiProperty({ type: Number })
  totalPages!: number;
}

export class NursingNursingTaskListResponseDto {
  @ApiProperty({ type: () => [NursingNursingTaskListResponseDtoDataItemDto] })
  data!: NursingNursingTaskListResponseDtoDataItemDto[];

  @ApiProperty({ type: () => NursingNursingTaskListResponseDtoMetaDto })
  meta!: NursingNursingTaskListResponseDtoMetaDto;
}

export class NursingNursingTaskResponseDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  admissionId!: string;

  @ApiProperty({ type: String })
  taskType!: string;

  @ApiProperty({ type: String })
  description!: string;

  @ApiProperty({ type: String, nullable: true })
  dueAt!: string;

  @ApiProperty({ enum: ['Cancelled', 'InProgress', 'Completed', 'Pending'] })
  status!: 'Cancelled' | 'InProgress' | 'Completed' | 'Pending';

  @ApiProperty({ type: String, nullable: true })
  assignedTo!: string;

  @ApiProperty({ type: String, nullable: true })
  completedBy!: string;

  @ApiProperty({ type: String, nullable: true })
  completedAt!: string;
}

export class NursingMedicationAdministrationListResponseDtoDataItemDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  admissionId!: string;

  @ApiProperty({ type: String })
  drugName!: string;

  @ApiProperty({ type: String })
  dose!: string;

  @ApiProperty({ type: String, nullable: true })
  route!: string;

  @ApiProperty({ type: String, nullable: true })
  scheduledAt!: string;

  @ApiProperty({ enum: ['Scheduled', 'Administered', 'Skipped'] })
  status!: 'Scheduled' | 'Administered' | 'Skipped';

  @ApiProperty({ type: String, nullable: true })
  administeredBy!: string;

  @ApiProperty({ type: String, nullable: true })
  administeredAt!: string;

  @ApiProperty({ type: String, nullable: true })
  notes!: string;
}

export class NursingMedicationAdministrationListResponseDtoMetaDto {
  @ApiProperty({ type: Number })
  total!: number;

  @ApiProperty({ type: Number })
  page!: number;

  @ApiProperty({ type: Number })
  limit!: number;

  @ApiProperty({ type: Number })
  totalPages!: number;
}

export class NursingMedicationAdministrationListResponseDto {
  @ApiProperty({
    type: () => [NursingMedicationAdministrationListResponseDtoDataItemDto],
  })
  data!: NursingMedicationAdministrationListResponseDtoDataItemDto[];

  @ApiProperty({
    type: () => NursingMedicationAdministrationListResponseDtoMetaDto,
  })
  meta!: NursingMedicationAdministrationListResponseDtoMetaDto;
}

export class NursingMedicationAdministrationResponseDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  admissionId!: string;

  @ApiProperty({ type: String })
  drugName!: string;

  @ApiProperty({ type: String })
  dose!: string;

  @ApiProperty({ type: String, nullable: true })
  route!: string;

  @ApiProperty({ type: String, nullable: true })
  scheduledAt!: string;

  @ApiProperty({ enum: ['Scheduled', 'Administered', 'Skipped'] })
  status!: 'Scheduled' | 'Administered' | 'Skipped';

  @ApiProperty({ type: String, nullable: true })
  administeredBy!: string;

  @ApiProperty({ type: String, nullable: true })
  administeredAt!: string;

  @ApiProperty({ type: String, nullable: true })
  notes!: string;
}

export class NursingShiftHandoffNoteListResponseDtoDataItemDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  admissionId!: string;

  @ApiProperty({ enum: ['Day', 'Evening', 'Night'], nullable: true })
  shift!: 'Day' | 'Evening' | 'Night';

  @ApiProperty({ type: String })
  note!: string;

  @ApiProperty({ type: Boolean })
  acknowledged!: boolean;

  @ApiProperty({ type: String, nullable: true })
  acknowledgedBy!: string;

  @ApiProperty({ type: String, nullable: true })
  acknowledgedAt!: string;

  @ApiProperty({ type: String })
  createdBy!: string;

  @ApiProperty({ type: String })
  createdAt!: string;
}

export class NursingShiftHandoffNoteListResponseDtoMetaDto {
  @ApiProperty({ type: Number })
  total!: number;

  @ApiProperty({ type: Number })
  page!: number;

  @ApiProperty({ type: Number })
  limit!: number;

  @ApiProperty({ type: Number })
  totalPages!: number;
}

export class NursingShiftHandoffNoteListResponseDto {
  @ApiProperty({
    type: () => [NursingShiftHandoffNoteListResponseDtoDataItemDto],
  })
  data!: NursingShiftHandoffNoteListResponseDtoDataItemDto[];

  @ApiProperty({ type: () => NursingShiftHandoffNoteListResponseDtoMetaDto })
  meta!: NursingShiftHandoffNoteListResponseDtoMetaDto;
}

export class NursingShiftHandoffNoteResponseDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  admissionId!: string;

  @ApiProperty({ enum: ['Day', 'Evening', 'Night'], nullable: true })
  shift!: 'Day' | 'Evening' | 'Night';

  @ApiProperty({ type: String })
  note!: string;

  @ApiProperty({ type: Boolean })
  acknowledged!: boolean;

  @ApiProperty({ type: String, nullable: true })
  acknowledgedBy!: string;

  @ApiProperty({ type: String, nullable: true })
  acknowledgedAt!: string;

  @ApiProperty({ type: String })
  createdBy!: string;

  @ApiProperty({ type: String })
  createdAt!: string;
}
