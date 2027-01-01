import {
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import {
  DATA_SUBJECT_REQUEST_TYPES,
  type DataSubjectRequestType,
} from '../entities/data-subject-request.entity.js';

export class CreateDataSubjectRequestDto {
  @ApiProperty({ type: String, description: 'Patient the request relates to' })
  @IsUUID()
  patientId!: string;

  @ApiProperty({
    enum: [...DATA_SUBJECT_REQUEST_TYPES],
    description: 'Access asks for a copy/summary; Correction asks for a fix to patient data',
  })
  @IsIn([...DATA_SUBJECT_REQUEST_TYPES])
  requestType!: DataSubjectRequestType;

  @ApiProperty({ type: String, description: 'Patient or representative who raised the request' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  requesterName!: string;

  @ApiProperty({ type: String, required: false, description: 'Relationship to the patient (e.g. Self, Spouse, Guardian)' })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  requesterRelationship?: string;

  @ApiProperty({ type: String, required: false, description: 'Follow-up contact for the requester' })
  @IsOptional()
  @IsString()
  @MaxLength(150)
  requesterContact?: string;

  @ApiProperty({ type: String, description: 'Requested access scope or the correction requested' })
  @IsString()
  @IsNotEmpty()
  description!: string;
}
