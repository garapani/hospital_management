import { ApiProperty } from '@nestjs/swagger';

export class TriageTriageEntryResponseDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String, nullable: true })
  patientId!: string;

  @ApiProperty({ type: String, nullable: true })
  firstName!: string;

  @ApiProperty({ type: String, nullable: true })
  lastName!: string;

  @ApiProperty({ type: String, nullable: true })
  gender!: string;

  @ApiProperty({ type: String, nullable: true })
  estimatedAge!: string;

  @ApiProperty({ type: String, nullable: true })
  arrivalMode!: string;

  @ApiProperty({ type: String, nullable: true })
  broughtBy!: string;

  @ApiProperty({ type: Boolean })
  isPoliceCase!: boolean;

  @ApiProperty({ type: String, nullable: true })
  chiefComplaint!: string;

  @ApiProperty({ type: Number, nullable: true })
  acuityLevel!: number;

  @ApiProperty({ type: String, nullable: true })
  colorCode!: string;

  @ApiProperty({ type: String, nullable: true })
  triagedBy!: string;

  @ApiProperty({ type: String, nullable: true })
  triagedAt!: string;

  @ApiProperty({ type: String })
  status!: string;

  @ApiProperty({ type: String, nullable: true })
  dischargeRemarks!: string;

  @ApiProperty({ type: String })
  createdAt!: string;

  @ApiProperty({ type: String })
  updatedAt!: string;
}

export class TriageTriageEntryListResponseDtoDataItemDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String, nullable: true })
  patientId!: string;

  @ApiProperty({ type: String, nullable: true })
  firstName!: string;

  @ApiProperty({ type: String, nullable: true })
  lastName!: string;

  @ApiProperty({ type: String, nullable: true })
  gender!: string;

  @ApiProperty({ type: String, nullable: true })
  estimatedAge!: string;

  @ApiProperty({ type: String, nullable: true })
  arrivalMode!: string;

  @ApiProperty({ type: String, nullable: true })
  broughtBy!: string;

  @ApiProperty({ type: Boolean })
  isPoliceCase!: boolean;

  @ApiProperty({ type: String, nullable: true })
  chiefComplaint!: string;

  @ApiProperty({ type: Number, nullable: true })
  acuityLevel!: number;

  @ApiProperty({ type: String, nullable: true })
  colorCode!: string;

  @ApiProperty({ type: String, nullable: true })
  triagedBy!: string;

  @ApiProperty({ type: String, nullable: true })
  triagedAt!: string;

  @ApiProperty({ type: String })
  status!: string;

  @ApiProperty({ type: String, nullable: true })
  dischargeRemarks!: string;

  @ApiProperty({ type: String })
  createdAt!: string;

  @ApiProperty({ type: String })
  updatedAt!: string;
}

export class TriageTriageEntryListResponseDtoMetaDto {
  @ApiProperty({ type: Number })
  total!: number;

  @ApiProperty({ type: Number })
  page!: number;

  @ApiProperty({ type: Number })
  limit!: number;

  @ApiProperty({ type: Number })
  totalPages!: number;
}

export class TriageTriageEntryListResponseDto {
  @ApiProperty({ type: () => [TriageTriageEntryListResponseDtoDataItemDto] })
  data!: TriageTriageEntryListResponseDtoDataItemDto[];

  @ApiProperty({ type: () => TriageTriageEntryListResponseDtoMetaDto })
  meta!: TriageTriageEntryListResponseDtoMetaDto;
}
