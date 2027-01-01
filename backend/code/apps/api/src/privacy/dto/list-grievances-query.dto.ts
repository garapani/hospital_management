import { IsIn, IsOptional, IsUUID } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { PaginationQueryDto } from '@hospital/pagination';
import {
  GRIEVANCE_STATUSES,
  type GrievanceStatus,
} from '../entities/grievance.entity.js';

export class ListGrievancesQueryDto extends PaginationQueryDto {
  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsUUID()
  patientId?: string;

  @ApiProperty({ enum: [...GRIEVANCE_STATUSES], required: false })
  @IsOptional()
  @IsIn([...GRIEVANCE_STATUSES])
  status?: GrievanceStatus;
}
