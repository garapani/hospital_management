import { IsNumber, Min } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class UpdateInventoryItemPriceDto {
  @ApiProperty({ type: Number })
  @IsNumber()
  @Min(0)
  price!: number;
}
