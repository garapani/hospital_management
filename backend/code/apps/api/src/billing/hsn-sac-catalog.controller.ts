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
import { HsnSacCatalogService } from './hsn-sac-catalog.service.js';
import { CreatePlatformHsnSacCatalogEntryDto } from './dto/create-platform-hsn-sac-catalog-entry.dto.js';
import { UpdatePlatformHsnSacCatalogEntryDto } from './dto/update-platform-hsn-sac-catalog-entry.dto.js';
import { CreatePlatformHsnSacRateVersionDto } from './dto/create-platform-hsn-sac-rate-version.dto.js';
import { UpdatePlatformHsnSacRateVersionDto } from './dto/update-platform-hsn-sac-rate-version.dto.js';
import { ListPlatformHsnSacCatalogQueryDto } from './dto/list-platform-hsn-sac-catalog.dto.js';
import { HsnSacCatalogEntryResponseDto } from './dto/hsn-sac-catalog-entry-response.dto.js';
import { HsnSacRateVersionResponseDto } from './dto/hsn-sac-rate-version-response.dto.js';
import { HsnSacCatalogHistoryResponseDto } from './dto/hsn-sac-catalog-history-response.dto.js';

// Platform-global HSN/SAC template library (public schema). It is an optional reference library
// that Super Admin curates; tenants browse it and explicitly import codes into their own catalog
// (billing/hsn-sac-rates/templates). A template NEVER applies to an invoice unless imported —
// invoicing resolves only the tenant's own catalog. Reads are available to any billing reader;
// WRITES are gated by billing.gst-catalog.manage, mapped to the Super Admin role only — a
// hospital admin's billing.manage / master-data.manage can never edit templates.
@ApiTags('platform-gst')
@Controller('platform/gst/hsn-sac-catalog')
@UseGuards(PermissionGuard)
export class HsnSacCatalogController {
  constructor(private readonly catalogService: HsnSacCatalogService) {}

  @Get()
  @RequirePermission('billing.read')
  @ApiOperation({
    summary:
      'List the platform-global HSN/SAC template library with each code\'s effective rate for effectiveOn (default today, India date). Reference only — tenants must import a code before it applies.',
  })
  @ApiOkResponse({ type: [HsnSacCatalogEntryResponseDto] })
  async list(@Query() query: ListPlatformHsnSacCatalogQueryDto): Promise<HsnSacCatalogEntryResponseDto[]> {
    return this.catalogService.list(query.effectiveOn);
  }

  @Post()
  @RequirePermission('billing.gst-catalog.manage')
  @ApiOperation({ summary: 'Create a platform-global HSN/SAC template entry with its first effective-dated rate version.' })
  @ApiCreatedResponse({ type: HsnSacCatalogEntryResponseDto })
  async create(@Body() dto: CreatePlatformHsnSacCatalogEntryDto): Promise<HsnSacCatalogEntryResponseDto> {
    return this.catalogService.createEntry(dto);
  }

  @Patch(':id')
  @RequirePermission('billing.gst-catalog.manage')
  @ApiOperation({ summary: 'Update a platform-global template entry\'s description, category, or active flag.' })
  @ApiOkResponse({ type: HsnSacCatalogEntryResponseDto })
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdatePlatformHsnSacCatalogEntryDto,
  ): Promise<HsnSacCatalogEntryResponseDto> {
    return this.catalogService.updateEntry(id, dto);
  }

  @Get(':id/history')
  // The history payload carries the platform audit trail (actor account ids, before/after
  // snapshots), so it stays behind the platform-catalog management permission rather than the
  // tenant-wide billing.read granted to counter staff and auditors.
  @RequirePermission('billing.gst-catalog.manage')
  @ApiOperation({ summary: 'Platform-global template entry with every effective-dated version and its audit trail.' })
  @ApiOkResponse({ type: HsnSacCatalogHistoryResponseDto })
  async history(@Param('id', ParseUUIDPipe) id: string): Promise<HsnSacCatalogHistoryResponseDto> {
    return this.catalogService.getHistory(id);
  }

  @Post(':id/versions')
  @RequirePermission('billing.gst-catalog.manage')
  @ApiOperation({ summary: 'Create a future-dated (or effective-today) rate version for a platform-global template code.' })
  @ApiCreatedResponse({ type: HsnSacRateVersionResponseDto })
  async addVersion(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreatePlatformHsnSacRateVersionDto,
  ): Promise<HsnSacRateVersionResponseDto> {
    return this.catalogService.addVersion(id, dto);
  }

  @Patch(':id/versions/:versionId')
  @RequirePermission('billing.gst-catalog.manage')
  @ApiOperation({ summary: 'Edit a today-or-future platform-global template rate version (past versions are immutable).' })
  @ApiOkResponse({ type: HsnSacRateVersionResponseDto })
  async updateVersion(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('versionId', ParseUUIDPipe) versionId: string,
    @Body() dto: UpdatePlatformHsnSacRateVersionDto,
  ): Promise<HsnSacRateVersionResponseDto> {
    return this.catalogService.updateVersion(id, versionId, dto);
  }
}
