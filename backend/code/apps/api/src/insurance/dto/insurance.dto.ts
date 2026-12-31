import {
  IsDateString,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Min,
} from 'class-validator';
import { PaginationQueryDto } from '@hospital/pagination';
import { ApiProperty } from '@nestjs/swagger';
import type { InsurancePayerType } from '../entities/insurance-payer.entity.js';
import {
  INSURANCE_CLAIM_STATUSES,
  type InsuranceClaimStatus,
} from '../entities/insurance-claim.entity.js';

export class CreatePayerDto {
  @ApiProperty({ type: String })
  @IsString()
  name!: string;

  @ApiProperty({ enum: ['Government', 'Private'] })
  @IsIn(['Government', 'Private'])
  type!: InsurancePayerType;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  contactPerson?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  phone?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  address?: string;
}

// Was previously bound in the controller as `PaginationQueryDto & { patientId?: string }` — an
// inline intersection type with no runtime class, so Nest couldn't resolve a metatype for it and
// skipped validation entirely regardless of `whitelist` (see 2.14 Phase B / claude-code-tasks.md
// 2.18). A real `extends`-based class fixes that.
export class ListPoliciesQueryDto extends PaginationQueryDto {
  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsUUID()
  patientId?: string;
}

export class UpdatePayerDto {
  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  name?: string;

  @ApiProperty({ enum: ['Government', 'Private'], required: false })
  @IsOptional()
  @IsIn(['Government', 'Private'])
  type?: InsurancePayerType;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  contactPerson?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  phone?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  address?: string;
}

export class CreatePolicyDto {
  // uuid columns — the §107 write-path-uuid rule.
  @ApiProperty({ type: String })
  @IsUUID()
  patientId!: string;

  @ApiProperty({ type: String })
  @IsUUID()
  payerId!: string;

  @ApiProperty({ type: String })
  @IsString()
  policyNumber!: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  insuredName?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  relationshipToInsured?: string;

  @ApiProperty({ type: String })
  @IsDateString()
  coverageStartDate!: string;

  @ApiProperty({ type: String })
  @IsDateString()
  coverageEndDate!: string;

  @ApiProperty({ type: Number })
  @IsNumber()
  @Min(0)
  sumInsured!: number;

  @ApiProperty({ type: Number, required: false })
  @IsOptional()
  @IsNumber()
  copayPercent?: number;
}

export class UpdatePolicyDto {
  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  policyNumber?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  insuredName?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  relationshipToInsured?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsDateString()
  coverageStartDate?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsDateString()
  coverageEndDate?: string;

  @ApiProperty({ type: Number, required: false })
  @IsOptional()
  @IsNumber()
  @Min(0)
  sumInsured?: number;

  @ApiProperty({ type: Number, required: false })
  @IsOptional()
  @IsNumber()
  copayPercent?: number;
}

export class CreateClaimDto {
  // uuid columns — the §107 write-path-uuid rule.
  @ApiProperty({ type: String })
  @IsUUID()
  patientId!: string;

  @ApiProperty({ type: String })
  @IsUUID()
  policyId!: string;

  @ApiProperty({ type: String })
  @IsString()
  invoiceId!: string;

  @ApiProperty({ type: Number })
  @IsNumber()
  @Min(0)
  amountClaimed!: number;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  remarks?: string;
}

export class ApproveClaimDto {
  @ApiProperty({ type: Number })
  @IsNumber()
  @Min(0)
  amountApproved!: number;
}

export class RejectClaimDto {
  @ApiProperty({ type: String })
  @IsString()
  remarks!: string;
}

export class CheckCoverageQueryDto {
  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  date?: string;
}

export class ListClaimsQueryDto extends PaginationQueryDto {
  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsUUID()
  patientId?: string;

  @ApiProperty({
    enum: ['Draft', 'Submitted', 'Approved', 'Paid', 'Rejected'],
    required: false,
  })
  @IsOptional()
  @IsIn(INSURANCE_CLAIM_STATUSES)
  status?: InsuranceClaimStatus;
}
