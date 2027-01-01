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

  @ApiProperty({ type: String, nullable: true })
  category!: string;

  @ApiProperty({ enum: ['Low', 'Medium', 'High', 'Urgent'] })
  priority!: 'Low' | 'Medium' | 'High' | 'Urgent';

  @ApiProperty({ enum: ['Open', 'Closed', 'InProgress', 'Resolved'] })
  status!: 'Open' | 'Closed' | 'InProgress' | 'Resolved';

  @ApiProperty({ type: String })
  requesterAccountId!: string;

  @ApiProperty({ type: String, nullable: true })
  requesterName!: string;

  @ApiProperty({ type: String, nullable: true })
  assigneeAccountId!: string;

  @ApiProperty({ type: String, nullable: true })
  assigneeName!: string;

  @ApiProperty({ type: String, nullable: true })
  resolvedBy!: string;

  @ApiProperty({ type: String, nullable: true })
  resolvedAt!: string;

  @ApiProperty({ type: String, nullable: true })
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

  @ApiProperty({ type: String, nullable: true })
  category!: string;

  @ApiProperty({ enum: ['Low', 'Medium', 'High', 'Urgent'] })
  priority!: 'Low' | 'Medium' | 'High' | 'Urgent';

  @ApiProperty({ enum: ['Open', 'Closed', 'InProgress', 'Resolved'] })
  status!: 'Open' | 'Closed' | 'InProgress' | 'Resolved';

  @ApiProperty({ type: String })
  requesterAccountId!: string;

  @ApiProperty({ type: String, nullable: true })
  requesterName!: string;

  @ApiProperty({ type: String, nullable: true })
  assigneeAccountId!: string;

  @ApiProperty({ type: String, nullable: true })
  assigneeName!: string;

  @ApiProperty({ type: String, nullable: true })
  resolvedBy!: string;

  @ApiProperty({ type: String, nullable: true })
  resolvedAt!: string;

  @ApiProperty({ type: String, nullable: true })
  closedAt!: string;
}
