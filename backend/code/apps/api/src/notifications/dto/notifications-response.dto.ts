import { ApiProperty } from '@nestjs/swagger';

export class NotificationsNotificationSummaryResponseDtoRecentNotificationsItemDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  title!: string;

  @ApiProperty({ type: String })
  message!: string;

  @ApiProperty({ enum: ['info', 'warning', 'error', 'success'] })
  type!: 'info' | 'warning' | 'error' | 'success';

  @ApiProperty({ type: Boolean })
  isRead!: boolean;

  @ApiProperty({ type: String })
  createdAt!: string;

  @ApiProperty({ type: String, required: false })
  link?: string;
}

export class NotificationsNotificationSummaryResponseDto {
  @ApiProperty({ type: Number })
  unreadCount!: number;

  @ApiProperty({
    type: () => [
      NotificationsNotificationSummaryResponseDtoRecentNotificationsItemDto,
    ],
  })
  recentNotifications!: NotificationsNotificationSummaryResponseDtoRecentNotificationsItemDto[];
}

export class NotificationsListResponseDtoDataItemDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  title!: string;

  @ApiProperty({ type: String })
  message!: string;

  @ApiProperty({ enum: ['info', 'warning', 'error', 'success'] })
  type!: 'info' | 'warning' | 'error' | 'success';

  @ApiProperty({ type: Boolean })
  isRead!: boolean;

  @ApiProperty({ type: String })
  createdAt!: string;

  @ApiProperty({ type: String, required: false })
  link?: string;
}

export class NotificationsListResponseDtoMetaDto {
  @ApiProperty({ type: Number })
  total!: number;
}

export class NotificationsListResponseDto {
  @ApiProperty({ type: () => [NotificationsListResponseDtoDataItemDto] })
  data!: NotificationsListResponseDtoDataItemDto[];

  @ApiProperty({ type: () => NotificationsListResponseDtoMetaDto })
  meta!: NotificationsListResponseDtoMetaDto;
}

export class NotificationsNotificationCleanupResultResponseDto {
  @ApiProperty({ type: Number })
  deletedCount!: number;

  @ApiProperty({ type: Number })
  retentionDays!: number;

  @ApiProperty({ type: String })
  cutoff!: string;

  @ApiProperty({ type: Boolean })
  includeUnread!: boolean;
}

/**
 * `POST /notifications/mark-all-read` returns this confirmation body. The staff console types the
 * call as `void` and ignores it, but the endpoint still has a real JSON response to document.
 */
export class NotificationsMarkAllReadResponseDto {
  @ApiProperty({ type: Boolean })
  success!: boolean;
}
