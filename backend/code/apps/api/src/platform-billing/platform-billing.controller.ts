import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { PermissionGuard, RequirePermission } from '@hospital/auth-guards';
import { PaginationQueryDto } from '@hospital/pagination';
import { SubscriptionBillingService } from './subscription-billing.service.js';
import { SubscribeTenantDto } from './dto/subscribe-tenant.dto.js';
import { ApiOkResponse, ApiCreatedResponse } from '@nestjs/swagger';
import {
  PlatformBillingSubscriptionListResultResponseDto,
  PlatformBillingSubscriptionResponseDto,
  PlatformBillingSubscriptionInvoiceResponseDto,
} from './dto/platform-billing-response.dto.js';

// Platform-only: this is the SaaS vendor's own billing for hospital subscriptions — never
// reachable from a hospital tenant. Same permission as tenant management.
const REQUIRED_PERMISSION = 'system-admin.tenants.manage';

@Controller('platform/billing')
@UseGuards(PermissionGuard)
export class PlatformBillingController {
  constructor(private readonly billingService: SubscriptionBillingService) {}

  @Get('subscriptions')
  @RequirePermission(REQUIRED_PERMISSION)
  @ApiOkResponse({ type: PlatformBillingSubscriptionListResultResponseDto })
  listSubscriptions(@Query() query: PaginationQueryDto) {
    return this.billingService.listSubscriptions(query);
  }

  @Get('tenants/:hospitalId/subscription')
  @RequirePermission(REQUIRED_PERMISSION)
  @ApiOkResponse({ type: PlatformBillingSubscriptionResponseDto })
  async getSubscription(@Param('hospitalId') hospitalId: string) {
    return this.billingService.getSubscription(hospitalId);
  }

  @Post('tenants/:hospitalId/subscribe')
  @RequirePermission(REQUIRED_PERMISSION)
  @ApiCreatedResponse({ type: PlatformBillingSubscriptionResponseDto })
  async subscribe(
    @Param('hospitalId') hospitalId: string,
    @Body() body: SubscribeTenantDto,
  ) {
    return this.billingService.subscribe(hospitalId, body.billingCycle);
  }

  @Post('tenants/:hospitalId/cancel')
  @RequirePermission(REQUIRED_PERMISSION)
  @ApiCreatedResponse({ type: PlatformBillingSubscriptionResponseDto })
  async cancel(@Param('hospitalId') hospitalId: string) {
    return this.billingService.cancelSubscription(hospitalId);
  }

  @Post('tenants/:hospitalId/invoices')
  @RequirePermission(REQUIRED_PERMISSION)
  @ApiCreatedResponse({ type: PlatformBillingSubscriptionInvoiceResponseDto })
  async issueInvoice(@Param('hospitalId') hospitalId: string) {
    return this.billingService.issueInvoice(hospitalId);
  }

  @Get('tenants/:hospitalId/invoices')
  @RequirePermission(REQUIRED_PERMISSION)
  @ApiOkResponse({
    type: PlatformBillingSubscriptionInvoiceResponseDto,
    isArray: true,
  })
  listInvoices(@Param('hospitalId') hospitalId: string) {
    return this.billingService.listInvoices(hospitalId);
  }

  @Post('invoices/:invoiceId/paid')
  @RequirePermission(REQUIRED_PERMISSION)
  @ApiCreatedResponse({ type: PlatformBillingSubscriptionInvoiceResponseDto })
  async markPaid(@Param('invoiceId') invoiceId: string) {
    return this.billingService.markInvoicePaid(invoiceId);
  }
}
