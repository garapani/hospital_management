import { ApiProperty } from '@nestjs/swagger';

export class LabWorkflowLabRequisitionListResponseDtoDataItemDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  orderItemId!: string;

  @ApiProperty({ type: String, nullable: true })
  patientId!: string;

  @ApiProperty({ type: String })
  testId!: string;

  @ApiProperty({ type: String })
  requisitionNumber!: string;

  @ApiProperty({ type: String })
  specimenType!: string;

  @ApiProperty({
    enum: [
      'Cancelled',
      'Pending',
      'SampleCollected',
      'ResultsEntered',
      'Verified',
    ],
  })
  status!:
    'Cancelled' | 'Pending' | 'SampleCollected' | 'ResultsEntered' | 'Verified';

  @ApiProperty({ type: String, nullable: true })
  sampleCollectedBy!: string;

  @ApiProperty({ type: String, nullable: true })
  sampleCollectedAt!: string;

  @ApiProperty({ type: String, nullable: true })
  verifiedBy!: string;

  @ApiProperty({ type: String, nullable: true })
  verifiedAt!: string;

  @ApiProperty({ type: String, nullable: true })
  cancelReason!: string;

  @ApiProperty({ type: String })
  createdAt!: string;

  @ApiProperty({ type: String })
  updatedAt!: string;
}

export class LabWorkflowLabRequisitionListResponseDtoMetaDto {
  @ApiProperty({ type: Number })
  total!: number;

  @ApiProperty({ type: Number })
  page!: number;

  @ApiProperty({ type: Number })
  limit!: number;

  @ApiProperty({ type: Number })
  totalPages!: number;
}

export class LabWorkflowLabRequisitionListResponseDto {
  @ApiProperty({
    type: () => [LabWorkflowLabRequisitionListResponseDtoDataItemDto],
  })
  data!: LabWorkflowLabRequisitionListResponseDtoDataItemDto[];

  @ApiProperty({ type: () => LabWorkflowLabRequisitionListResponseDtoMetaDto })
  meta!: LabWorkflowLabRequisitionListResponseDtoMetaDto;
}

export class LabWorkflowLabRequisitionResponseDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  orderItemId!: string;

  @ApiProperty({ type: String, nullable: true })
  patientId!: string;

  @ApiProperty({ type: String })
  testId!: string;

  @ApiProperty({ type: String })
  requisitionNumber!: string;

  @ApiProperty({ type: String })
  specimenType!: string;

  @ApiProperty({
    enum: [
      'Cancelled',
      'Pending',
      'SampleCollected',
      'ResultsEntered',
      'Verified',
    ],
  })
  status!:
    'Cancelled' | 'Pending' | 'SampleCollected' | 'ResultsEntered' | 'Verified';

  @ApiProperty({ type: String, nullable: true })
  sampleCollectedBy!: string;

  @ApiProperty({ type: String, nullable: true })
  sampleCollectedAt!: string;

  @ApiProperty({ type: String, nullable: true })
  verifiedBy!: string;

  @ApiProperty({ type: String, nullable: true })
  verifiedAt!: string;

  @ApiProperty({ type: String, nullable: true })
  cancelReason!: string;

  @ApiProperty({ type: String })
  createdAt!: string;

  @ApiProperty({ type: String })
  updatedAt!: string;
}

export class LabWorkflowLabResultResponseDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  requisitionId!: string;

  @ApiProperty({ type: String })
  componentId!: string;

  @ApiProperty({ type: String })
  value!: string;

  @ApiProperty({ type: Boolean })
  isAbnormal!: boolean;

  @ApiProperty({ type: String })
  enteredBy!: string;

  @ApiProperty({ type: String })
  enteredAt!: string;
}
