import { IsIn, IsOptional, IsString } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import type { HelpdeskTicketPriority } from '../entities/helpdesk-ticket.entity.js';

export class CreateTicketDto {
  @ApiProperty({ type: String })
  @IsString()
  title!: string;

  @ApiProperty({ type: String })
  @IsString()
  description!: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  category?: string;

  @ApiProperty({ enum: ['Low', 'Medium', 'High', 'Urgent'], required: false })
  @IsOptional()
  @IsIn(['Low', 'Medium', 'High', 'Urgent'])
  priority?: HelpdeskTicketPriority;

  /** Deprecated — ignored when a tenant context with an accountId is active (see §25). */
  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  requesterAccountId?: string;
}
