import {
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreateGrievanceDto {
  @ApiProperty({ type: String, description: 'Patient the grievance relates to' })
  @IsUUID()
  patientId!: string;

  @ApiProperty({ type: String, description: 'Short summary of the grievance' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  subject!: string;

  @ApiProperty({ type: String, description: 'Full details of the grievance' })
  @IsString()
  @IsNotEmpty()
  description!: string;

  @ApiProperty({ type: String, description: 'Patient or representative who raised the grievance' })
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
}
