import { IsOptional, IsString } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CancelPurchaseOrderDto {
  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  cancelReason?: string;
}
