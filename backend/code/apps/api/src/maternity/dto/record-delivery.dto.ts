import {
  IsDateString,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
} from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import type { DeliveryType } from '../entities/maternity-record.entity.js';

const DELIVERY_TYPES = ['Normal', 'C-Section', 'Instrumental'] as const;

export class RecordDeliveryDto {
  @ApiProperty({ type: String })
  @IsDateString()
  deliveryDate!: string;

  @ApiProperty({ enum: ['Normal', 'C-Section', 'Instrumental'] })
  @IsIn(DELIVERY_TYPES)
  deliveryType!: DeliveryType;

  @ApiProperty({ type: Number })
  @IsNumber()
  babyCount!: number;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  complications?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  notes?: string;
}
