import { ApiProperty } from '@nestjs/swagger';

export class CashierShiftCashierShiftResponseDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  openedBy!: string;

  @ApiProperty({ type: String })
  openedAt!: string;

  @ApiProperty({ type: Number })
  floatAmount!: number;

  @ApiProperty({ enum: ['Open', 'Closed'] })
  status!: 'Open' | 'Closed';

  @ApiProperty({ type: String, nullable: true })
  closedBy!: string;

  @ApiProperty({ type: String, nullable: true })
  closedAt!: string;

  @ApiProperty({ type: Object, nullable: true })
  cashDenominationCounts!: Record<string, unknown>;

  @ApiProperty({ type: Number, nullable: true })
  cashDeclaredTotal!: number;

  @ApiProperty({ type: Object, nullable: true })
  modeDeclaredTotals!: Record<string, unknown>;

  @ApiProperty({ type: String, nullable: true })
  notes!: string;

  @ApiProperty({ type: String })
  createdAt!: string;

  @ApiProperty({ type: String })
  updatedAt!: string;
}

export class CashierShiftCashierShiftListResponseDtoDataItemDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  openedBy!: string;

  @ApiProperty({ type: String })
  openedAt!: string;

  @ApiProperty({ type: Number })
  floatAmount!: number;

  @ApiProperty({ enum: ['Open', 'Closed'] })
  status!: 'Open' | 'Closed';

  @ApiProperty({ type: String, nullable: true })
  closedBy!: string;

  @ApiProperty({ type: String, nullable: true })
  closedAt!: string;

  @ApiProperty({ type: Object, nullable: true })
  cashDenominationCounts!: Record<string, unknown>;

  @ApiProperty({ type: Number, nullable: true })
  cashDeclaredTotal!: number;

  @ApiProperty({ type: Object, nullable: true })
  modeDeclaredTotals!: Record<string, unknown>;

  @ApiProperty({ type: String, nullable: true })
  notes!: string;

  @ApiProperty({ type: String })
  createdAt!: string;

  @ApiProperty({ type: String })
  updatedAt!: string;
}

export class CashierShiftCashierShiftListResponseDtoMetaDto {
  @ApiProperty({ type: Number })
  total!: number;

  @ApiProperty({ type: Number })
  page!: number;

  @ApiProperty({ type: Number })
  limit!: number;

  @ApiProperty({ type: Number })
  totalPages!: number;
}

export class CashierShiftCashierShiftListResponseDto {
  @ApiProperty({
    type: () => [CashierShiftCashierShiftListResponseDtoDataItemDto],
  })
  data!: CashierShiftCashierShiftListResponseDtoDataItemDto[];

  @ApiProperty({ type: () => CashierShiftCashierShiftListResponseDtoMetaDto })
  meta!: CashierShiftCashierShiftListResponseDtoMetaDto;
}

export class CashierShiftShiftReconciliationResponseDtoShiftDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  openedBy!: string;

  @ApiProperty({ type: String })
  openedAt!: string;

  @ApiProperty({ type: Number })
  floatAmount!: number;

  @ApiProperty({ enum: ['Open', 'Closed'] })
  status!: 'Open' | 'Closed';

  @ApiProperty({ type: String, nullable: true })
  closedBy!: string;

  @ApiProperty({ type: String, nullable: true })
  closedAt!: string;

  @ApiProperty({ type: Object, nullable: true })
  cashDenominationCounts!: Record<string, unknown>;

  @ApiProperty({ type: Number, nullable: true })
  cashDeclaredTotal!: number;

  @ApiProperty({ type: Object, nullable: true })
  modeDeclaredTotals!: Record<string, unknown>;

  @ApiProperty({ type: String, nullable: true })
  notes!: string;

  @ApiProperty({ type: String })
  createdAt!: string;

  @ApiProperty({ type: String })
  updatedAt!: string;
}

export class CashierShiftShiftReconciliationResponseDtoModesItemDto {
  @ApiProperty({ type: String })
  paymentMode!: string;

  @ApiProperty({ type: Number })
  expectedAmount!: number;

  @ApiProperty({ type: Number })
  declaredAmount!: number;

  @ApiProperty({ type: Number })
  variance!: number;
}

export class CashierShiftShiftReconciliationResponseDto {
  @ApiProperty({
    type: () => CashierShiftShiftReconciliationResponseDtoShiftDto,
  })
  shift!: CashierShiftShiftReconciliationResponseDtoShiftDto;

  @ApiProperty({
    type: () => [CashierShiftShiftReconciliationResponseDtoModesItemDto],
  })
  modes!: CashierShiftShiftReconciliationResponseDtoModesItemDto[];
}
