import {
  IsDateString,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
} from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class UpdateAppointmentDto {
  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsUUID()
  patientId?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  firstName?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  lastName?: string;

  // Same rules as the create DTO — '' or a malformed value must 400, not 500 on the date/time
  // columns.
  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @Matches(/^[0-9]{10}$/, {
    message: 'contactNumber must be a 10-digit number',
  })
  contactNumber?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsDateString()
  appointmentDate?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @Matches(/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/, {
    message: 'appointmentTime must be a 24h time (HH:MM)',
  })
  appointmentTime?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsUUID()
  doctorId?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsUUID()
  departmentId?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  appointmentType?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  reason?: string;
}
