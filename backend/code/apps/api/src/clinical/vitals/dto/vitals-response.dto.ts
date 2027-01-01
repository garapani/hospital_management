import { ApiProperty } from '@nestjs/swagger';

export class VitalsVitalListResponseDtoDataItemDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  patientId!: string;

  @ApiProperty({ type: String, required: false })
  appointmentId?: string;

  @ApiProperty({ type: Number, required: false })
  height?: number;

  @ApiProperty({ type: Number, required: false })
  weight?: number;

  @ApiProperty({ type: Number, required: false })
  bmi?: number;

  @ApiProperty({ type: Number, required: false })
  temperature?: number;

  @ApiProperty({ type: Number, required: false })
  pulse?: number;

  @ApiProperty({ type: Number, required: false })
  bpSystolic?: number;

  @ApiProperty({ type: Number, required: false })
  bpDiastolic?: number;

  @ApiProperty({ type: Number, required: false })
  respiratoryRate?: number;

  @ApiProperty({ type: Number, required: false })
  spO2?: number;

  @ApiProperty({ type: Number, required: false })
  painScale?: number;

  @ApiProperty({ type: String, required: false })
  triageNotes?: string;

  @ApiProperty({ type: String })
  recordedAt!: string;

  @ApiProperty({ type: String })
  createdAt!: string;
}

export class VitalsVitalListResponseDtoMetaDto {
  @ApiProperty({ type: Number })
  total!: number;

  @ApiProperty({ type: Number })
  page!: number;

  @ApiProperty({ type: Number })
  limit!: number;

  @ApiProperty({ type: Number })
  totalPages!: number;
}

export class VitalsVitalListResponseDto {
  @ApiProperty({ type: () => [VitalsVitalListResponseDtoDataItemDto] })
  data!: VitalsVitalListResponseDtoDataItemDto[];

  @ApiProperty({ type: () => VitalsVitalListResponseDtoMetaDto })
  meta!: VitalsVitalListResponseDtoMetaDto;
}

export class VitalsVitalResponseDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  patientId!: string;

  @ApiProperty({ type: String, required: false })
  appointmentId?: string;

  @ApiProperty({ type: Number, required: false })
  height?: number;

  @ApiProperty({ type: Number, required: false })
  weight?: number;

  @ApiProperty({ type: Number, required: false })
  bmi?: number;

  @ApiProperty({ type: Number, required: false })
  temperature?: number;

  @ApiProperty({ type: Number, required: false })
  pulse?: number;

  @ApiProperty({ type: Number, required: false })
  bpSystolic?: number;

  @ApiProperty({ type: Number, required: false })
  bpDiastolic?: number;

  @ApiProperty({ type: Number, required: false })
  respiratoryRate?: number;

  @ApiProperty({ type: Number, required: false })
  spO2?: number;

  @ApiProperty({ type: Number, required: false })
  painScale?: number;

  @ApiProperty({ type: String, required: false })
  triageNotes?: string;

  @ApiProperty({ type: String })
  recordedAt!: string;

  @ApiProperty({ type: String })
  createdAt!: string;
}

export class VitalsVoidVitalResponseDto {
  @ApiProperty({ type: Boolean })
  success!: boolean;
}
