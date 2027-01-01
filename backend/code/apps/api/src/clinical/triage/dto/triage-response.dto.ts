import { ApiProperty } from '@nestjs/swagger';

export class TriageTriageEntryResponseDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  patientId!: string;

  @ApiProperty({ type: String })
  firstName!: string;

  @ApiProperty({ type: String })
  lastName!: string;

  @ApiProperty({ type: String })
  gender!: string;

  @ApiProperty({ type: String })
  estimatedAge!: string;

  @ApiProperty({ type: String })
  arrivalMode!: string;

  @ApiProperty({ type: String })
  broughtBy!: string;

  @ApiProperty({ type: Boolean })
  isPoliceCase!: boolean;

  @ApiProperty({ type: String })
  chiefComplaint!: string;

  @ApiProperty({ type: Number })
  acuityLevel!: number;

  @ApiProperty({ type: String })
  colorCode!: string;

  @ApiProperty({ type: String })
  triagedBy!: string;

  @ApiProperty({ type: String })
  triagedAt!: string;

  @ApiProperty({ type: String })
  status!: string;

  @ApiProperty({ type: String })
  dischargeRemarks!: string;

  @ApiProperty({ type: String })
  createdAt!: string;

  @ApiProperty({ type: String })
  updatedAt!: string;
}

export class TriageTriageEntryListResponseDtoDataItemDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  patientId!: string;

  @ApiProperty({ type: String })
  firstName!: string;

  @ApiProperty({ type: String })
  lastName!: string;

  @ApiProperty({ type: String })
  gender!: string;

  @ApiProperty({ type: String })
  estimatedAge!: string;

  @ApiProperty({ type: String })
  arrivalMode!: string;

  @ApiProperty({ type: String })
  broughtBy!: string;

  @ApiProperty({ type: Boolean })
  isPoliceCase!: boolean;

  @ApiProperty({ type: String })
  chiefComplaint!: string;

  @ApiProperty({ type: Number })
  acuityLevel!: number;

  @ApiProperty({ type: String })
  colorCode!: string;

  @ApiProperty({ type: String })
  triagedBy!: string;

  @ApiProperty({ type: String })
  triagedAt!: string;

  @ApiProperty({ type: String })
  status!: string;

  @ApiProperty({ type: String })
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
