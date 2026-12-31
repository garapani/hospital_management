import { PaginationQueryDto } from '@hospital/pagination';
import { IsIn, IsOptional, IsUUID } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import type { SsuCaseStatus } from '../entities/ssu-case.entity.js';

export class ListCasesQueryDto extends PaginationQueryDto {
  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsUUID()
  patientId?: string;

  @ApiProperty({
    enum: ['Open', 'Approved', 'Rejected', 'Closed'],
    required: false,
  })
  @IsOptional()
  @IsIn(['Open', 'Approved', 'Rejected', 'Closed'])
  status?: SsuCaseStatus;
}
