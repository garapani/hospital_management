import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  Patch,
  Post,
  Query,
  StreamableFile,
  UseGuards,
} from '@nestjs/common';
import { PermissionGuard, RequirePermission } from '@hospital/auth-guards';
import { LabWorkflowService } from './lab-workflow.service.js';
import { CreateRequisitionDto } from './dto/create-requisition.dto.js';
import { CollectSampleDto } from './dto/collect-sample.dto.js';
import { EnterResultDto } from './dto/enter-result.dto.js';
import { VerifyRequisitionDto } from './dto/verify-requisition.dto.js';
import { CancelRequisitionDto } from './dto/cancel-requisition.dto.js';
import { SearchLabRequisitionsDto } from './dto/search-lab-requisitions.dto.js';
import { ApiOkResponse, ApiCreatedResponse } from '@nestjs/swagger';
import {
  LabWorkflowLabRequisitionListResponseDto,
  LabWorkflowLabRequisitionResponseDto,
  LabWorkflowLabResultResponseDto,
} from './dto/lab-workflow-response.dto.js';

@Controller('lab/requisitions')
@UseGuards(PermissionGuard)
export class LabWorkflowController {
  constructor(private readonly labWorkflowService: LabWorkflowService) {}

  @Post()
  @RequirePermission('lab.requisition.create')
  @ApiCreatedResponse({ type: LabWorkflowLabRequisitionResponseDto })
  async create(@Body() dto: CreateRequisitionDto) {
    return this.labWorkflowService.createRequisition(dto);
  }

  @Get()
  @RequirePermission('lab.read')
  @ApiOkResponse({ type: LabWorkflowLabRequisitionListResponseDto })
  async listByOrderItem(@Query() query: SearchLabRequisitionsDto) {
    return this.labWorkflowService.listByOrderItem(query);
  }

  /** PDF export of a Verified requisition's report. Must precede `@Get(':id')` so the literal
   *  `report.pdf` segment isn't captured as an id. */
  @Get(':id/report.pdf')
  @RequirePermission('lab.read')
  @Header('Content-Type', 'application/pdf')
  @Header('Content-Disposition', 'inline; filename="lab-report.pdf"')
  async reportPdf(@Param('id') id: string): Promise<StreamableFile> {
    const buffer = await this.labWorkflowService.renderReportPdf(id);
    return new StreamableFile(buffer);
  }

  /** Specimen label for the sample tube/container. Same precede-`:id` reasoning as report.pdf. */
  @Get(':id/specimen-label.pdf')
  @RequirePermission('lab.read')
  @Header('Content-Type', 'application/pdf')
  @Header('Content-Disposition', 'inline; filename="lab-specimen-label.pdf"')
  async specimenLabelPdf(@Param('id') id: string): Promise<StreamableFile> {
    const buffer = await this.labWorkflowService.renderSpecimenLabelPdf(id);
    return new StreamableFile(buffer);
  }

  @Get(':id')
  @RequirePermission('lab.read')
  @ApiOkResponse({ type: LabWorkflowLabRequisitionResponseDto })
  async findOne(@Param('id') id: string) {
    return this.labWorkflowService.findOne(id);
  }

  @Patch(':id/collect-sample')
  @RequirePermission('lab.result.enter')
  @ApiOkResponse({ type: LabWorkflowLabRequisitionResponseDto })
  async collectSample(@Param('id') id: string, @Body() dto: CollectSampleDto) {
    return this.labWorkflowService.collectSample(id, dto.sampleCollectedBy);
  }

  @Post(':id/results')
  @RequirePermission('lab.result.enter')
  @ApiCreatedResponse({ type: LabWorkflowLabResultResponseDto })
  async enterResult(@Param('id') id: string, @Body() dto: EnterResultDto) {
    return this.labWorkflowService.enterResult(id, dto);
  }

  @Get(':id/results')
  @RequirePermission('lab.read')
  @ApiOkResponse({ type: LabWorkflowLabResultResponseDto, isArray: true })
  async listResults(@Param('id') id: string) {
    return this.labWorkflowService.listResultsByRequisition(id);
  }

  @Patch(':id/verify')
  @RequirePermission('lab.result.verify')
  @ApiOkResponse({ type: LabWorkflowLabRequisitionResponseDto })
  async verify(@Param('id') id: string, @Body() dto: VerifyRequisitionDto) {
    return this.labWorkflowService.verify(id, dto.verifiedBy);
  }

  @Patch(':id/cancel')
  @RequirePermission('lab.requisition.create')
  @ApiOkResponse({ type: LabWorkflowLabRequisitionResponseDto })
  async cancel(@Param('id') id: string, @Body() dto: CancelRequisitionDto) {
    return this.labWorkflowService.cancel(id, dto.cancelReason);
  }
}
