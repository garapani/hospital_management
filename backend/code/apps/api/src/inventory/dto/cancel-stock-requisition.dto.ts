import { IsOptional, IsString } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CancelStockRequisitionDto {
  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  cancelReason?: string;
}
