import { ApiProperty } from '@nestjs/swagger';

export class WardSupplyWardStockBalanceListResponseDtoDataItemDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  departmentId!: string;

  @ApiProperty({ type: String })
  itemId!: string;

  @ApiProperty({ type: Number })
  availableQuantity!: number;
}

export class WardSupplyWardStockBalanceListResponseDtoMetaDto {
  @ApiProperty({ type: Number })
  total!: number;

  @ApiProperty({ type: Number })
  page!: number;

  @ApiProperty({ type: Number })
  limit!: number;

  @ApiProperty({ type: Number })
  totalPages!: number;
}

export class WardSupplyWardStockBalanceListResponseDto {
  @ApiProperty({
    type: () => [WardSupplyWardStockBalanceListResponseDtoDataItemDto],
  })
  data!: WardSupplyWardStockBalanceListResponseDtoDataItemDto[];

  @ApiProperty({ type: () => WardSupplyWardStockBalanceListResponseDtoMetaDto })
  meta!: WardSupplyWardStockBalanceListResponseDtoMetaDto;
}

export class WardSupplyWardStockTransactionListResponseDtoDataItemDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  departmentId!: string;

  @ApiProperty({ type: String })
  itemId!: string;

  @ApiProperty({ enum: ['Receive', 'Consume'] })
  transactionType!: 'Receive' | 'Consume';

  @ApiProperty({ type: Number })
  quantity!: number;

  @ApiProperty({ type: String, nullable: true })
  patientId!: string;

  @ApiProperty({ type: String, nullable: true })
  admissionId!: string;

  @ApiProperty({ type: String })
  performedBy!: string;

  @ApiProperty({ type: String })
  performedAt!: string;

  @ApiProperty({ type: String, nullable: true })
  remarks!: string;
}

export class WardSupplyWardStockTransactionListResponseDtoMetaDto {
  @ApiProperty({ type: Number })
  total!: number;

  @ApiProperty({ type: Number })
  page!: number;

  @ApiProperty({ type: Number })
  limit!: number;

  @ApiProperty({ type: Number })
  totalPages!: number;
}

export class WardSupplyWardStockTransactionListResponseDto {
  @ApiProperty({
    type: () => [WardSupplyWardStockTransactionListResponseDtoDataItemDto],
  })
  data!: WardSupplyWardStockTransactionListResponseDtoDataItemDto[];

  @ApiProperty({
    type: () => WardSupplyWardStockTransactionListResponseDtoMetaDto,
  })
  meta!: WardSupplyWardStockTransactionListResponseDtoMetaDto;
}

export class WardSupplyWardStockBalanceResponseDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  departmentId!: string;

  @ApiProperty({ type: String })
  itemId!: string;

  @ApiProperty({ type: Number })
  availableQuantity!: number;
}
