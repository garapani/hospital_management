import { IsOptional, IsUUID } from 'class-validator';
import { PaginationQueryDto } from '@hospital/pagination';
import { ApiProperty } from '@nestjs/swagger';

export class SearchStockRequisitionsDto extends PaginationQueryDto {
  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsUUID()
  departmentId?: string;
}
