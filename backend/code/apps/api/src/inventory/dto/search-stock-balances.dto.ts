import { IsOptional, IsUUID } from 'class-validator';
import { PaginationQueryDto } from '@hospital/pagination';
import { ApiProperty } from '@nestjs/swagger';

export class SearchStockBalancesDto extends PaginationQueryDto {
  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsUUID()
  itemId?: string;
}
