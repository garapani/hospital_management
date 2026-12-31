import {
  IsDateString,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Min,
} from 'class-validator';
import { PaginationQueryDto } from '@hospital/pagination';
import { ApiProperty } from '@nestjs/swagger';
import type { WardStockTransactionType } from '../entities/ward-stock.entity.js';

export class ReceiveStockDto {
  @ApiProperty({ type: String })
  @IsUUID()
  departmentId!: string;

  @ApiProperty({ type: String })
  @IsUUID()
  itemId!: string;

  @ApiProperty({ type: Number })
  @IsNumber()
  @Min(0.01)
  quantity!: number;

  /** Batch lot this receipt refers to; omitted/empty = unbatchable stock ('' sentinel in the DB). */
  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  batchNumber?: string;

  /** ISO date; must not be in the past (already-expired stock is never a legitimate receipt). */
  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsDateString()
  expiryDate?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsUUID()
  patientId?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsUUID()
  admissionId?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  remarks?: string;

  /** Deprecated — ignored when a tenant context with an accountId is active (see §25). */
  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  performedBy?: string;
}

export class ConsumeStockDto {
  @ApiProperty({ type: String })
  @IsUUID()
  departmentId!: string;

  @ApiProperty({ type: String })
  @IsUUID()
  itemId!: string;

  @ApiProperty({ type: Number })
  @IsNumber()
  @Min(0.01)
  quantity!: number;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsUUID()
  patientId?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsUUID()
  admissionId?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  remarks?: string;

  /** Deprecated — ignored when a tenant context with an accountId is active (see §25). */
  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  performedBy?: string;
}

export class ReturnStockDto {
  @ApiProperty({ type: String })
  @IsUUID()
  departmentId!: string;

  @ApiProperty({ type: String })
  @IsUUID()
  itemId!: string;

  @ApiProperty({ type: Number })
  @IsNumber()
  @Min(0.01)
  quantity!: number;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  remarks?: string;

  /** Deprecated — ignored when a tenant context with an accountId is active (see §25). */
  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  performedBy?: string;
}

export class WasteStockDto {
  @ApiProperty({ type: String })
  @IsUUID()
  departmentId!: string;

  @ApiProperty({ type: String })
  @IsUUID()
  itemId!: string;

  @ApiProperty({ type: Number })
  @IsNumber()
  @Min(0.01)
  quantity!: number;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  remarks?: string;

  /** Deprecated — ignored when a tenant context with an accountId is active (see §25). */
  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  performedBy?: string;
}

export class AdjustStockDto {
  @ApiProperty({ type: String })
  @IsUUID()
  departmentId!: string;

  @ApiProperty({ type: String })
  @IsUUID()
  itemId!: string;

  /** Signed stocktake delta — positive adds stock, negative removes it; never zero. */
  @ApiProperty({ type: Number })
  @IsNumber()
  delta!: number;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  remarks?: string;

  /** Deprecated — ignored when a tenant context with an accountId is active (see §25). */
  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  performedBy?: string;
}

export class ListBalancesQueryDto extends PaginationQueryDto {
  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsUUID()
  departmentId?: string;
}

export class ListTransactionsQueryDto extends PaginationQueryDto {
  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsUUID()
  departmentId?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsUUID()
  itemId?: string;

  @ApiProperty({
    enum: ['Receive', 'Consume', 'Return', 'Adjust', 'Wastage'],
    required: false,
  })
  @IsOptional()
  @IsIn(['Receive', 'Consume', 'Return', 'Adjust', 'Wastage'])
  transactionType?: WardStockTransactionType;
}
