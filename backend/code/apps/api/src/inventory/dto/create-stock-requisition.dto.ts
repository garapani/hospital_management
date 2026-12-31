import { Type } from 'class-transformer';
import {
  IsArray,
  IsNumber,
  IsOptional,
  IsString,
  ValidateNested,
  IsUUID,
} from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreateStockRequisitionItemDto {
  @ApiProperty({ type: String })
  @IsUUID()
  itemId!: string;

  @ApiProperty({ type: Number })
  @IsNumber()
  requestedQuantity!: number;
}

export class CreateStockRequisitionDto {
  @ApiProperty({ type: String })
  @IsUUID()
  departmentId!: string;

  /** Deprecated — ignored when a tenant context with an accountId is active. */
  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  requestedBy?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  notes?: string;

  @ApiProperty({ type: () => [CreateStockRequisitionItemDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateStockRequisitionItemDto)
  items!: CreateStockRequisitionItemDto[];
}
