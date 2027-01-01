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
import { InsuranceClaimsService } from './insurance-claims.service.js';
import {
  ApproveClaimDto,
  CheckCoverageQueryDto,
  CreateClaimDto,
  CreatePayerDto,
  CreatePolicyDto,
  ListClaimsQueryDto,
  ListPoliciesQueryDto,
  RejectClaimDto,
  UpdatePayerDto,
  UpdatePolicyDto,
} from './dto/insurance.dto.js';
import { ApiOkResponse, ApiCreatedResponse } from '@nestjs/swagger';
import {
  InsuranceInsurancePayerResponseDto,
  InsurancePatientPolicyListResponseDto,
  InsurancePatientPolicyResponseDto,
  InsuranceCoverageResultResponseDto,
  InsuranceInsuranceClaimListResponseDto,
  InsuranceInsuranceClaimResponseDto,
} from './dto/insurance-response.dto.js';

@Controller('insurance')
@UseGuards(PermissionGuard)
export class InsuranceController {
  constructor(
    private readonly insuranceClaimsService: InsuranceClaimsService,
  ) {}

  // Payers
  @Post('payers')
  @RequirePermission('insurance.manage')
  @ApiCreatedResponse({ type: InsuranceInsurancePayerResponseDto })
  async createPayer(@Body() dto: CreatePayerDto) {
    return this.insuranceClaimsService.createPayer(dto);
  }

  @Get('payers')
  @RequirePermission('insurance.read')
  @ApiOkResponse({ type: InsuranceInsurancePayerResponseDto, isArray: true })
  async listPayers() {
    return this.insuranceClaimsService.listPayers();
  }

  @Patch('payers/:id')
  @RequirePermission('insurance.manage')
  @ApiOkResponse({ type: InsuranceInsurancePayerResponseDto })
  async updatePayer(@Param('id') id: string, @Body() dto: UpdatePayerDto) {
    return this.insuranceClaimsService.updatePayer(id, dto);
  }

  @Patch('payers/:id/deactivate')
  @RequirePermission('insurance.manage')
  @ApiOkResponse({ type: InsuranceInsurancePayerResponseDto })
  async deactivatePayer(@Param('id') id: string) {
    return this.insuranceClaimsService.deactivatePayer(id);
  }

  @Patch('payers/:id/reactivate')
  @RequirePermission('insurance.manage')
  @ApiOkResponse({ type: InsuranceInsurancePayerResponseDto })
  async reactivatePayer(@Param('id') id: string) {
    return this.insuranceClaimsService.reactivatePayer(id);
  }

  // Policies
  @Post('policies')
  @RequirePermission('insurance.manage')
  @ApiCreatedResponse({ type: InsurancePatientPolicyResponseDto })
  async createPolicy(@Body() dto: CreatePolicyDto) {
    return this.insuranceClaimsService.createPolicy(dto);
  }

  @Get('policies')
  @RequirePermission('insurance.read')
  @ApiOkResponse({ type: InsurancePatientPolicyListResponseDto })
  async listPolicies(@Query() query: ListPoliciesQueryDto) {
    return this.insuranceClaimsService.listPolicies(query);
  }

  @Get('policies/:id')
  @RequirePermission('insurance.read')
  async getPolicy(@Param('id') id: string) {
    return this.insuranceClaimsService.getPolicy(id);
  }

  @Get('policies/:id/coverage')
  @RequirePermission('insurance.read')
  @ApiOkResponse({ type: InsuranceCoverageResultResponseDto })
  async checkCoverage(
    @Param('id') id: string,
    @Query() query: CheckCoverageQueryDto,
  ) {
    return this.insuranceClaimsService.checkCoverage(id, query.date);
  }

  @Patch('policies/:id')
  @RequirePermission('insurance.manage')
  async updatePolicy(@Param('id') id: string, @Body() dto: UpdatePolicyDto) {
    return this.insuranceClaimsService.updatePolicy(id, dto);
  }

  @Patch('policies/:id/deactivate')
  @RequirePermission('insurance.manage')
  @ApiOkResponse({ type: InsurancePatientPolicyResponseDto })
  async deactivatePolicy(@Param('id') id: string) {
    return this.insuranceClaimsService.deactivatePolicy(id);
  }

  @Patch('policies/:id/reactivate')
  @RequirePermission('insurance.manage')
  @ApiOkResponse({ type: InsurancePatientPolicyResponseDto })
  async reactivatePolicy(@Param('id') id: string) {
    return this.insuranceClaimsService.reactivatePolicy(id);
  }

  // Claims
  @Post('claims')
  @RequirePermission('insurance.manage')
  @ApiCreatedResponse({ type: InsuranceInsuranceClaimResponseDto })
  async createClaim(@Body() dto: CreateClaimDto) {
    return this.insuranceClaimsService.createClaim(dto);
  }

  @Get('claims')
  @RequirePermission('insurance.read')
  @ApiOkResponse({ type: InsuranceInsuranceClaimListResponseDto })
  async listClaims(@Query() query: ListClaimsQueryDto) {
    return this.insuranceClaimsService.listClaims(query);
  }

  @Get('claims/:id')
  @RequirePermission('insurance.read')
  async getClaim(@Param('id') id: string) {
    return this.insuranceClaimsService.getClaim(id);
  }

  @Post('claims/:id/submit')
  @RequirePermission('insurance.manage')
  @ApiCreatedResponse({ type: InsuranceInsuranceClaimResponseDto })
  async submitClaim(@Param('id') id: string) {
    return this.insuranceClaimsService.submitClaim(id);
  }

  @Post('claims/:id/approve')
  @RequirePermission('insurance.manage')
  @ApiCreatedResponse({ type: InsuranceInsuranceClaimResponseDto })
  async approveClaim(@Param('id') id: string, @Body() dto: ApproveClaimDto) {
    return this.insuranceClaimsService.approveClaim(id, dto.amountApproved);
  }

  @Post('claims/:id/reject')
  @RequirePermission('insurance.manage')
  @ApiCreatedResponse({ type: InsuranceInsuranceClaimResponseDto })
  async rejectClaim(@Param('id') id: string, @Body() dto: RejectClaimDto) {
    return this.insuranceClaimsService.rejectClaim(id, dto.remarks);
  }

  @Post('claims/:id/pay')
  @RequirePermission('insurance.manage')
  @ApiCreatedResponse({ type: InsuranceInsuranceClaimResponseDto })
  async markClaimPaid(@Param('id') id: string) {
    return this.insuranceClaimsService.markClaimPaid(id);
  }
}
