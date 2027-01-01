import { ApiProperty } from '@nestjs/swagger';

export class SsuCaseListResultResponseDtoDataItemDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  caseNumber!: string;

  @ApiProperty({ type: String })
  patientId!: string;

  @ApiProperty({ type: String })
  caseType!: string;

  @ApiProperty({ type: String, nullable: true })
  eligibilityNotes!: string;

  @ApiProperty({ type: Number })
  subsidyPercent!: number;

  @ApiProperty({ enum: ['Open', 'Closed', 'Approved', 'Rejected'] })
  status!: 'Open' | 'Closed' | 'Approved' | 'Rejected';

  @ApiProperty({ type: String })
  appliedBy!: string;

  @ApiProperty({ type: String, nullable: true })
  approvedBy!: string;

  @ApiProperty({ type: String, nullable: true })
  approvedAt!: string;

  @ApiProperty({ type: String, nullable: true })
  decisionNotes!: string;

  @ApiProperty({ type: String, required: false })
  createdAt?: string;

  @ApiProperty({ type: String, required: false })
  updatedAt?: string;
}

export class SsuCaseListResultResponseDtoMetaDto {
  @ApiProperty({ type: Number })
  total!: number;

  @ApiProperty({ type: Number })
  page!: number;

  @ApiProperty({ type: Number })
  limit!: number;

  @ApiProperty({ type: Number })
  totalPages!: number;
}

export class SsuCaseListResultResponseDto {
  @ApiProperty({ type: () => [SsuCaseListResultResponseDtoDataItemDto] })
  data!: SsuCaseListResultResponseDtoDataItemDto[];

  @ApiProperty({ type: () => SsuCaseListResultResponseDtoMetaDto })
  meta!: SsuCaseListResultResponseDtoMetaDto;
}

export class SsuSsuCaseResponseDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  caseNumber!: string;

  @ApiProperty({ type: String })
  patientId!: string;

  @ApiProperty({ type: String })
  caseType!: string;

  @ApiProperty({ type: String, nullable: true })
  eligibilityNotes!: string;

  @ApiProperty({ type: Number })
  subsidyPercent!: number;

  @ApiProperty({ enum: ['Open', 'Closed', 'Approved', 'Rejected'] })
  status!: 'Open' | 'Closed' | 'Approved' | 'Rejected';

  @ApiProperty({ type: String })
  appliedBy!: string;

  @ApiProperty({ type: String, nullable: true })
  approvedBy!: string;

  @ApiProperty({ type: String, nullable: true })
  approvedAt!: string;

  @ApiProperty({ type: String, nullable: true })
  decisionNotes!: string;

  @ApiProperty({ type: String, required: false })
  createdAt?: string;

  @ApiProperty({ type: String, required: false })
  updatedAt?: string;
}
