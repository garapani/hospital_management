import {
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  IsUUID,
} from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreateWalkInSaleDto {
  // uuid column — the §107 write-path-uuid rule.
  @ApiProperty({ type: String })
  @IsUUID()
  patientId!: string;

  // uuid column as well.
  @ApiProperty({ type: String })
  @IsUUID()
  inventoryItemId!: string;

  @ApiProperty({ type: Number })
  @IsNumber()
  @IsPositive()
  quantity!: number;

  /** Deprecated — ignored when a tenant context with an accountId is active. */
  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  dispensedBy?: string;
}
