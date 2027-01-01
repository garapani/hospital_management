import { IsNumber, Min } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class UpdateLabTestPriceDto {
  @ApiProperty({ type: Number })
  @IsNumber()
  @Min(0)
  price!: number;
}
