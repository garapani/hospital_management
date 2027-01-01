import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiCreatedResponse, ApiOkResponse, ApiOperation } from '@nestjs/swagger';
import { PermissionGuard, RequirePermission } from '@hospital/auth-guards';
import { PrivacyService } from './privacy.service.js';
import { CreateDataSubjectRequestDto } from './dto/create-data-subject-request.dto.js';
import { UpdateDataSubjectRequestDto } from './dto/update-data-subject-request.dto.js';
import { ListDataSubjectRequestsQueryDto } from './dto/list-data-subject-requests-query.dto.js';
import { CreateGrievanceDto } from './dto/create-grievance.dto.js';
import { UpdateGrievanceDto } from './dto/update-grievance.dto.js';
import { ListGrievancesQueryDto } from './dto/list-grievances-query.dto.js';
import {
  DataSubjectRequestListResponseDto,
  DataSubjectRequestResponseDto,
  GrievanceListResponseDto,
  GrievanceResponseDto,
} from './dto/privacy-response.dto.js';

/**
 * Staff-mediated DPDP request and grievance intake (Phase 8.5). Reads require `privacy.read`,
 * writes require `privacy.manage`; there is no patient-portal surface and no delete route — the
 * records are compliance evidence and are never removed through the API.
 */
@Controller('privacy')
@UseGuards(PermissionGuard)
export class PrivacyController {
  constructor(private readonly privacyService: PrivacyService) {}

  @Post('data-subject-requests')
  @RequirePermission('privacy.manage')
  @ApiOperation({ summary: 'Record a DPDP access or correction request for a patient' })
  @ApiCreatedResponse({ type: DataSubjectRequestResponseDto })
  async createDataSubjectRequest(@Body() dto: CreateDataSubjectRequestDto) {
    return this.privacyService.createDataSubjectRequest(dto);
  }

  @Get('data-subject-requests')
  @RequirePermission('privacy.read')
  @ApiOperation({ summary: 'List DPDP access/correction requests for this tenant' })
  @ApiOkResponse({ type: DataSubjectRequestListResponseDto })
  async listDataSubjectRequests(@Query() query: ListDataSubjectRequestsQueryDto) {
    return this.privacyService.listDataSubjectRequests(query);
  }

  @Get('data-subject-requests/:id')
  @RequirePermission('privacy.read')
  @ApiOperation({ summary: 'Get one DPDP access/correction request' })
  @ApiOkResponse({ type: DataSubjectRequestResponseDto })
  async getDataSubjectRequest(@Param('id', ParseUUIDPipe) id: string) {
    return this.privacyService.getDataSubjectRequest(id);
  }

  @Patch('data-subject-requests/:id')
  @RequirePermission('privacy.manage')
  @ApiOperation({ summary: 'Advance or resolve a DPDP access/correction request' })
  @ApiOkResponse({ type: DataSubjectRequestResponseDto })
  async updateDataSubjectRequest(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateDataSubjectRequestDto,
  ) {
    return this.privacyService.updateDataSubjectRequest(id, dto);
  }

  @Post('grievances')
  @RequirePermission('privacy.manage')
  @ApiOperation({ summary: 'Record a patient grievance for a patient' })
  @ApiCreatedResponse({ type: GrievanceResponseDto })
  async createGrievance(@Body() dto: CreateGrievanceDto) {
    return this.privacyService.createGrievance(dto);
  }

  @Get('grievances')
  @RequirePermission('privacy.read')
  @ApiOperation({ summary: 'List patient grievances for this tenant' })
  @ApiOkResponse({ type: GrievanceListResponseDto })
  async listGrievances(@Query() query: ListGrievancesQueryDto) {
    return this.privacyService.listGrievances(query);
  }

  @Get('grievances/:id')
  @RequirePermission('privacy.read')
  @ApiOperation({ summary: 'Get one patient grievance' })
  @ApiOkResponse({ type: GrievanceResponseDto })
  async getGrievance(@Param('id', ParseUUIDPipe) id: string) {
    return this.privacyService.getGrievance(id);
  }

  @Patch('grievances/:id')
  @RequirePermission('privacy.manage')
  @ApiOperation({ summary: 'Advance or resolve a patient grievance' })
  @ApiOkResponse({ type: GrievanceResponseDto })
  async updateGrievance(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateGrievanceDto,
  ) {
    return this.privacyService.updateGrievance(id, dto);
  }
}
