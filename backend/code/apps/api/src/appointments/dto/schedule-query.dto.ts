import { IsISO8601 } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class ScheduleQueryDto {
  @ApiProperty({ type: String })
  @IsISO8601()
  date!: string;
}
