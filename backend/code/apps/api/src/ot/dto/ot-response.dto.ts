import { ApiProperty } from '@nestjs/swagger';

export class OtSurgeryListResultResponseDtoDataItemDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  surgeryNumber!: string;

  @ApiProperty({ type: String })
  patientId!: string;

  @ApiProperty({ type: String })
  admissionId!: string;

  @ApiProperty({ type: String })
  procedureName!: string;

  @ApiProperty({ type: String })
  otRoom!: string;

  @ApiProperty({ type: String })
  scheduledAt!: string;

  @ApiProperty({ type: String })
  surgeonId!: string;

  @ApiProperty({ type: String })
  anesthesiologistId!: string;

  @ApiProperty({ enum: ['Cancelled', 'InProgress', 'Completed', 'Scheduled'] })
  status!: 'Cancelled' | 'InProgress' | 'Completed' | 'Scheduled';

  @ApiProperty({ type: String })
  startedAt!: string;

  @ApiProperty({ type: String })
  endedAt!: string;

  @ApiProperty({ type: String })
  notes!: string;
}

export class OtSurgeryListResultResponseDtoMetaDto {
  @ApiProperty({ type: Number })
  total!: number;

  @ApiProperty({ type: Number })
  page!: number;

  @ApiProperty({ type: Number })
  limit!: number;

  @ApiProperty({ type: Number })
  totalPages!: number;
}

export class OtSurgeryListResultResponseDto {
  @ApiProperty({ type: () => [OtSurgeryListResultResponseDtoDataItemDto] })
  data!: OtSurgeryListResultResponseDtoDataItemDto[];

  @ApiProperty({ type: () => OtSurgeryListResultResponseDtoMetaDto })
  meta!: OtSurgeryListResultResponseDtoMetaDto;
}

export class OtOtSurgeryResponseDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  surgeryNumber!: string;

  @ApiProperty({ type: String })
  patientId!: string;

  @ApiProperty({ type: String })
  admissionId!: string;

  @ApiProperty({ type: String })
  procedureName!: string;

  @ApiProperty({ type: String })
  otRoom!: string;

  @ApiProperty({ type: String })
  scheduledAt!: string;

  @ApiProperty({ type: String })
  surgeonId!: string;

  @ApiProperty({ type: String })
  anesthesiologistId!: string;

  @ApiProperty({ enum: ['Cancelled', 'InProgress', 'Completed', 'Scheduled'] })
  status!: 'Cancelled' | 'InProgress' | 'Completed' | 'Scheduled';

  @ApiProperty({ type: String })
  startedAt!: string;

  @ApiProperty({ type: String })
  endedAt!: string;

  @ApiProperty({ type: String })
  notes!: string;
}
