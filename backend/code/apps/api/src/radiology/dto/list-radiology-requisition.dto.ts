import { PaginationQueryDto } from '@hospital/pagination';
import { IsOptional, IsString, IsUUID } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class ListRadiologyRequisitionDto extends PaginationQueryDto {
  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsUUID()
  orderItemId?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  status?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsUUID()
  imagingItemId?: string;
}
