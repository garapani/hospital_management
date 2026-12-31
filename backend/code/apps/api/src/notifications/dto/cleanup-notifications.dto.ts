import { IsBoolean, IsInt, IsOptional, Min } from 'class-validator';

export class CleanupNotificationsDto {
  @IsOptional()
  @IsInt()
  @Min(1)
  retentionDays?: number;

  @IsOptional()
  @IsBoolean()
  includeUnread?: boolean;
}
