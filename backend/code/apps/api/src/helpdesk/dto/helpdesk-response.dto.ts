import { ApiProperty } from '@nestjs/swagger';

export class HelpdeskTicketListResultResponseDtoDataItemDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  ticketNumber!: string;

  @ApiProperty({ type: String })
  title!: string;

  @ApiProperty({ type: String })
  description!: string;

  @ApiProperty({ type: String })
  category!: string;

  @ApiProperty({ enum: ['Low', 'Medium', 'High', 'Urgent'] })
  priority!: 'Low' | 'Medium' | 'High' | 'Urgent';

  @ApiProperty({ enum: ['Open', 'Closed', 'InProgress', 'Resolved'] })
  status!: 'Open' | 'Closed' | 'InProgress' | 'Resolved';

  @ApiProperty({ type: String })
  requesterAccountId!: string;

  @ApiProperty({ type: String })
  requesterName!: string;

  @ApiProperty({ type: String })
  assigneeAccountId!: string;

  @ApiProperty({ type: String })
  assigneeName!: string;

  @ApiProperty({ type: String })
  resolvedBy!: string;

  @ApiProperty({ type: String })
  resolvedAt!: string;

  @ApiProperty({ type: String })
  closedAt!: string;
}

export class HelpdeskTicketListResultResponseDto {
  @ApiProperty({ type: () => [HelpdeskTicketListResultResponseDtoDataItemDto] })
  data!: HelpdeskTicketListResultResponseDtoDataItemDto[];

  @ApiProperty({ type: Number })
  total!: number;
}

export class HelpdeskHelpdeskTicketResponseDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  ticketNumber!: string;

  @ApiProperty({ type: String })
  title!: string;

  @ApiProperty({ type: String })
  description!: string;

  @ApiProperty({ type: String })
  category!: string;

  @ApiProperty({ enum: ['Low', 'Medium', 'High', 'Urgent'] })
  priority!: 'Low' | 'Medium' | 'High' | 'Urgent';

  @ApiProperty({ enum: ['Open', 'Closed', 'InProgress', 'Resolved'] })
  status!: 'Open' | 'Closed' | 'InProgress' | 'Resolved';

  @ApiProperty({ type: String })
  requesterAccountId!: string;

  @ApiProperty({ type: String })
  requesterName!: string;

  @ApiProperty({ type: String })
  assigneeAccountId!: string;

  @ApiProperty({ type: String })
  assigneeName!: string;

  @ApiProperty({ type: String })
  resolvedBy!: string;

  @ApiProperty({ type: String })
  resolvedAt!: string;

  @ApiProperty({ type: String })
  closedAt!: string;
}
