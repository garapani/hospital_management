import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { PermissionGuard, RequirePermission } from '@hospital/auth-guards';
import { HelpdeskService } from './helpdesk.service.js';
import { AssignTicketDto } from './dto/assign-ticket.dto.js';
import { CreateTicketDto } from './dto/create-ticket.dto.js';
import { ListTicketsQueryDto } from './dto/list-tickets.dto.js';
import { ApiOkResponse, ApiCreatedResponse } from '@nestjs/swagger';
import {
  HelpdeskTicketListResultResponseDto,
  HelpdeskHelpdeskTicketResponseDto,
} from './dto/helpdesk-response.dto.js';

@Controller('helpdesk')
@UseGuards(PermissionGuard)
export class HelpdeskController {
  constructor(private readonly helpdeskService: HelpdeskService) {}

  @Post('tickets')
  @RequirePermission('helpdesk.create')
  @ApiCreatedResponse({ type: HelpdeskHelpdeskTicketResponseDto })
  async createTicket(@Body() dto: CreateTicketDto) {
    return this.helpdeskService.createTicket(dto);
  }

  @Get('tickets')
  @RequirePermission('helpdesk.read')
  @ApiOkResponse({ type: HelpdeskTicketListResultResponseDto })
  async listTickets(@Query() query: ListTicketsQueryDto) {
    return this.helpdeskService.listTickets(query);
  }

  @Get('tickets/:id')
  @RequirePermission('helpdesk.read')
  @ApiOkResponse({ type: HelpdeskHelpdeskTicketResponseDto })
  async getTicket(@Param('id') id: string) {
    return this.helpdeskService.getTicket(id);
  }

  @Post('tickets/:id/assign')
  @RequirePermission('helpdesk.manage')
  @ApiCreatedResponse({ type: HelpdeskHelpdeskTicketResponseDto })
  async assignTicket(@Param('id') id: string, @Body() dto: AssignTicketDto) {
    return this.helpdeskService.assignTicket(id, dto.assigneeAccountId);
  }

  @Post('tickets/:id/start')
  @RequirePermission('helpdesk.manage')
  @ApiCreatedResponse({ type: HelpdeskHelpdeskTicketResponseDto })
  async startTicket(@Param('id') id: string) {
    return this.helpdeskService.startTicket(id);
  }

  @Post('tickets/:id/resolve')
  @RequirePermission('helpdesk.manage')
  @ApiCreatedResponse({ type: HelpdeskHelpdeskTicketResponseDto })
  async resolveTicket(@Param('id') id: string) {
    return this.helpdeskService.resolveTicket(id);
  }

  @Post('tickets/:id/close')
  @RequirePermission('helpdesk.manage')
  @ApiCreatedResponse({ type: HelpdeskHelpdeskTicketResponseDto })
  async closeTicket(@Param('id') id: string) {
    return this.helpdeskService.closeTicket(id);
  }
}
