import { ApiProperty } from '@nestjs/swagger';

export class MarketingReferralSourceResponseDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  name!: string;

  @ApiProperty({
    enum: ['Doctor', 'Walk-in', 'Advertising', 'Social Media', 'Other'],
  })
  sourceType!: 'Doctor' | 'Walk-in' | 'Advertising' | 'Social Media' | 'Other';

  @ApiProperty({ type: Boolean })
  isActive!: boolean;

  @ApiProperty({ type: String, required: false })
  createdAt?: string;

  @ApiProperty({ type: String, required: false })
  updatedAt?: string;

  @ApiProperty({ type: String, required: false, nullable: true })
  deletedAt?: string;
}

export class MarketingReferralListResultResponseDtoDataItemDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  patientId!: string;

  @ApiProperty({ type: String })
  sourceId!: string;

  @ApiProperty({ type: String, nullable: true })
  referredByDoctorId!: string;

  @ApiProperty({ type: String })
  referredAt!: string;

  @ApiProperty({ type: String, nullable: true })
  notes!: string;

  @ApiProperty({ type: String })
  recordedBy!: string;

  @ApiProperty({ type: String })
  createdAt!: string;
}

export class MarketingReferralListResultResponseDtoMetaDto {
  @ApiProperty({ type: Number })
  total!: number;

  @ApiProperty({ type: Number })
  page!: number;

  @ApiProperty({ type: Number })
  limit!: number;

  @ApiProperty({ type: Number })
  totalPages!: number;
}

export class MarketingReferralListResultResponseDto {
  @ApiProperty({
    type: () => [MarketingReferralListResultResponseDtoDataItemDto],
  })
  data!: MarketingReferralListResultResponseDtoDataItemDto[];

  @ApiProperty({ type: () => MarketingReferralListResultResponseDtoMetaDto })
  meta!: MarketingReferralListResultResponseDtoMetaDto;
}

export class MarketingPatientReferralResponseDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  patientId!: string;

  @ApiProperty({ type: String })
  sourceId!: string;

  @ApiProperty({ type: String, nullable: true })
  referredByDoctorId!: string;

  @ApiProperty({ type: String })
  referredAt!: string;

  @ApiProperty({ type: String, nullable: true })
  notes!: string;

  @ApiProperty({ type: String })
  recordedBy!: string;

  @ApiProperty({ type: String })
  createdAt!: string;
}
