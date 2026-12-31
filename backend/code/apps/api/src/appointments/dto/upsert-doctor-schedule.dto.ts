import { IsBoolean, IsInt, IsOptional, Matches, Max, Min } from 'class-validator';

const HH_MM_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

export class UpsertDoctorScheduleDto {
  @IsInt()
  @Min(0)
  @Max(6)
  dayOfWeek!: number;

  @Matches(HH_MM_REGEX, { message: 'startTime must be in HH:MM (24-hour) format' })
  startTime!: string;

  @Matches(HH_MM_REGEX, { message: 'endTime must be in HH:MM (24-hour) format' })
  endTime!: string;

  @IsOptional()
  @IsInt()
  @Min(5)
  @Max(240)
  slotDurationMinutes?: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
