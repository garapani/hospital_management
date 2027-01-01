import { ApiProperty } from '@nestjs/swagger';

export class OrdersOrderWithItemsResponseDtoItemsItemDto {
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

export class OrdersOrderWithItemsResponseDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  patientId!: string;

  @ApiProperty({ type: String })
  sourceAppointmentId!: string;

  @ApiProperty({ type: String })
  sourceAdmissionId!: string;

  @ApiProperty({ type: String })
  orderedBy!: string;

  @ApiProperty({ type: String })
  orderedAt!: string;

  @ApiProperty({ type: String })
  notes!: string;

  @ApiProperty({ type: String })
  createdAt!: string;

  @ApiProperty({ type: String })
  updatedAt!: string;

  @ApiProperty({ type: () => [OrdersOrderWithItemsResponseDtoItemsItemDto] })
  items!: OrdersOrderWithItemsResponseDtoItemsItemDto[];
}

export class OrdersOrderListResponseDtoDataItemDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  patientId!: string;

  @ApiProperty({ type: String })
  sourceAppointmentId!: string;

  @ApiProperty({ type: String })
  sourceAdmissionId!: string;

  @ApiProperty({ type: String })
  orderedBy!: string;

  @ApiProperty({ type: String })
  orderedAt!: string;

  @ApiProperty({ type: String })
  notes!: string;

  @ApiProperty({ type: String })
  createdAt!: string;

  @ApiProperty({ type: String })
  updatedAt!: string;
}

export class OrdersOrderListResponseDtoMetaDto {
  @ApiProperty({ type: Number })
  total!: number;

  @ApiProperty({ type: Number })
  page!: number;

  @ApiProperty({ type: Number })
  limit!: number;

  @ApiProperty({ type: Number })
  totalPages!: number;
}

export class OrdersOrderListResponseDto {
  @ApiProperty({ type: () => [OrdersOrderListResponseDtoDataItemDto] })
  data!: OrdersOrderListResponseDtoDataItemDto[];

  @ApiProperty({ type: () => OrdersOrderListResponseDtoMetaDto })
  meta!: OrdersOrderListResponseDtoMetaDto;
}

export class OrdersOrderItemResponseDto {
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
