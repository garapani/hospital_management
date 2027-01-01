import { Body, Controller, Get, Patch, UseGuards } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PermissionGuard, RequirePermission } from '@hospital/auth-guards';
import { BillingSettingsService } from './billing-settings.service.js';
import { BillingSettings } from './entities/billing-settings.entity.js';
import { UpdateBillingSettingsDto } from './dto/update-billing-settings.dto.js';
import { BillingSettingsResponseDto } from './dto/billing-settings-response.dto.js';

function iso(value: Date | string | null | undefined): string | null {
  if (value === null || value === undefined) {
    return null;
  }
  return value instanceof Date ? value.toISOString() : String(value);
}

@ApiTags('billing')
@Controller('billing/settings')
@UseGuards(PermissionGuard)
export class BillingSettingsController {
  constructor(
    private readonly billingSettingsService: BillingSettingsService,
  ) {}

  @Get()
  @RequirePermission('billing.read')
  @ApiOperation({
    summary:
      'Get the tenant billing settings, including defaultTaxPercent (the fallback GST rate for auto-captured lines).',
  })
  @ApiOkResponse({
    type: BillingSettingsResponseDto,
    description: 'Returns null before any settings have been saved.',
  })
  async get(): Promise<BillingSettingsResponseDto | null> {
    return this.toResponse(await this.billingSettingsService.get());
  }

  @Patch()
  @RequirePermission('master-data.manage')
  @ApiOperation({
    summary:
      'Create or overwrite the tenant billing settings (gstin, stateCode, hospitalLegalName, defaultTaxPercent).',
  })
  @ApiOkResponse({ type: BillingSettingsResponseDto })
  async update(
    @Body() dto: UpdateBillingSettingsDto,
  ): Promise<BillingSettingsResponseDto> {
    return this.toResponse(
      await this.billingSettingsService.update(dto),
    ) as BillingSettingsResponseDto;
  }

  private toResponse(
    settings: BillingSettings | null,
  ): BillingSettingsResponseDto | null {
    if (!settings) {
      return null;
    }
    return {
      id: settings.id,
      gstin: settings.gstin,
      stateCode: settings.stateCode,
      hospitalLegalName: settings.hospitalLegalName,
      defaultTaxPercent: Number(settings.defaultTaxPercent),
      createdAt: iso(settings.createdAt) as string,
      createdBy: settings.createdBy ?? null,
      updatedAt: iso(settings.updatedAt) as string,
      updatedBy: settings.updatedBy ?? null,
      deletedAt: iso(settings.deletedAt),
    };
  }
}
