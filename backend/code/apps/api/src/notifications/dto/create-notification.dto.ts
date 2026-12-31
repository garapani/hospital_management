import { IsIn, IsOptional, IsString, IsUUID } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

import type { NotificationType } from '../entities/notification.entity.js';

const NOTIFICATION_TYPES = ['info', 'warning', 'error', 'success'] as const;

export class CreateNotificationDto {
  @ApiProperty({ type: String })
  @IsUUID()
  recipientAccountId!: string;

  @ApiProperty({ type: String })
  @IsString()
  title!: string;

  @ApiProperty({ type: String })
  @IsString()
  message!: string;

  @ApiProperty({
    enum: ['info', 'warning', 'error', 'success'],
    required: false,
  })
  @IsOptional()
  @IsIn(NOTIFICATION_TYPES)
  type?: NotificationType;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  link?: string;
}
