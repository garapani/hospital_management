import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiParam } from '@nestjs/swagger';
import { PermissionGuard, RequirePermission } from '@hospital/auth-guards';
import { RetentionService } from './retention.service.js';
import { BreachContactsService } from './breach-contacts.service.js';
import { UpsertRetentionPolicyDto } from './dto/upsert-retention-policy.dto.js';
import { UpsertBreachContactDto } from './dto/upsert-breach-contact.dto.js';
import {
  BreachContactListResponseDto,
  BreachContactResponseDto,
  RetentionEvaluationResponseDto,
  RetentionPolicyListResponseDto,
  RetentionPolicyResponseDto,
} from './dto/privacy-config-response.dto.js';
import { RETENTION_CATEGORIES } from './entities/retention-policy.entity.js';
import { BREACH_CONTACT_ROLES } from './entities/breach-contact.entity.js';

/**
 * DPDP retention-policy configuration and named breach-contact storage (Phase 8.6).
 *
 * Reads require `privacy.read`; configuration writes and the dry-run evaluation require
 * `privacy.manage` (the same least-privilege split as the data-subject-request/grievance APIs).
 * No route deletes anything — evaluation only flags candidates in its response and audit trail.
 */
@Controller('privacy')
@UseGuards(PermissionGuard)
export class PrivacyConfigController {
  constructor(
    private readonly retentionService: RetentionService,
    private readonly breachContactsService: BreachContactsService,
  ) {}

  @Get('retention-policies')
  @RequirePermission('privacy.read')
  @ApiOperation({
    summary:
      'List retention policies for every data category (unconfigured categories default to disabled)',
  })
  @ApiOkResponse({ type: RetentionPolicyListResponseDto })
  async listRetentionPolicies() {
    return {
      categories: await this.retentionService.listPolicies(),
    };
  }

  @Put('retention-policies/:category')
  @RequirePermission('privacy.manage')
  @ApiParam({ name: 'category', enum: [...RETENTION_CATEGORIES] })
  @ApiOperation({
    summary:
      'Configure one data category retention policy (enabled requires an admin-chosen retentionDays)',
  })
  @ApiOkResponse({ type: RetentionPolicyResponseDto })
  async upsertRetentionPolicy(
    @Param('category') category: string,
    @Body() dto: UpsertRetentionPolicyDto,
  ) {
    return this.retentionService.upsertPolicy(category, dto);
  }

  @Post('retention-policies/evaluate')
  @HttpCode(HttpStatus.OK)
  @RequirePermission('privacy.manage')
  @ApiOperation({
    summary:
      'Dry-run retention candidate evaluation: flags candidates and writes an audit record; never deletes or modifies records',
  })
  @ApiOkResponse({ type: RetentionEvaluationResponseDto })
  async evaluateRetentionPolicies() {
    return this.retentionService.evaluate();
  }

  @Get('breach-contacts')
  @RequirePermission('privacy.read')
  @ApiOperation({
    summary:
      'List named breach contacts for every role (Incident Commander, DPO, Legal)',
  })
  @ApiOkResponse({ type: BreachContactListResponseDto })
  async listBreachContacts() {
    return {
      contacts: await this.breachContactsService.listContacts(),
    };
  }

  @Put('breach-contacts/:role')
  @RequirePermission('privacy.manage')
  @ApiParam({ name: 'role', enum: [...BREACH_CONTACT_ROLES] })
  @ApiOperation({
    summary:
      'Set or replace the named breach contact for one role (name plus email and/or phone)',
  })
  @ApiOkResponse({ type: BreachContactResponseDto })
  async upsertBreachContact(
    @Param('role') role: string,
    @Body() dto: UpsertBreachContactDto,
  ) {
    return this.breachContactsService.upsertContact(role, dto);
  }
}
