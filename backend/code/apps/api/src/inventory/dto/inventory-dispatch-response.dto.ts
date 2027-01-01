import { ApiProperty } from '@nestjs/swagger';

export class InventoryDispatchStockRequisitionItemResponseDto {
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
