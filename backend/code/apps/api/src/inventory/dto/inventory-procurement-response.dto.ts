import { ApiProperty } from '@nestjs/swagger';

export class InventoryProcurementLowStockItemResponseDto {
  @ApiProperty({ type: String })
  itemId!: string;

  @ApiProperty({ type: String })
  code!: string;

  @ApiProperty({ type: String })
  name!: string;

  @ApiProperty({ type: String })
  reorderLevel!: string;

  @ApiProperty({ type: String })
  minimumStock!: string;

  @ApiProperty({ type: String })
  availableQuantity!: string;
}

export class InventoryProcurementPurchaseOrderListResponseDtoDataItemDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  vendorId!: string;

  @ApiProperty({ type: String })
  purchaseOrderNumber!: string;

  @ApiProperty({ type: String })
  orderedBy!: string;

  @ApiProperty({ type: String })
  orderedAt!: string;

  @ApiProperty({
    enum: ['Cancelled', 'Ordered', 'PartiallyReceived', 'Received'],
  })
  status!: 'Cancelled' | 'Ordered' | 'PartiallyReceived' | 'Received';

  @ApiProperty({ type: String, nullable: true })
  notes!: string;

  @ApiProperty({ type: String, nullable: true })
  cancelReason!: string;

  @ApiProperty({ type: String })
  createdAt!: string;

  @ApiProperty({ type: String })
  updatedAt!: string;
}

export class InventoryProcurementPurchaseOrderListResponseDtoMetaDto {
  @ApiProperty({ type: Number })
  total!: number;

  @ApiProperty({ type: Number })
  page!: number;

  @ApiProperty({ type: Number })
  limit!: number;

  @ApiProperty({ type: Number })
  totalPages!: number;
}

export class InventoryProcurementPurchaseOrderListResponseDto {
  @ApiProperty({
    type: () => [InventoryProcurementPurchaseOrderListResponseDtoDataItemDto],
  })
  data!: InventoryProcurementPurchaseOrderListResponseDtoDataItemDto[];

  @ApiProperty({
    type: () => InventoryProcurementPurchaseOrderListResponseDtoMetaDto,
  })
  meta!: InventoryProcurementPurchaseOrderListResponseDtoMetaDto;
}

export class InventoryProcurementPurchaseOrderDetailResponseDtoItemsItemDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  purchaseOrderId!: string;

  @ApiProperty({ type: String })
  itemId!: string;

  @ApiProperty({ type: String })
  orderedQuantity!: string;

  @ApiProperty({ type: String })
  receivedQuantity!: string;

  @ApiProperty({ type: String })
  unitCost!: string;

  @ApiProperty({ type: String })
  createdAt!: string;

  @ApiProperty({ type: String })
  updatedAt!: string;
}

export class InventoryProcurementPurchaseOrderDetailResponseDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  vendorId!: string;

  @ApiProperty({ type: String })
  purchaseOrderNumber!: string;

  @ApiProperty({ type: String })
  orderedBy!: string;

  @ApiProperty({ type: String })
  orderedAt!: string;

  @ApiProperty({
    enum: ['Cancelled', 'Ordered', 'PartiallyReceived', 'Received'],
  })
  status!: 'Cancelled' | 'Ordered' | 'PartiallyReceived' | 'Received';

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
      InventoryProcurementPurchaseOrderDetailResponseDtoItemsItemDto,
    ],
  })
  items!: InventoryProcurementPurchaseOrderDetailResponseDtoItemsItemDto[];
}

export class InventoryProcurementPurchaseOrderItemResponseDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  purchaseOrderId!: string;

  @ApiProperty({ type: String })
  itemId!: string;

  @ApiProperty({ type: String })
  orderedQuantity!: string;

  @ApiProperty({ type: String })
  receivedQuantity!: string;

  @ApiProperty({ type: String })
  unitCost!: string;

  @ApiProperty({ type: String })
  createdAt!: string;

  @ApiProperty({ type: String })
  updatedAt!: string;
}
