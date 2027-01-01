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
import {
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { PermissionGuard, RequirePermission } from '@hospital/auth-guards';
import {
  CreateHsnSacTaxRateDto,
  GstSummaryQueryDto,
  UpdateHsnSacTaxRateDto,
} from './dto/hsn-sac-tax-rate.dto.js';
import { CreateHsnSacRateOverrideVersionDto } from './dto/create-hsn-sac-rate-override-version.dto.js';
import { UpdateHsnSacRateOverrideVersionDto } from './dto/update-hsn-sac-rate-override-version.dto.js';
import { ResolveHsnSacRateQueryDto } from './dto/resolve-hsn-sac-rate.dto.js';
import { ResolvedHsnSacRateResponseDto } from './dto/resolved-hsn-sac-rate-response.dto.js';
import { HsnSacOverrideHistoryResponseDto } from './dto/hsn-sac-override-history-response.dto.js';
import { HsnSacOverrideVersionResponseDto } from './dto/hsn-sac-override-version-response.dto.js';
import { HsnSacTaxRatesService } from './hsn-sac-tax-rates.service.js';
import { GstRateResolverService } from './gst-rate-resolver.service.js';

// Tenant-scoped HSN/SAC rate overrides and GST summary. The platform-global catalog lives on
// HsnSacCatalogController under /platform/gst/hsn-sac-catalog — hospital admins can never edit
// global rates (billing.gst-catalog.manage is mapped to Super Admin only).
@ApiTags('billing')
@Controller('billing')
@UseGuards(PermissionGuard)
export class HsnSacTaxRatesController {
  constructor(
    private readonly hsnSacTaxRatesService: HsnSacTaxRatesService,
    private readonly gstRateResolverService: GstRateResolverService,
  ) {}

  @Get('hsn-sac-rates')
  @RequirePermission('billing.read')
  @ApiOperation({ summary: 'List this tenant\'s HSN/SAC rate overrides (legacy flat view).' })
  async listRates() {
    return this.hsnSacTaxRatesService.list();
  }

  @Post('hsn-sac-rates')
  @RequirePermission('billing.gst-override.manage')
  @ApiOperation({ summary: 'Create a tenant HSN/SAC rate override (effective today unless effectiveFrom is supplied).' })
  async createRate(@Body() dto: CreateHsnSacTaxRateDto) {
    return this.hsnSacTaxRatesService.create(dto);
  }

  @Patch('hsn-sac-rates/:id')
  @RequirePermission('billing.gst-override.manage')
  @ApiOperation({ summary: 'Update a tenant override\'s metadata and/or add/edit today\'s or a future rate version.' })
  async updateRate(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateHsnSacTaxRateDto) {
    return this.hsnSacTaxRatesService.update(id, dto);
  }

  @Get('hsn-sac-rates/resolve')
  @RequirePermission('billing.read')
  @ApiOperation({
    summary:
      'Resolve the effective HSN/SAC rate for a date (tenant override → platform-global catalog → no match).',
  })
  @ApiOkResponse({ type: ResolvedHsnSacRateResponseDto })
  async resolveRate(@Query() query: ResolveHsnSacRateQueryDto): Promise<ResolvedHsnSacRateResponseDto> {
    const resolved = await this.gstRateResolverService.resolveForDate(query.code, query.effectiveOn);
    return {
      code: query.code.trim().toUpperCase(),
      matched: resolved !== null,
      ratePercent: resolved?.ratePercent ?? null,
      source: resolved?.source ?? null,
      effectiveFrom: resolved?.effectiveFrom ?? null,
    };
  }

  @Get('hsn-sac-rates/:id/history')
  // Includes the tenant audit trail for the override and its versions; admin-config history is
  // gated by the override-management permission, not the counter-wide billing.read.
  @RequirePermission('billing.gst-override.manage')
  @ApiOperation({ summary: 'Tenant override version history and audit trail.' })
  @ApiOkResponse({ type: HsnSacOverrideHistoryResponseDto })
  async getRateHistory(@Param('id', ParseUUIDPipe) id: string): Promise<HsnSacOverrideHistoryResponseDto> {
    return this.hsnSacTaxRatesService.getHistory(id);
  }

  @Post('hsn-sac-rates/:id/versions')
  @RequirePermission('billing.gst-override.manage')
  @ApiOperation({ summary: 'Add an effective-dated tenant override version (today or future).' })
  @ApiCreatedResponse({ type: HsnSacOverrideVersionResponseDto })
  async addRateVersion(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateHsnSacRateOverrideVersionDto,
  ): Promise<HsnSacOverrideVersionResponseDto> {
    return this.hsnSacTaxRatesService.addVersion(id, dto);
  }

  @Patch('hsn-sac-rates/:id/versions/:versionId')
  @RequirePermission('billing.gst-override.manage')
  @ApiOperation({ summary: 'Edit a today-or-future tenant override version (past versions are immutable).' })
  @ApiOkResponse({ type: HsnSacOverrideVersionResponseDto })
  async updateRateVersion(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('versionId', ParseUUIDPipe) versionId: string,
    @Body() dto: UpdateHsnSacRateOverrideVersionDto,
  ): Promise<HsnSacOverrideVersionResponseDto> {
    return this.hsnSacTaxRatesService.updateVersion(id, versionId, dto);
  }

  @Get('reports/gst-summary')
  @RequirePermission('billing.read')
  async getGstSummary(@Query() query: GstSummaryQueryDto) {
    return this.hsnSacTaxRatesService.getGstSummary(query.from, query.to);
  }
}
