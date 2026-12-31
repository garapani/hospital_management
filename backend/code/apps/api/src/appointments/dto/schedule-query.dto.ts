import { IsISO8601 } from 'class-validator';

export class ScheduleQueryDto {
  @IsISO8601()
  date!: string;
}
