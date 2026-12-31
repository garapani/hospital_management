import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { PermissionGuard, RequirePermission } from '@hospital/auth-guards';
import {
  CreateHsnSacTaxRateDto,
  GstSummaryQueryDto,
  UpdateHsnSacTaxRateDto,
} from './dto/hsn-sac-tax-rate.dto.js';
import { HsnSacTaxRatesService } from './hsn-sac-tax-rates.service.js';

@Controller('billing')
@UseGuards(PermissionGuard)
export class HsnSacTaxRatesController {
  constructor(private readonly hsnSacTaxRatesService: HsnSacTaxRatesService) {}

  @Get('hsn-sac-rates')
  @RequirePermission('billing.read')
  async listRates() {
    return this.hsnSacTaxRatesService.list();
  }

  @Post('hsn-sac-rates')
  @RequirePermission('billing.manage')
  async createRate(@Body() dto: CreateHsnSacTaxRateDto) {
    return this.hsnSacTaxRatesService.create(dto);
  }

  @Patch('hsn-sac-rates/:id')
  @RequirePermission('billing.manage')
  async updateRate(@Param('id') id: string, @Body() dto: UpdateHsnSacTaxRateDto) {
    return this.hsnSacTaxRatesService.update(id, dto);
  }

  @Get('reports/gst-summary')
  @RequirePermission('billing.read')
  async getGstSummary(@Query() query: GstSummaryQueryDto) {
    return this.hsnSacTaxRatesService.getGstSummary(query.from, query.to);
  }
}
