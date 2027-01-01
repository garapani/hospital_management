import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Param,
  Patch,
  Post,
  Put,
  Query,
  StreamableFile,
  UseGuards,
} from '@nestjs/common';
import { ApiCreatedResponse, ApiOkResponse } from '@nestjs/swagger';
import { PermissionGuard, RequirePermission } from '@hospital/auth-guards';
import { PatientsService } from './patients.service.js';
import { CreatePatientDto } from './dto/create-patient.dto.js';
import { UpdatePatientDto } from './dto/update-patient.dto.js';
import { SearchPatientsDto } from './dto/search-patients.dto.js';
import { CreatePortalInviteDto } from './dto/create-portal-invite.dto.js';
import { CheckDuplicatesDto } from './dto/check-duplicates.dto.js';
import { UpdatePatientConsentsDto } from './dto/patient-consent.dto.js';
import { ConsentNoticeResponseDto } from './dto/consent-notice-response.dto.js';
import {
  PatientConsentResponseDto,
  PatientListResponseDto,
  PatientResponseDto,
  PortalInviteResultDto,
} from './dto/patient-response.dto.js';

@Controller('patients')
@UseGuards(PermissionGuard)
export class PatientsController {
  constructor(private readonly patientsService: PatientsService) {}

  @Post()
  @ApiCreatedResponse({ type: PatientResponseDto })
  @RequirePermission('patients.create')
  async create(@Body() dto: CreatePatientDto) {
    return this.patientsService.create(dto);
  }

  @Post('check-duplicates')
  @ApiOkResponse({ type: PatientResponseDto, isArray: true })
  @RequirePermission('patients.read')
  async checkDuplicates(@Body() dto: CheckDuplicatesDto) {
    return this.patientsService.checkDuplicates(dto);
  }

  @Get()
  @ApiOkResponse({ type: PatientListResponseDto })
  @RequirePermission('patients.read')
  async findAll(@Query() query: SearchPatientsDto) {
    return this.patientsService.findAll(query);
  }

  // Literal segment, declared before @Get(':id') so it cannot be captured as a patient id.
  @Get('consent-notice')
  @ApiOkResponse({ type: ConsentNoticeResponseDto })
  @RequirePermission('patients.read')
  async getConsentNotice() {
    return this.patientsService.getCurrentConsentNotice();
  }

  // Must precede @Get(':id') so the literal 'id-label.pdf' segment isn't captured as an id.
  @Get(':id/id-label.pdf')
  @RequirePermission('patients.read')
  @Header('Content-Type', 'application/pdf')
  @Header('Content-Disposition', 'inline; filename="patient-id-label.pdf"')
  async idLabelPdf(@Param('id') id: string): Promise<StreamableFile> {
    const buffer = await this.patientsService.renderIdLabelPdf(id);
    return new StreamableFile(buffer);
  }

  @Get(':id')
  @ApiOkResponse({ type: PatientResponseDto })
  @RequirePermission('patients.read')
  async findOne(@Param('id') id: string) {
    return this.patientsService.findOne(id, { auditRead: true });
  }

  @Get(':id/consents')
  @ApiOkResponse({ type: PatientConsentResponseDto, isArray: true })
  @RequirePermission('patients.read')
  async getConsents(@Param('id') id: string) {
    return this.patientsService.getConsents(id);
  }

  @Put(':id/consents')
  @ApiOkResponse({ type: PatientConsentResponseDto, isArray: true })
  @RequirePermission('patients.update')
  async updateConsents(
    @Param('id') id: string,
    @Body() dto: UpdatePatientConsentsDto,
  ) {
    return this.patientsService.updateConsents(id, dto);
  }

  @Patch(':id')
  @ApiOkResponse({ type: PatientResponseDto })
  @RequirePermission('patients.update')
  async update(@Param('id') id: string, @Body() dto: UpdatePatientDto) {
    return this.patientsService.update(id, dto);
  }

  @Delete(':id')
  @RequirePermission('patients.manage')
  async deactivate(@Param('id') id: string) {
    await this.patientsService.deactivate(id);
    return { success: true };
  }

  @Post(':id/portal-invite')
  @ApiCreatedResponse({ type: PortalInviteResultDto })
  @RequirePermission('patients.portal-invite')
  async createPortalInvite(
    @Param('id') id: string,
    @Body() dto: CreatePortalInviteDto,
  ) {
    const account = await this.patientsService.createPortalInvite(id, dto);
    // initialPassword is disclosed exactly once, in this response — same one-time-disclosure
    // rule as staff account creation. passwordHash never leaves the service layer.
    const { passwordHash: _passwordHash, initialPassword, ...rest } = account;
    return { ...rest, initialPassword };
  }
}
