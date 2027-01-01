import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { PermissionGuard, RequirePermission } from '@hospital/auth-guards';
import { CssdService } from './cssd.service.js';
import { CompleteCycleDto } from './dto/complete-cycle.dto.js';
import { CreateInstrumentDto } from './dto/create-instrument.dto.js';
import { FailCycleDto } from './dto/fail-cycle.dto.js';
import { ListCyclesQueryDto } from './dto/list-cycles.dto.js';
import { StartCycleDto } from './dto/start-cycle.dto.js';
import { UpdateInstrumentDto } from './dto/update-instrument.dto.js';
import { ApiOkResponse, ApiCreatedResponse } from '@nestjs/swagger';
import {
  CssdCssdInstrumentResponseDto,
  CssdCssdSterilizationCycleListResponseDto,
  CssdCssdSterilizationCycleResponseDto,
} from './dto/cssd-response.dto.js';

@Controller('cssd')
@UseGuards(PermissionGuard)
export class CssdController {
  constructor(private readonly cssdService: CssdService) {}

  // Instruments
  @Post('instruments')
  @RequirePermission('cssd.manage')
  @ApiCreatedResponse({ type: CssdCssdInstrumentResponseDto })
  async createInstrument(@Body() dto: CreateInstrumentDto) {
    return this.cssdService.createInstrument(dto);
  }

  @Get('instruments')
  @RequirePermission('cssd.read')
  @ApiOkResponse({ type: CssdCssdInstrumentResponseDto, isArray: true })
  async listInstruments() {
    return this.cssdService.listInstruments();
  }

  @Patch('instruments/:id')
  @RequirePermission('cssd.manage')
  @ApiOkResponse({ type: CssdCssdInstrumentResponseDto })
  async updateInstrument(
    @Param('id') id: string,
    @Body() dto: UpdateInstrumentDto,
  ) {
    return this.cssdService.updateInstrument(id, dto);
  }

  @Patch('instruments/:id/deactivate')
  @RequirePermission('cssd.manage')
  @ApiOkResponse({ type: CssdCssdInstrumentResponseDto })
  async deactivateInstrument(@Param('id') id: string) {
    return this.cssdService.deactivateInstrument(id);
  }

  @Patch('instruments/:id/reactivate')
  @RequirePermission('cssd.manage')
  @ApiOkResponse({ type: CssdCssdInstrumentResponseDto })
  async reactivateInstrument(@Param('id') id: string) {
    return this.cssdService.reactivateInstrument(id);
  }

  @Get('instruments/:id/sterility')
  @RequirePermission('cssd.read')
  async getSterility(@Param('id') id: string) {
    return this.cssdService.getSterility(id);
  }

  // Sterilization cycles
  @Post('cycles')
  @RequirePermission('cssd.manage')
  @ApiCreatedResponse({ type: CssdCssdSterilizationCycleResponseDto })
  async startCycle(@Body() dto: StartCycleDto) {
    return this.cssdService.startCycle(dto);
  }

  @Get('cycles')
  @RequirePermission('cssd.read')
  @ApiOkResponse({ type: CssdCssdSterilizationCycleListResponseDto })
  async listCycles(@Query() query: ListCyclesQueryDto) {
    return this.cssdService.listCycles(query);
  }

  @Get('cycles/:id')
  @RequirePermission('cssd.read')
  async getCycle(@Param('id') id: string) {
    return this.cssdService.getCycle(id);
  }

  @Post('cycles/:id/complete')
  @RequirePermission('cssd.manage')
  @ApiCreatedResponse({ type: CssdCssdSterilizationCycleResponseDto })
  async completeCycle(@Param('id') id: string, @Body() dto: CompleteCycleDto) {
    return this.cssdService.completeCycle(id, dto);
  }

  @Post('cycles/:id/fail')
  @RequirePermission('cssd.manage')
  @ApiCreatedResponse({ type: CssdCssdSterilizationCycleResponseDto })
  async failCycle(@Param('id') id: string, @Body() dto: FailCycleDto) {
    return this.cssdService.failCycle(id, dto);
  }
}
