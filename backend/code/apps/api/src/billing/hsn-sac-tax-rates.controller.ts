import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  StreamableFile,
  UseGuards,
} from '@nestjs/common';
import {
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiProduces,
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
import { ListHsnSacTemplatesQueryDto } from './dto/list-hsn-sac-templates.dto.js';
import { ImportHsnSacTemplatesDto } from './dto/import-hsn-sac-templates.dto.js';
import { HsnSacTemplateEntryResponseDto } from './dto/hsn-sac-template-entry-response.dto.js';
import { HsnSacTemplateImportResultResponseDto } from './dto/hsn-sac-template-import-result-response.dto.js';
import { HsnSacOverrideHistoryResponseDto } from './dto/hsn-sac-override-history-response.dto.js';
import { HsnSacOverrideVersionResponseDto } from './dto/hsn-sac-override-version-response.dto.js';
import { GstSummaryReportDto } from './dto/gst-summary-report-response.dto.js';
import { HsnSacTaxRatesService } from './hsn-sac-tax-rates.service.js';
import { GstRateResolverService } from './gst-rate-resolver.service.js';
import { GstSummaryExportService } from './gst-summary-export.service.js';
import { HsnSacTaxRatesHsnSacTaxRateResponseDto } from './dto/hsn-sac-tax-rates-response.dto.js';

// Tenant-scoped HSN/SAC catalog (the only source used when invoicing) and GST summary. The
// platform-global template library lives on HsnSacCatalogController under
// /platform/gst/hsn-sac-catalog — hospital admins can never edit templates
// (billing.gst-catalog.manage is mapped to Super Admin only), and templates never apply to a
// tenant's invoices unless the tenant explicitly imports the codes here.
@ApiTags('billing')
@Controller('billing')
@UseGuards(PermissionGuard)
export class HsnSacTaxRatesController {
  constructor(
    private readonly hsnSacTaxRatesService: HsnSacTaxRatesService,
    private readonly gstRateResolverService: GstRateResolverService,
    private readonly gstSummaryExportService: GstSummaryExportService,
  ) {}

  @Get('hsn-sac-rates')
  @RequirePermission('billing.read')
  @ApiOperation({
    summary: "List this tenant's HSN/SAC catalog (flat view).",
  })
  @ApiOkResponse({
    type: HsnSacTaxRatesHsnSacTaxRateResponseDto,
    isArray: true,
  })
  async listRates() {
    return this.hsnSacTaxRatesService.list();
  }

  @Post('hsn-sac-rates')
  @RequirePermission('billing.gst-override.manage')
  @ApiOperation({
    summary:
      'Create a tenant HSN/SAC catalog entry (effective today unless effectiveFrom is supplied).',
  })
  @ApiCreatedResponse({ type: HsnSacTaxRatesHsnSacTaxRateResponseDto })
  async createRate(@Body() dto: CreateHsnSacTaxRateDto) {
    return this.hsnSacTaxRatesService.create(dto);
  }

  @Patch('hsn-sac-rates/:id')
  @RequirePermission('billing.gst-override.manage')
  @ApiOperation({
    summary:
      "Update a tenant catalog entry's metadata and/or add/edit today's or a future rate version.",
  })
  @ApiOkResponse({ type: HsnSacTaxRatesHsnSacTaxRateResponseDto })
  async updateRate(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateHsnSacTaxRateDto,
  ) {
    return this.hsnSacTaxRatesService.update(id, dto);
  }

  @Get('hsn-sac-rates/resolve')
  @RequirePermission('billing.read')
  @ApiOperation({
    summary:
      "Resolve the effective HSN/SAC rate for a date from this tenant's catalog (tenant catalog → no match; global templates are never used implicitly).",
  })
  @ApiOkResponse({ type: ResolvedHsnSacRateResponseDto })
  async resolveRate(
    @Query() query: ResolveHsnSacRateQueryDto,
  ): Promise<ResolvedHsnSacRateResponseDto> {
    const resolved = await this.gstRateResolverService.resolveForDate(
      query.code,
      query.effectiveOn,
    );
    return {
      code: query.code.trim().toUpperCase(),
      matched: resolved !== null,
      ratePercent: resolved?.ratePercent ?? null,
      source: resolved?.source ?? null,
      effectiveFrom: resolved?.effectiveFrom ?? null,
    };
  }

  @Get('hsn-sac-rates/templates')
  @RequirePermission('billing.read')
  @ApiOperation({
    summary:
      "List the platform-global HSN/SAC template library's active entries with their effective rate for effectiveOn (reference only — import a code to use it).",
  })
  @ApiOkResponse({ type: [HsnSacTemplateEntryResponseDto] })
  async listTemplates(
    @Query() query: ListHsnSacTemplatesQueryDto,
  ): Promise<HsnSacTemplateEntryResponseDto[]> {
    return this.hsnSacTaxRatesService.listTemplates(query.effectiveOn);
  }

  @Post('hsn-sac-rates/templates/import')
  @RequirePermission('billing.gst-override.manage')
  @ApiOperation({
    summary:
      "Copy selected platform-global template codes (with all effective-dated versions) into this tenant's HSN/SAC catalog; existing tenant codes are skipped, never overwritten.",
  })
  @ApiCreatedResponse({ type: HsnSacTemplateImportResultResponseDto })
  async importTemplates(
    @Body() dto: ImportHsnSacTemplatesDto,
  ): Promise<HsnSacTemplateImportResultResponseDto> {
    return this.hsnSacTaxRatesService.importTemplates(dto.codes);
  }

  @Get('hsn-sac-rates/:id/history')
  // Includes the tenant audit trail for the override and its versions; admin-config history is
  // gated by the override-management permission, not the counter-wide billing.read.
  @RequirePermission('billing.gst-override.manage')
  @ApiOperation({ summary: 'Tenant HSN/SAC catalog entry version history and audit trail.' })
  @ApiOkResponse({ type: HsnSacOverrideHistoryResponseDto })
  async getRateHistory(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<HsnSacOverrideHistoryResponseDto> {
    return this.hsnSacTaxRatesService.getHistory(id);
  }

  @Post('hsn-sac-rates/:id/versions')
  @RequirePermission('billing.gst-override.manage')
  @ApiOperation({
    summary:
      'Add an effective-dated tenant catalog rate version (today or future).',
  })
  @ApiCreatedResponse({ type: HsnSacOverrideVersionResponseDto })
  async addRateVersion(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateHsnSacRateOverrideVersionDto,
  ): Promise<HsnSacOverrideVersionResponseDto> {
    return this.hsnSacTaxRatesService.addVersion(id, dto);
  }

  @Patch('hsn-sac-rates/:id/versions/:versionId')
  @RequirePermission('billing.gst-override.manage')
  @ApiOperation({
    summary:
      'Edit a today-or-future tenant catalog rate version (past versions are immutable).',
  })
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
  @ApiOperation({
    summary:
      'Internal HSN/SAC-wise outward-supply summary by tax rate (CGST/SGST/IGST split, taxable value, total tax, invoice totals) using invoice-line snapshots.',
    description:
      'Date bounds (`from`/`to`) are inclusive and compare the invoice creation date in India (Asia/Kolkata). Cancelled and soft-deleted invoices are excluded. Not an official GSTR-1/3B filing format.',
  })
  @ApiOkResponse({ type: GstSummaryReportDto })
  async getGstSummary(
    @Query() query: GstSummaryQueryDto,
  ): Promise<GstSummaryReportDto> {
    return this.hsnSacTaxRatesService.getGstSummary(query.from, query.to);
  }

  @Get('reports/gst-summary/export.csv')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="gst-summary.csv"')
  @RequirePermission('billing.read')
  @ApiOperation({
    summary:
      'Download the internal GST outward-supply summary as RFC 4180 CSV.',
    description:
      'One HSN_SAC row per HSN/SAC + tax-rate bucket, a TOTAL row, and an INVOICE_TOTALS row (invoice-header totals) for reconciliation. Accepts the same from/to filters as GET /billing/reports/gst-summary.',
  })
  @ApiProduces('text/csv')
  @ApiOkResponse({
    description: 'RFC 4180 CSV text with CRLF line endings.',
    schema: { type: 'string' },
  })
  async exportGstSummaryCsv(
    @Query() query: GstSummaryQueryDto,
  ): Promise<string> {
    return this.gstSummaryExportService.exportCsv(query.from, query.to);
  }

  @Get('reports/gst-summary/export.xlsx')
  @Header(
    'Content-Type',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  )
  @Header('Content-Disposition', 'attachment; filename="gst-summary.xlsx"')
  @RequirePermission('billing.read')
  @ApiOperation({
    summary:
      'Download the internal GST outward-supply summary as an XLSX workbook.',
    description:
      'One "GST Summary" sheet mirroring the CSV table: HSN_SAC rows, a TOTAL row, and an INVOICE_TOTALS row for reconciliation. Accepts the same from/to filters as GET /billing/reports/gst-summary.',
  })
  @ApiProduces(
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  )
  @ApiOkResponse({
    description: 'XLSX workbook binary (StreamableFile).',
    schema: { type: 'string', format: 'binary' },
  })
  async exportGstSummaryExcel(
    @Query() query: GstSummaryQueryDto,
  ): Promise<StreamableFile> {
    const buffer = await this.gstSummaryExportService.exportXlsx(
      query.from,
      query.to,
    );
    return new StreamableFile(buffer);
  }
}
