import { IsIn, IsOptional, IsString } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import {
  GRIEVANCE_STATUSES,
  type GrievanceStatus,
} from '../entities/grievance.entity.js';

export class UpdateGrievanceDto {
  @ApiProperty({
    enum: [...GRIEVANCE_STATUSES],
    required: false,
    description:
      'Next lifecycle state: Open -> InProgress/Resolved/Rejected, InProgress -> Resolved/Rejected. Terminal states cannot be changed.',
  })
  @IsOptional()
  @IsIn([...GRIEVANCE_STATUSES])
  status?: GrievanceStatus;

  @ApiProperty({
    type: String,
    required: false,
    description: 'Required, non-blank outcome when moving to Resolved or Rejected',
  })
  @IsOptional()
  @IsString()
  resolution?: string;
}
