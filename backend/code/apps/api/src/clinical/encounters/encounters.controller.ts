import {
  Controller,
  Post,
  Patch,
  Get,
  Body,
  Param,
  Query,
  UseGuards,
  Delete,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { PermissionGuard, RequirePermission } from '@hospital/auth-guards';
import { PaginationQueryDto } from '@hospital/pagination';
import { EncountersService } from './encounters.service.js';
import { CreateDiagnosisDto } from './dto/create-diagnosis.dto.js';
import { CreateNoteDto } from './dto/create-note.dto.js';
import { CreatePrescriptionDto } from './dto/create-prescription.dto.js';
import { UpdateNoteDto } from './dto/update-note.dto.js';
import { ApiCreatedResponse, ApiOkResponse } from '@nestjs/swagger';
import {
  EncountersClinicalNoteResponseDto,
  EncountersClinicalNoteListResponseDto,
  EncountersDiagnosisResponseDto,
  EncountersDeleteDiagnosisResponseDto,
  EncountersDiagnosisListResponseDto,
  EncountersPrescriptionResponseDto,
  EncountersDeletePrescriptionResponseDto,
  EncountersPrescriptionListResponseDto,
} from './dto/encounters-response.dto.js';

@Controller('encounters')
@UseGuards(PermissionGuard)
export class EncountersController {
  constructor(private readonly encountersService: EncountersService) {}

  // --- Clinical Notes ---
  @Post('notes')
  @RequirePermission('encounter.manage')
  @ApiCreatedResponse({ type: EncountersClinicalNoteResponseDto })
  async createNote(@Body() input: CreateNoteDto) {
    return this.encountersService.createNote(input);
  }

  @Patch('notes/:id')
  @RequirePermission('encounter.manage')
  @ApiOkResponse({ type: EncountersClinicalNoteResponseDto })
  async updateNote(@Param('id') id: string, @Body() input: UpdateNoteDto) {
    return this.encountersService.updateNote(id, input);
  }

  @Get('notes/patient/:patientId')
  @RequirePermission('encounter.read')
  @ApiOkResponse({ type: EncountersClinicalNoteListResponseDto })
  async getNotesByPatient(
    @Param('patientId') patientId: string,
    @Query() query: PaginationQueryDto,
  ) {
    return this.encountersService.getNotesByPatient(patientId, query, {
      auditRead: true,
    });
  }

  // --- Diagnoses ---
  @Post('diagnoses')
  @RequirePermission('encounter.manage')
  @ApiCreatedResponse({ type: EncountersDiagnosisResponseDto })
  async createDiagnosis(@Body() input: CreateDiagnosisDto) {
    return this.encountersService.createDiagnosis({
      ...input,
      isPrimary: input.isPrimary ?? false,
    });
  }

  @Delete('diagnoses/:id')
  @RequirePermission('encounter.manage')
  @ApiOkResponse({ type: EncountersDeleteDiagnosisResponseDto })
  async deleteDiagnosis(@Param('id') id: string) {
    await this.encountersService.deleteDiagnosis(id);
    return { success: true };
  }

  @Get('diagnoses/patient/:patientId')
  @RequirePermission('encounter.read')
  @ApiOkResponse({ type: EncountersDiagnosisListResponseDto })
  async getDiagnosesByPatient(
    @Param('patientId') patientId: string,
    @Query() query: PaginationQueryDto,
  ) {
    return this.encountersService.getDiagnosesByPatient(patientId, query, {
      auditRead: true,
    });
  }

  // --- Prescriptions ---
  @Post('prescriptions')
  @RequirePermission('encounter.manage')
  @ApiCreatedResponse({ type: EncountersPrescriptionResponseDto })
  async createPrescription(@Body() input: CreatePrescriptionDto) {
    return this.encountersService.createPrescription(input);
  }

  @Post('prescriptions/:id/discontinue')
  @HttpCode(HttpStatus.OK)
  @RequirePermission('encounter.manage')
  async discontinuePrescription(@Param('id') id: string) {
    return this.encountersService.discontinuePrescription(id);
  }

  @Post('prescriptions/:id/complete')
  @HttpCode(HttpStatus.OK)
  @RequirePermission('encounter.manage')
  async completePrescription(@Param('id') id: string) {
    return this.encountersService.completePrescription(id);
  }

  @Delete('prescriptions/:id')
  @RequirePermission('encounter.manage')
  @ApiOkResponse({ type: EncountersDeletePrescriptionResponseDto })
  async deletePrescription(@Param('id') id: string) {
    await this.encountersService.deletePrescription(id);
    return { success: true };
  }

  @Get('prescriptions/patient/:patientId')
  @RequirePermission('encounter.read')
  @ApiOkResponse({ type: EncountersPrescriptionListResponseDto })
  async getPrescriptionsByPatient(
    @Param('patientId') patientId: string,
    @Query() query: PaginationQueryDto,
  ) {
    return this.encountersService.getPrescriptionsByPatient(patientId, query, {
      auditRead: true,
    });
  }
}
