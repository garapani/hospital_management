import { IsIn, IsOptional, IsString } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import {
  DATA_SUBJECT_REQUEST_STATUSES,
  type DataSubjectRequestStatus,
} from '../entities/data-subject-request.entity.js';

export class UpdateDataSubjectRequestDto {
  @ApiProperty({
    enum: [...DATA_SUBJECT_REQUEST_STATUSES],
    required: false,
    description:
      'Next lifecycle state: Open -> InProgress/Completed/Rejected, InProgress -> Completed/Rejected. Terminal states cannot be changed.',
  })
  @IsOptional()
  @IsIn([...DATA_SUBJECT_REQUEST_STATUSES])
  status?: DataSubjectRequestStatus;

  @ApiProperty({
    type: String,
    required: false,
    description: 'Required, non-blank outcome when moving to Completed or Rejected',
  })
  @IsOptional()
  @IsString()
  resolution?: string;
}
