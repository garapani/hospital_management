import { ApiProperty } from '@nestjs/swagger';

export class InsuranceInsurancePayerResponseDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  name!: string;

  @ApiProperty({ enum: ['Government', 'Private'] })
  type!: 'Government' | 'Private';

  @ApiProperty({ type: String, nullable: true })
  contactPerson!: string;

  @ApiProperty({ type: String, nullable: true })
  phone!: string;

  @ApiProperty({ type: String, nullable: true })
  address!: string;

  @ApiProperty({ type: Boolean })
  isActive!: boolean;

  @ApiProperty({ type: String })
  createdAt!: string;

  @ApiProperty({ type: String })
  updatedAt!: string;
}

export class InsurancePatientPolicyListResponseDtoDataItemDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  patientId!: string;

  @ApiProperty({ type: String })
  payerId!: string;

  @ApiProperty({ type: String })
  policyNumber!: string;

  @ApiProperty({ type: String, nullable: true })
  insuredName!: string;

  @ApiProperty({ type: String, nullable: true })
  relationshipToInsured!: string;

  @ApiProperty({ type: String })
  coverageStartDate!: string;

  @ApiProperty({ type: String })
  coverageEndDate!: string;

  @ApiProperty({ type: Number })
  sumInsured!: number;

  @ApiProperty({ type: Number })
  copayPercent!: number;

  @ApiProperty({ type: Boolean })
  isActive!: boolean;

  @ApiProperty({ type: String })
  createdAt!: string;

  @ApiProperty({ type: String })
  updatedAt!: string;
}

export class InsurancePatientPolicyListResponseDtoMetaDto {
  @ApiProperty({ type: Number })
  total!: number;

  @ApiProperty({ type: Number })
  page!: number;

  @ApiProperty({ type: Number })
  limit!: number;

  @ApiProperty({ type: Number })
  totalPages!: number;
}

export class InsurancePatientPolicyListResponseDto {
  @ApiProperty({
    type: () => [InsurancePatientPolicyListResponseDtoDataItemDto],
  })
  data!: InsurancePatientPolicyListResponseDtoDataItemDto[];

  @ApiProperty({ type: () => InsurancePatientPolicyListResponseDtoMetaDto })
  meta!: InsurancePatientPolicyListResponseDtoMetaDto;
}

export class InsurancePatientPolicyResponseDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  patientId!: string;

  @ApiProperty({ type: String })
  payerId!: string;

  @ApiProperty({ type: String })
  policyNumber!: string;

  @ApiProperty({ type: String, nullable: true })
  insuredName!: string;

  @ApiProperty({ type: String, nullable: true })
  relationshipToInsured!: string;

  @ApiProperty({ type: String })
  coverageStartDate!: string;

  @ApiProperty({ type: String })
  coverageEndDate!: string;

  @ApiProperty({ type: Number })
  sumInsured!: number;

  @ApiProperty({ type: Number })
  copayPercent!: number;

  @ApiProperty({ type: Boolean })
  isActive!: boolean;

  @ApiProperty({ type: String })
  createdAt!: string;

  @ApiProperty({ type: String })
  updatedAt!: string;
}

export class InsuranceCoverageResultResponseDto {
  @ApiProperty({ type: Boolean })
  eligible!: boolean;

  @ApiProperty({ type: String })
  policyId!: string;

  @ApiProperty({ type: String })
  payerName!: string;

  @ApiProperty({ type: String })
  coverageStartDate!: string;

  @ApiProperty({ type: String })
  coverageEndDate!: string;

  @ApiProperty({ type: Number })
  copayPercent!: number;

  @ApiProperty({ type: Number })
  sumInsured!: number;

  @ApiProperty({ type: String, required: false })
  reason?: string;
}

export class InsuranceInsuranceClaimListResponseDtoDataItemDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  claimNumber!: string;

  @ApiProperty({ type: String })
  patientId!: string;

  @ApiProperty({ type: String })
  policyId!: string;

  @ApiProperty({ type: String })
  invoiceId!: string;

  @ApiProperty({ type: Number })
  amountClaimed!: number;

  @ApiProperty({ type: Number, nullable: true })
  amountApproved!: number;

  @ApiProperty({ enum: ['Draft', 'Paid', 'Submitted', 'Approved', 'Rejected'] })
  status!: 'Draft' | 'Paid' | 'Submitted' | 'Approved' | 'Rejected';

  @ApiProperty({ type: String, nullable: true })
  remarks!: string;

  @ApiProperty({ type: String })
  submittedBy!: string;

  @ApiProperty({ type: String, nullable: true })
  processedBy!: string;

  @ApiProperty({ type: String, nullable: true })
  submittedAt!: string;

  @ApiProperty({ type: String, nullable: true })
  processedAt!: string;

  @ApiProperty({ type: String })
  createdAt!: string;

  @ApiProperty({ type: String })
  updatedAt!: string;
}

export class InsuranceInsuranceClaimListResponseDtoMetaDto {
  @ApiProperty({ type: Number })
  total!: number;

  @ApiProperty({ type: Number })
  page!: number;

  @ApiProperty({ type: Number })
  limit!: number;

  @ApiProperty({ type: Number })
  totalPages!: number;
}

export class InsuranceInsuranceClaimListResponseDto {
  @ApiProperty({
    type: () => [InsuranceInsuranceClaimListResponseDtoDataItemDto],
  })
  data!: InsuranceInsuranceClaimListResponseDtoDataItemDto[];

  @ApiProperty({ type: () => InsuranceInsuranceClaimListResponseDtoMetaDto })
  meta!: InsuranceInsuranceClaimListResponseDtoMetaDto;
}

export class InsuranceInsuranceClaimResponseDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  claimNumber!: string;

  @ApiProperty({ type: String })
  patientId!: string;

  @ApiProperty({ type: String })
  policyId!: string;

  @ApiProperty({ type: String })
  invoiceId!: string;

  @ApiProperty({ type: Number })
  amountClaimed!: number;

  @ApiProperty({ type: Number, nullable: true })
  amountApproved!: number;

  @ApiProperty({ enum: ['Draft', 'Paid', 'Submitted', 'Approved', 'Rejected'] })
  status!: 'Draft' | 'Paid' | 'Submitted' | 'Approved' | 'Rejected';

  @ApiProperty({ type: String, nullable: true })
  remarks!: string;

  @ApiProperty({ type: String })
  submittedBy!: string;

  @ApiProperty({ type: String, nullable: true })
  processedBy!: string;

  @ApiProperty({ type: String, nullable: true })
  submittedAt!: string;

  @ApiProperty({ type: String, nullable: true })
  processedAt!: string;

  @ApiProperty({ type: String })
  createdAt!: string;

  @ApiProperty({ type: String })
  updatedAt!: string;
}
