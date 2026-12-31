import { IsOptional, IsString, Matches } from 'class-validator';

const YYYY_MM_DD_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const HH_MM_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

export class CreateDoctorLeaveDto {
  @Matches(YYYY_MM_DD_REGEX, { message: 'leaveDate must be in YYYY-MM-DD format' })
  leaveDate!: string;

  @IsOptional()
  @Matches(HH_MM_REGEX, { message: 'startTime must be in HH:MM (24-hour) format' })
  startTime?: string;

  @IsOptional()
  @Matches(HH_MM_REGEX, { message: 'endTime must be in HH:MM (24-hour) format' })
  endTime?: string;

  @IsOptional()
  @IsString()
  reason?: string;
}
