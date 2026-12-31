import {
  IsBoolean,
  IsInt,
  IsOptional,
  Matches,
  Max,
  Min,
} from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

const HH_MM_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

export class UpsertDoctorScheduleDto {
  @ApiProperty({ type: Number })
  @IsInt()
  @Min(0)
  @Max(6)
  dayOfWeek!: number;

  @ApiProperty({ type: String })
  @Matches(HH_MM_REGEX, {
    message: 'startTime must be in HH:MM (24-hour) format',
  })
  startTime!: string;

  @ApiProperty({ type: String })
  @Matches(HH_MM_REGEX, {
    message: 'endTime must be in HH:MM (24-hour) format',
  })
  endTime!: string;

  @ApiProperty({ type: Number, required: false })
  @IsOptional()
  @IsInt()
  @Min(5)
  @Max(240)
  slotDurationMinutes?: number;

  @ApiProperty({ type: Boolean, required: false })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
