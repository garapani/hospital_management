import { ApiProperty } from '@nestjs/swagger';

export class VitalsVitalListResponseDtoDataItemDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  patientId!: string;

  @ApiProperty({ type: String, required: false, nullable: true })
  appointmentId?: string;

  @ApiProperty({ type: Number, required: false, nullable: true })
  height?: number;

  @ApiProperty({ type: Number, required: false, nullable: true })
  weight?: number;

  @ApiProperty({ type: Number, required: false, nullable: true })
  bmi?: number;

  @ApiProperty({ type: Number, required: false, nullable: true })
  temperature?: number;

  @ApiProperty({ type: Number, required: false, nullable: true })
  pulse?: number;

  @ApiProperty({ type: Number, required: false, nullable: true })
  bpSystolic?: number;

  @ApiProperty({ type: Number, required: false, nullable: true })
  bpDiastolic?: number;

  @ApiProperty({ type: Number, required: false, nullable: true })
  respiratoryRate?: number;

  @ApiProperty({ type: Number, required: false, nullable: true })
  spO2?: number;

  @ApiProperty({ type: Number, required: false, nullable: true })
  painScale?: number;

  @ApiProperty({ type: String, required: false, nullable: true })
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

  @ApiProperty({ type: String, required: false, nullable: true })
  appointmentId?: string;

  @ApiProperty({ type: Number, required: false, nullable: true })
  height?: number;

  @ApiProperty({ type: Number, required: false, nullable: true })
  weight?: number;

  @ApiProperty({ type: Number, required: false, nullable: true })
  bmi?: number;

  @ApiProperty({ type: Number, required: false, nullable: true })
  temperature?: number;

  @ApiProperty({ type: Number, required: false, nullable: true })
  pulse?: number;

  @ApiProperty({ type: Number, required: false, nullable: true })
  bpSystolic?: number;

  @ApiProperty({ type: Number, required: false, nullable: true })
  bpDiastolic?: number;

  @ApiProperty({ type: Number, required: false, nullable: true })
  respiratoryRate?: number;

  @ApiProperty({ type: Number, required: false, nullable: true })
  spO2?: number;

  @ApiProperty({ type: Number, required: false, nullable: true })
  painScale?: number;

  @ApiProperty({ type: String, required: false, nullable: true })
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
