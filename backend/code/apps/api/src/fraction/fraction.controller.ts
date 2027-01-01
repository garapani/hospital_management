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
import { FractionService } from './fraction.service.js';
import { CreateEntryDto } from './dto/create-entry.dto.js';
import { CreateRuleDto } from './dto/create-rule.dto.js';
import { ListEntriesQueryDto } from './dto/list-entries.dto.js';
import { ListRulesQueryDto } from './dto/list-rules.dto.js';
import { ApiOkResponse, ApiCreatedResponse } from '@nestjs/swagger';
import {
  FractionFractionRuleListResponseDto,
  FractionFractionRuleResponseDto,
  FractionFractionEntryListResponseDto,
  FractionFractionEntryResponseDto,
} from './dto/fraction-response.dto.js';

@Controller('fraction')
@UseGuards(PermissionGuard)
export class FractionController {
  constructor(private readonly fractionService: FractionService) {}

  @Post('rules')
  @RequirePermission('fraction.manage')
  @ApiCreatedResponse({ type: FractionFractionRuleResponseDto })
  async createRule(@Body() dto: CreateRuleDto) {
    return this.fractionService.createRule(dto);
  }

  @Get('rules')
  @RequirePermission('fraction.read')
  @ApiOkResponse({ type: FractionFractionRuleListResponseDto })
  async listRules(@Query() query: ListRulesQueryDto) {
    return this.fractionService.listRules(query);
  }

  @Patch('rules/:id/deactivate')
  @RequirePermission('fraction.manage')
  @ApiOkResponse({ type: FractionFractionRuleResponseDto })
  async deactivateRule(@Param('id') id: string) {
    return this.fractionService.deactivateRule(id);
  }

  @Patch('rules/:id/reactivate')
  @RequirePermission('fraction.manage')
  @ApiOkResponse({ type: FractionFractionRuleResponseDto })
  async reactivateRule(@Param('id') id: string) {
    return this.fractionService.reactivateRule(id);
  }

  @Post('entries')
  @RequirePermission('fraction.manage')
  @ApiCreatedResponse({ type: FractionFractionEntryResponseDto })
  async recordEntry(@Body() dto: CreateEntryDto) {
    return this.fractionService.recordEntry(dto);
  }

  @Get('entries')
  @RequirePermission('fraction.read')
  @ApiOkResponse({ type: FractionFractionEntryListResponseDto })
  async listEntries(@Query() query: ListEntriesQueryDto) {
    return this.fractionService.listEntries(query);
  }

  @Get('entries/:id')
  @RequirePermission('fraction.read')
  async getEntry(@Param('id') id: string) {
    return this.fractionService.getEntry(id);
  }

  @Patch('entries/:id/reverse')
  @RequirePermission('fraction.manage')
  async reverseEntry(@Param('id') id: string) {
    return this.fractionService.reverseEntry(id);
  }
}
