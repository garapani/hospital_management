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

  @ApiProperty({ type: String })
  completedBy!: string;

  @ApiProperty({ type: String })
  completedAt!: string;

  @ApiProperty({ type: String })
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

  @ApiProperty({ type: String })
  patientId!: string;

  @ApiProperty({ type: String })
  imagingItemId!: string;

  @ApiProperty({ type: String })
  requisitionNumber!: string;

  @ApiProperty({ type: String })
  status!: string;

  @ApiProperty({ type: String })
  scannedBy!: string;

  @ApiProperty({ type: String })
  scannedAt!: string;

  @ApiProperty({ type: String })
  reportText!: string;

  @ApiProperty({ type: String })
  indication!: string;

  @ApiProperty({ type: String })
  performerId!: string;

  @ApiProperty({ type: String })
  reportEnteredBy!: string;

  @ApiProperty({ type: String })
  reportEnteredAt!: string;

  @ApiProperty({ type: String })
  verifiedBy!: string;

  @ApiProperty({ type: String })
  verifiedAt!: string;

  @ApiProperty({ type: String })
  cancelReason!: string;

  @ApiProperty({ type: String })
  createdAt!: string;

  @ApiProperty({ type: String })
  updatedAt!: string;

  @ApiProperty({
    type: () =>
      RadiologyWorkflowRadiologyRequisitionsListResponseDtoDataItemDtoOrderItemDto,
    required: false,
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

  @ApiProperty({ type: String })
  completedBy!: string;

  @ApiProperty({ type: String })
  completedAt!: string;

  @ApiProperty({ type: String })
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

  @ApiProperty({ type: String })
  patientId!: string;

  @ApiProperty({ type: String })
  imagingItemId!: string;

  @ApiProperty({ type: String })
  requisitionNumber!: string;

  @ApiProperty({ type: String })
  status!: string;

  @ApiProperty({ type: String })
  scannedBy!: string;

  @ApiProperty({ type: String })
  scannedAt!: string;

  @ApiProperty({ type: String })
  reportText!: string;

  @ApiProperty({ type: String })
  indication!: string;

  @ApiProperty({ type: String })
  performerId!: string;

  @ApiProperty({ type: String })
  reportEnteredBy!: string;

  @ApiProperty({ type: String })
  reportEnteredAt!: string;

  @ApiProperty({ type: String })
  verifiedBy!: string;

  @ApiProperty({ type: String })
  verifiedAt!: string;

  @ApiProperty({ type: String })
  cancelReason!: string;

  @ApiProperty({ type: String })
  createdAt!: string;

  @ApiProperty({ type: String })
  updatedAt!: string;

  @ApiProperty({
    type: () => RadiologyWorkflowRadiologyRequisitionResponseDtoOrderItemDto,
    required: false,
  })
  orderItem?: RadiologyWorkflowRadiologyRequisitionResponseDtoOrderItemDto;
}
