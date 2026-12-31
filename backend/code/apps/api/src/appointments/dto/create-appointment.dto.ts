import {
  IsDateString,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
} from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreateAppointmentDto {
  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsUUID()
  patientId?: string;

  @ApiProperty({ type: String })
  @IsString()
  @IsNotEmpty()
  firstName!: string;

  @ApiProperty({ type: String })
  @IsString()
  @IsNotEmpty()
  lastName!: string;

  // Matches the patients module's phone rule — a malformed contact is data the front desk can't
  // reach back on.
  @ApiProperty({ type: String })
  @IsString()
  @IsNotEmpty()
  @Matches(/^[0-9]{10}$/, {
    message: 'contactNumber must be a 10-digit number',
  })
  contactNumber!: string;

  // The entity column is a Postgres `date` — an arbitrary string would 500 on insert/query
  // instead of a clean 400 (the F5 validation gap, still live in this form).
  @ApiProperty({ type: String })
  @IsDateString()
  appointmentDate!: string;

  // The entity column is a Postgres `time` — accept 'HH:MM' (optionally ':SS').
  @ApiProperty({ type: String })
  @Matches(/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/, {
    message: 'appointmentTime must be a 24h time (HH:MM)',
  })
  appointmentTime!: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsUUID()
  doctorId?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsUUID()
  departmentId?: string;

  @ApiProperty({ type: String })
  @IsString()
  @IsNotEmpty()
  appointmentType!: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  reason?: string;
}
