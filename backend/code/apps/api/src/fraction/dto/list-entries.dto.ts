import { PaginationQueryDto } from '@hospital/pagination';
import { IsOptional, IsUUID } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class ListEntriesQueryDto extends PaginationQueryDto {
  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsUUID()
  invoiceId?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsUUID()
  doctorId?: string;
}
