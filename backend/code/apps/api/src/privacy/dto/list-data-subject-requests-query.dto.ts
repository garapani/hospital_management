import { IsIn, IsOptional, IsUUID } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { PaginationQueryDto } from '@hospital/pagination';
import {
  DATA_SUBJECT_REQUEST_STATUSES,
  DATA_SUBJECT_REQUEST_TYPES,
  type DataSubjectRequestStatus,
  type DataSubjectRequestType,
} from '../entities/data-subject-request.entity.js';

export class ListDataSubjectRequestsQueryDto extends PaginationQueryDto {
  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsUUID()
  patientId?: string;

  @ApiProperty({ enum: [...DATA_SUBJECT_REQUEST_TYPES], required: false })
  @IsOptional()
  @IsIn([...DATA_SUBJECT_REQUEST_TYPES])
  requestType?: DataSubjectRequestType;

  @ApiProperty({ enum: [...DATA_SUBJECT_REQUEST_STATUSES], required: false })
  @IsOptional()
  @IsIn([...DATA_SUBJECT_REQUEST_STATUSES])
  status?: DataSubjectRequestStatus;
}
