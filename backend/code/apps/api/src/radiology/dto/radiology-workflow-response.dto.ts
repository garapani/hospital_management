import { ApiProperty } from '@nestjs/swagger';

export class RadiologyWorkflowRadiologyRequisitionsListResponseDtoDataItemDtoOrderItemDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  orderId!: string;

  @ApiProperty({ type: String })
  itemType!: string;

  @ApiProperty({ type: String })
  itemDescription!: string;

  @ApiProperty({ type: String })
  priority!: string;

  @ApiProperty({ type: String })
  status!: string;

  @ApiProperty({ type: String, nullable: true })
  completedBy!: string;

  @ApiProperty({ type: String, nullable: true })
  completedAt!: string;

  @ApiProperty({ type: String, nullable: true })
  cancelReason!: string;

  @ApiProperty({ type: String })
  createdAt!: string;

  @ApiProperty({ type: String })
  updatedAt!: string;
}

export class RadiologyWorkflowRadiologyRequisitionsListResponseDtoDataItemDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  orderItemId!: string;

  @ApiProperty({ type: String, nullable: true })
  patientId!: string;

  @ApiProperty({ type: String })
  imagingItemId!: string;

  @ApiProperty({ type: String })
  requisitionNumber!: string;

  @ApiProperty({ type: String })
  status!: string;

  @ApiProperty({ type: String, nullable: true })
  scannedBy!: string;

  @ApiProperty({ type: String, nullable: true })
  scannedAt!: string;

  @ApiProperty({ type: String, nullable: true })
  reportText!: string;

  @ApiProperty({ type: String, nullable: true })
  indication!: string;

  @ApiProperty({ type: String, nullable: true })
  performerId!: string;

  @ApiProperty({ type: String, nullable: true })
  reportEnteredBy!: string;

  @ApiProperty({ type: String, nullable: true })
  reportEnteredAt!: string;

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

  @ApiProperty({
    type: () =>
      RadiologyWorkflowRadiologyRequisitionsListResponseDtoDataItemDtoOrderItemDto,
    required: false,
    nullable: true,
  })
  orderItem?: RadiologyWorkflowRadiologyRequisitionsListResponseDtoDataItemDtoOrderItemDto;
}

export class RadiologyWorkflowRadiologyRequisitionsListResponseDtoMetaDto {
  @ApiProperty({ type: Number })
  total!: number;

  @ApiProperty({ type: Number })
  page!: number;

  @ApiProperty({ type: Number })
  limit!: number;

  @ApiProperty({ type: Number })
  totalPages!: number;
}

export class RadiologyWorkflowRadiologyRequisitionsListResponseDto {
  @ApiProperty({
    type: () => [
      RadiologyWorkflowRadiologyRequisitionsListResponseDtoDataItemDto,
    ],
  })
  data!: RadiologyWorkflowRadiologyRequisitionsListResponseDtoDataItemDto[];

  @ApiProperty({
    type: () => RadiologyWorkflowRadiologyRequisitionsListResponseDtoMetaDto,
  })
  meta!: RadiologyWorkflowRadiologyRequisitionsListResponseDtoMetaDto;
}

export class RadiologyWorkflowRadiologyRequisitionResponseDtoOrderItemDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  orderId!: string;

  @ApiProperty({ type: String })
  itemType!: string;

  @ApiProperty({ type: String })
  itemDescription!: string;

  @ApiProperty({ type: String })
  priority!: string;

  @ApiProperty({ type: String })
  status!: string;

  @ApiProperty({ type: String, nullable: true })
  completedBy!: string;

  @ApiProperty({ type: String, nullable: true })
  completedAt!: string;

  @ApiProperty({ type: String, nullable: true })
  cancelReason!: string;

  @ApiProperty({ type: String })
  createdAt!: string;

  @ApiProperty({ type: String })
  updatedAt!: string;
}

export class RadiologyWorkflowRadiologyRequisitionResponseDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  orderItemId!: string;

  @ApiProperty({ type: String, nullable: true })
  patientId!: string;

  @ApiProperty({ type: String })
  imagingItemId!: string;

  @ApiProperty({ type: String })
  requisitionNumber!: string;

  @ApiProperty({ type: String })
  status!: string;

  @ApiProperty({ type: String, nullable: true })
  scannedBy!: string;

  @ApiProperty({ type: String, nullable: true })
  scannedAt!: string;

  @ApiProperty({ type: String, nullable: true })
  reportText!: string;

  @ApiProperty({ type: String, nullable: true })
  indication!: string;

  @ApiProperty({ type: String, nullable: true })
  performerId!: string;

  @ApiProperty({ type: String, nullable: true })
  reportEnteredBy!: string;

  @ApiProperty({ type: String, nullable: true })
  reportEnteredAt!: string;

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

  @ApiProperty({
    type: () => RadiologyWorkflowRadiologyRequisitionResponseDtoOrderItemDto,
    required: false,
    nullable: true,
  })
  orderItem?: RadiologyWorkflowRadiologyRequisitionResponseDtoOrderItemDto;
}
