import {
  IsDateString,
  IsNumber,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class RecordGoodsReceiptDto {
  @ApiProperty({ type: String })
  @IsString()
  batchNumber!: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsDateString()
  expiryDate?: string;

  @ApiProperty({ type: Number })
  @IsNumber()
  @Min(0)
  unitCost!: number;

  @ApiProperty({ type: Number, required: false })
  @IsOptional()
  @IsNumber()
  mrp?: number;

  @ApiProperty({ type: Number })
  @IsNumber()
  receivedQuantity!: number;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  recordedBy?: string;
}
