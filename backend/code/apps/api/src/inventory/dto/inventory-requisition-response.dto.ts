import { ApiProperty } from '@nestjs/swagger';

export class InventoryRequisitionStockRequisitionDetailResponseDtoItemsItemDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  requisitionId!: string;

  @ApiProperty({ type: String })
  itemId!: string;

  @ApiProperty({ type: String })
  requestedQuantity!: string;

  @ApiProperty({ type: String })
  fulfilledQuantity!: string;

  @ApiProperty({ type: String })
  createdAt!: string;

  @ApiProperty({ type: String })
  updatedAt!: string;
}

export class InventoryRequisitionStockRequisitionDetailResponseDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  departmentId!: string;

  @ApiProperty({ type: String })
  requestedBy!: string;

  @ApiProperty({ type: String })
  requisitionNumber!: string;

  @ApiProperty({
    enum: ['Cancelled', 'Pending', 'PartiallyFulfilled', 'Fulfilled'],
  })
  status!: 'Cancelled' | 'Pending' | 'PartiallyFulfilled' | 'Fulfilled';

  @ApiProperty({ type: String, nullable: true })
  notes!: string;

  @ApiProperty({ type: String, nullable: true })
  cancelReason!: string;

  @ApiProperty({ type: String })
  createdAt!: string;

  @ApiProperty({ type: String })
  updatedAt!: string;

  @ApiProperty({
    type: () => [
      InventoryRequisitionStockRequisitionDetailResponseDtoItemsItemDto,
    ],
  })
  items!: InventoryRequisitionStockRequisitionDetailResponseDtoItemsItemDto[];
}

export class InventoryRequisitionStockRequisitionListResponseDtoDataItemDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  departmentId!: string;

  @ApiProperty({ type: String })
  requestedBy!: string;

  @ApiProperty({ type: String })
  requisitionNumber!: string;

  @ApiProperty({
    enum: ['Cancelled', 'Pending', 'PartiallyFulfilled', 'Fulfilled'],
  })
  status!: 'Cancelled' | 'Pending' | 'PartiallyFulfilled' | 'Fulfilled';

  @ApiProperty({ type: String, nullable: true })
  notes!: string;

  @ApiProperty({ type: String, nullable: true })
  cancelReason!: string;

  @ApiProperty({ type: String })
  createdAt!: string;

  @ApiProperty({ type: String })
  updatedAt!: string;
}

export class InventoryRequisitionStockRequisitionListResponseDtoMetaDto {
  @ApiProperty({ type: Number })
  total!: number;

  @ApiProperty({ type: Number })
  page!: number;

  @ApiProperty({ type: Number })
  limit!: number;

  @ApiProperty({ type: Number })
  totalPages!: number;
}

export class InventoryRequisitionStockRequisitionListResponseDto {
  @ApiProperty({
    type: () => [
      InventoryRequisitionStockRequisitionListResponseDtoDataItemDto,
    ],
  })
  data!: InventoryRequisitionStockRequisitionListResponseDtoDataItemDto[];

  @ApiProperty({
    type: () => InventoryRequisitionStockRequisitionListResponseDtoMetaDto,
  })
  meta!: InventoryRequisitionStockRequisitionListResponseDtoMetaDto;
}
