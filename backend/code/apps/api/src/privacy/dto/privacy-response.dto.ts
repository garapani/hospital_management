import { ApiProperty } from '@nestjs/swagger';

export class PrivacyPaginationMetaDto {
  @ApiProperty({ type: Number })
  total!: number;

  @ApiProperty({ type: Number })
  page!: number;

  @ApiProperty({ type: Number })
  limit!: number;

  @ApiProperty({ type: Number })
  totalPages!: number;
}

export class DataSubjectRequestResponseDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  patientId!: string;

  @ApiProperty({
    enum: ['Access', 'Correction'],
    description:
      'Correction is the DPDP-request marker; completing one writes a patients audit marker linking to this request',
  })
  requestType!: string;

  @ApiProperty({ enum: ['Open', 'InProgress', 'Completed', 'Rejected'] })
  status!: string;

  @ApiProperty({ type: String })
  requesterName!: string;

  @ApiProperty({ type: String, nullable: true })
  requesterRelationship!: string | null;

  @ApiProperty({ type: String, nullable: true })
  requesterContact!: string | null;

  @ApiProperty({ type: String })
  description!: string;

  @ApiProperty({ type: String, nullable: true })
  resolution!: string | null;

  @ApiProperty({ type: String, nullable: true })
  resolvedBy!: string | null;

  @ApiProperty({ type: String, nullable: true })
  resolvedAt!: string | null;

  @ApiProperty({ type: String, nullable: true })
  createdBy!: string | null;

  @ApiProperty({ type: String, nullable: true })
  updatedBy!: string | null;

  @ApiProperty({ type: String })
  createdAt!: string;

  @ApiProperty({ type: String })
  updatedAt!: string;
}

export class DataSubjectRequestListResponseDto {
  @ApiProperty({ type: () => [DataSubjectRequestResponseDto] })
  data!: DataSubjectRequestResponseDto[];

  @ApiProperty({ type: PrivacyPaginationMetaDto })
  meta!: PrivacyPaginationMetaDto;
}

export class GrievanceResponseDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  patientId!: string;

  @ApiProperty({ type: String })
  subject!: string;

  @ApiProperty({ type: String })
  description!: string;

  @ApiProperty({ enum: ['Open', 'InProgress', 'Resolved', 'Rejected'] })
  status!: string;

  @ApiProperty({ type: String })
  requesterName!: string;

  @ApiProperty({ type: String, nullable: true })
  requesterRelationship!: string | null;

  @ApiProperty({ type: String, nullable: true })
  requesterContact!: string | null;

  @ApiProperty({ type: String, nullable: true })
  resolution!: string | null;

  @ApiProperty({ type: String, nullable: true })
  resolvedBy!: string | null;

  @ApiProperty({ type: String, nullable: true })
  resolvedAt!: string | null;

  @ApiProperty({ type: String, nullable: true })
  createdBy!: string | null;

  @ApiProperty({ type: String, nullable: true })
  updatedBy!: string | null;

  @ApiProperty({ type: String })
  createdAt!: string;

  @ApiProperty({ type: String })
  updatedAt!: string;
}

export class GrievanceListResponseDto {
  @ApiProperty({ type: () => [GrievanceResponseDto] })
  data!: GrievanceResponseDto[];

  @ApiProperty({ type: PrivacyPaginationMetaDto })
  meta!: PrivacyPaginationMetaDto;
}
