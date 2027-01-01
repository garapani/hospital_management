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
import { NursingService } from './nursing.service.js';
import { CreateAdministrationDto } from './dto/create-administration.dto.js';
import { CreateTaskDto } from './dto/create-task.dto.js';
import { ListAdministrationsQueryDto } from './dto/list-administrations.dto.js';
import { ListTasksQueryDto } from './dto/list-tasks.dto.js';
import { SkipAdministrationDto } from './dto/skip-administration.dto.js';
import { CreateHandoffNoteDto } from './dto/create-handoff-note.dto.js';
import { ListHandoffNotesQueryDto } from './dto/list-handoff-notes.dto.js';
import { ApiOkResponse, ApiCreatedResponse } from '@nestjs/swagger';
import {
  NursingNursingTaskListResponseDto,
  NursingNursingTaskResponseDto,
  NursingMedicationAdministrationListResponseDto,
  NursingMedicationAdministrationResponseDto,
  NursingShiftHandoffNoteListResponseDto,
  NursingShiftHandoffNoteResponseDto,
} from './dto/nursing-response.dto.js';

@Controller('nursing')
@UseGuards(PermissionGuard)
export class NursingController {
  constructor(private readonly nursingService: NursingService) {}

  // Tasks
  @Post('tasks')
  @RequirePermission('nursing.manage')
  @ApiCreatedResponse({ type: NursingNursingTaskResponseDto })
  async createTask(@Body() dto: CreateTaskDto) {
    return this.nursingService.createTask(dto);
  }

  @Get('tasks')
  @RequirePermission('nursing.read')
  @ApiOkResponse({ type: NursingNursingTaskListResponseDto })
  async listTasks(@Query() query: ListTasksQueryDto) {
    return this.nursingService.listTasks(query);
  }

  @Post('tasks/:id/start')
  @RequirePermission('nursing.manage')
  @ApiCreatedResponse({ type: NursingNursingTaskResponseDto })
  async startTask(@Param('id') id: string) {
    return this.nursingService.startTask(id);
  }

  @Post('tasks/:id/complete')
  @RequirePermission('nursing.manage')
  @ApiCreatedResponse({ type: NursingNursingTaskResponseDto })
  async completeTask(@Param('id') id: string) {
    return this.nursingService.completeTask(id);
  }

  @Post('tasks/:id/cancel')
  @RequirePermission('nursing.manage')
  @ApiCreatedResponse({ type: NursingNursingTaskResponseDto })
  async cancelTask(@Param('id') id: string) {
    return this.nursingService.cancelTask(id);
  }

  // Medication administration (MAR)
  @Post('administrations')
  @RequirePermission('nursing.manage')
  @ApiCreatedResponse({ type: NursingMedicationAdministrationResponseDto })
  async createAdministration(@Body() dto: CreateAdministrationDto) {
    return this.nursingService.createAdministration(dto);
  }

  @Get('administrations')
  @RequirePermission('nursing.read')
  @ApiOkResponse({ type: NursingMedicationAdministrationListResponseDto })
  async listAdministrations(@Query() query: ListAdministrationsQueryDto) {
    return this.nursingService.listAdministrations(query);
  }

  @Post('administrations/:id/administer')
  @RequirePermission('nursing.manage')
  @ApiCreatedResponse({ type: NursingMedicationAdministrationResponseDto })
  async administer(@Param('id') id: string) {
    return this.nursingService.administer(id);
  }

  @Post('administrations/:id/skip')
  @RequirePermission('nursing.manage')
  @ApiCreatedResponse({ type: NursingMedicationAdministrationResponseDto })
  async skipAdministration(
    @Param('id') id: string,
    @Body() dto: SkipAdministrationDto,
  ) {
    return this.nursingService.skipAdministration(id, dto.notes);
  }

  // Shift handoff notes
  @Post('handoff-notes')
  @RequirePermission('nursing.manage')
  @ApiCreatedResponse({ type: NursingShiftHandoffNoteResponseDto })
  async createHandoffNote(@Body() dto: CreateHandoffNoteDto) {
    return this.nursingService.createHandoffNote(dto);
  }

  @Get('handoff-notes')
  @RequirePermission('nursing.read')
  @ApiOkResponse({ type: NursingShiftHandoffNoteListResponseDto })
  async listHandoffNotes(@Query() query: ListHandoffNotesQueryDto) {
    return this.nursingService.listHandoffNotes(query);
  }

  @Post('handoff-notes/:id/acknowledge')
  @RequirePermission('nursing.manage')
  @ApiCreatedResponse({ type: NursingShiftHandoffNoteResponseDto })
  async acknowledgeHandoffNote(@Param('id') id: string) {
    return this.nursingService.acknowledgeHandoffNote(id);
  }
}
