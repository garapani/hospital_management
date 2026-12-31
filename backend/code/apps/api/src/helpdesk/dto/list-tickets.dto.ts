import { PaginationQueryDto } from '@hospital/pagination';
import { IsIn, IsOptional, IsString, IsUUID } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import type {
  HelpdeskTicketPriority,
  HelpdeskTicketStatus,
} from '../entities/helpdesk-ticket.entity.js';

export class ListTicketsQueryDto extends PaginationQueryDto {
  @ApiProperty({
    enum: ['Open', 'InProgress', 'Resolved', 'Closed'],
    required: false,
  })
  @IsOptional()
  @IsIn(['Open', 'InProgress', 'Resolved', 'Closed'])
  status?: HelpdeskTicketStatus;

  @ApiProperty({ enum: ['Low', 'Medium', 'High', 'Urgent'], required: false })
  @IsOptional()
  @IsIn(['Low', 'Medium', 'High', 'Urgent'])
  priority?: HelpdeskTicketPriority;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsUUID()
  assigneeAccountId?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  q?: string;
}
