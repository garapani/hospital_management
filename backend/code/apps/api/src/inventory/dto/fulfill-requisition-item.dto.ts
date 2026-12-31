import { IsNumber, IsOptional, IsString } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class FulfillRequisitionItemDto {
  @ApiProperty({ type: Number })
  @IsNumber()
  quantity!: number;

  /** Deprecated — ignored when a tenant context with an accountId is active. */
  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  fulfilledBy?: string;
}
