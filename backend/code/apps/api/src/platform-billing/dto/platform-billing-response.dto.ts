import { ApiProperty } from '@nestjs/swagger';

export class PlatformBillingSubscriptionListResultResponseDtoDataItemDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  tenantId!: string;

  @ApiProperty({ type: String })
  packageCode!: string;

  @ApiProperty({ enum: ['monthly', 'annual'] })
  billingCycle!: 'monthly' | 'annual';

  @ApiProperty({ type: Number })
  pricePerCycle!: number;

  @ApiProperty({ enum: ['active', 'canceled'] })
  status!: 'active' | 'canceled';

  @ApiProperty({ type: String })
  currentPeriodStart!: string;

  @ApiProperty({ type: String })
  currentPeriodEnd!: string;

  @ApiProperty({ type: String })
  createdAt!: string;
}

export class PlatformBillingSubscriptionListResultResponseDtoMetaDto {
  @ApiProperty({ type: Number })
  total!: number;

  @ApiProperty({ type: Number })
  page!: number;

  @ApiProperty({ type: Number })
  limit!: number;

  @ApiProperty({ type: Number })
  totalPages!: number;
}

export class PlatformBillingSubscriptionListResultResponseDto {
  @ApiProperty({
    type: () => [PlatformBillingSubscriptionListResultResponseDtoDataItemDto],
  })
  data!: PlatformBillingSubscriptionListResultResponseDtoDataItemDto[];

  @ApiProperty({
    type: () => PlatformBillingSubscriptionListResultResponseDtoMetaDto,
  })
  meta!: PlatformBillingSubscriptionListResultResponseDtoMetaDto;
}

export class PlatformBillingSubscriptionResponseDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  tenantId!: string;

  @ApiProperty({ type: String })
  packageCode!: string;

  @ApiProperty({ enum: ['monthly', 'annual'] })
  billingCycle!: 'monthly' | 'annual';

  @ApiProperty({ type: Number })
  pricePerCycle!: number;

  @ApiProperty({ enum: ['active', 'canceled'] })
  status!: 'active' | 'canceled';

  @ApiProperty({ type: String })
  currentPeriodStart!: string;

  @ApiProperty({ type: String })
  currentPeriodEnd!: string;

  @ApiProperty({ type: String })
  createdAt!: string;
}

export class PlatformBillingSubscriptionInvoiceResponseDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  subscriptionId!: string;

  @ApiProperty({ type: String })
  tenantId!: string;

  @ApiProperty({ type: String })
  periodStart!: string;

  @ApiProperty({ type: String })
  periodEnd!: string;

  @ApiProperty({ type: Number })
  amount!: number;

  @ApiProperty({ enum: ['open', 'paid'] })
  status!: 'open' | 'paid';

  @ApiProperty({ type: String })
  issuedAt!: string;

  @ApiProperty({ type: String, nullable: true })
  paidAt!: string;
}
