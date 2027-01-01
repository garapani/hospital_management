import { ApiProperty } from '@nestjs/swagger';

export class PharmacyDispensingPharmacyDispensingListResponseDtoDataItemDtoOrderItemDto {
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

export class PharmacyDispensingPharmacyDispensingListResponseDtoDataItemDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  orderItemId!: string;

  @ApiProperty({ type: String, required: false })
  patientId?: string;

  @ApiProperty({ type: String })
  inventoryItemId!: string;

  @ApiProperty({ type: String })
  dispensingNumber!: string;

  @ApiProperty({ type: String })
  quantity!: string;

  @ApiProperty({ enum: ['Cancelled', 'Pending', 'Dispensed', 'Reversed'] })
  status!: 'Cancelled' | 'Pending' | 'Dispensed' | 'Reversed';

  @ApiProperty({ type: String })
  dispensedBy!: string;

  @ApiProperty({ type: String })
  dispensedAt!: string;

  @ApiProperty({ type: String })
  cancelReason!: string;

  @ApiProperty({ type: String })
  reversedBy!: string;

  @ApiProperty({ type: String })
  reversedAt!: string;

  @ApiProperty({ type: String })
  reversalReason!: string;

  @ApiProperty({ type: String })
  createdAt!: string;

  @ApiProperty({ type: String })
  updatedAt!: string;

  @ApiProperty({
    type: () =>
      PharmacyDispensingPharmacyDispensingListResponseDtoDataItemDtoOrderItemDto,
    required: false,
  })
  orderItem?: PharmacyDispensingPharmacyDispensingListResponseDtoDataItemDtoOrderItemDto;
}

export class PharmacyDispensingPharmacyDispensingListResponseDtoMetaDto {
  @ApiProperty({ type: Number })
  total!: number;

  @ApiProperty({ type: Number })
  page!: number;

  @ApiProperty({ type: Number })
  limit!: number;

  @ApiProperty({ type: Number })
  totalPages!: number;
}

export class PharmacyDispensingPharmacyDispensingListResponseDto {
  @ApiProperty({
    type: () => [
      PharmacyDispensingPharmacyDispensingListResponseDtoDataItemDto,
    ],
  })
  data!: PharmacyDispensingPharmacyDispensingListResponseDtoDataItemDto[];

  @ApiProperty({
    type: () => PharmacyDispensingPharmacyDispensingListResponseDtoMetaDto,
  })
  meta!: PharmacyDispensingPharmacyDispensingListResponseDtoMetaDto;
}

export class PharmacyDispensingPendingPharmacyItemListResponseDtoDataItemDto {
  @ApiProperty({ type: String })
  patientId!: string;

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

export class PharmacyDispensingPendingPharmacyItemListResponseDtoMetaDto {
  @ApiProperty({ type: Number })
  total!: number;

  @ApiProperty({ type: Number })
  page!: number;

  @ApiProperty({ type: Number })
  limit!: number;

  @ApiProperty({ type: Number })
  totalPages!: number;
}

export class PharmacyDispensingPendingPharmacyItemListResponseDto {
  @ApiProperty({
    type: () => [
      PharmacyDispensingPendingPharmacyItemListResponseDtoDataItemDto,
    ],
  })
  data!: PharmacyDispensingPendingPharmacyItemListResponseDtoDataItemDto[];

  @ApiProperty({
    type: () => PharmacyDispensingPendingPharmacyItemListResponseDtoMetaDto,
  })
  meta!: PharmacyDispensingPendingPharmacyItemListResponseDtoMetaDto;
}

export class PharmacyDispensingPharmacyDispensingResponseDtoOrderItemDto {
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

export class PharmacyDispensingPharmacyDispensingResponseDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  orderItemId!: string;

  @ApiProperty({ type: String, required: false })
  patientId?: string;

  @ApiProperty({ type: String })
  inventoryItemId!: string;

  @ApiProperty({ type: String })
  dispensingNumber!: string;

  @ApiProperty({ type: String })
  quantity!: string;

  @ApiProperty({ enum: ['Cancelled', 'Pending', 'Dispensed', 'Reversed'] })
  status!: 'Cancelled' | 'Pending' | 'Dispensed' | 'Reversed';

  @ApiProperty({ type: String })
  dispensedBy!: string;

  @ApiProperty({ type: String })
  dispensedAt!: string;

  @ApiProperty({ type: String })
  cancelReason!: string;

  @ApiProperty({ type: String })
  reversedBy!: string;

  @ApiProperty({ type: String })
  reversedAt!: string;

  @ApiProperty({ type: String })
  reversalReason!: string;

  @ApiProperty({ type: String })
  createdAt!: string;

  @ApiProperty({ type: String })
  updatedAt!: string;

  @ApiProperty({
    type: () => PharmacyDispensingPharmacyDispensingResponseDtoOrderItemDto,
    required: false,
  })
  orderItem?: PharmacyDispensingPharmacyDispensingResponseDtoOrderItemDto;
}
