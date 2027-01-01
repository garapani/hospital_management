import { ApiProperty } from '@nestjs/swagger';

export class ReportingReportingOverviewResponseDtoEventCountsByTypeItemDto {
  @ApiProperty({ type: String })
  eventType!: string;

  @ApiProperty({ type: Number })
  count!: number;
}

export class ReportingReportingOverviewResponseDtoEventCountsByDayItemDto {
  @ApiProperty({ type: String })
  date!: string;

  @ApiProperty({ type: String })
  eventType!: string;

  @ApiProperty({ type: Number })
  count!: number;
}

export class ReportingReportingOverviewResponseDtoRevenueSummaryDto {
  @ApiProperty({ type: Number })
  netAmount!: number;

  @ApiProperty({ type: Number })
  paymentsCollected!: number;

  @ApiProperty({ type: Number })
  refundsIssued!: number;

  @ApiProperty({ type: Number })
  paymentCount!: number;

  @ApiProperty({ type: Number })
  returnCount!: number;
}

export class ReportingReportingOverviewResponseDtoRevenueByDayItemDto {
  @ApiProperty({ type: String })
  date!: string;

  @ApiProperty({ type: Number })
  totalAmount!: number;
}

export class ReportingReportingOverviewResponseDto {
  @ApiProperty({ type: Number })
  totalEvents!: number;

  @ApiProperty({
    type: () => [ReportingReportingOverviewResponseDtoEventCountsByTypeItemDto],
  })
  eventCountsByType!: ReportingReportingOverviewResponseDtoEventCountsByTypeItemDto[];

  @ApiProperty({
    type: () => [ReportingReportingOverviewResponseDtoEventCountsByDayItemDto],
  })
  eventCountsByDay!: ReportingReportingOverviewResponseDtoEventCountsByDayItemDto[];

  @ApiProperty({
    type: () => ReportingReportingOverviewResponseDtoRevenueSummaryDto,
  })
  revenueSummary!: ReportingReportingOverviewResponseDtoRevenueSummaryDto;

  @ApiProperty({
    type: () => [ReportingReportingOverviewResponseDtoRevenueByDayItemDto],
  })
  revenueByDay!: ReportingReportingOverviewResponseDtoRevenueByDayItemDto[];
}

export class ReportingEventCountRowResponseDto {
  @ApiProperty({ type: String })
  date!: string;

  @ApiProperty({ type: String })
  eventType!: string;

  @ApiProperty({ type: Number })
  count!: number;
}

export class ReportingRevenueRowResponseDto {
  @ApiProperty({ type: String })
  date!: string;

  @ApiProperty({ type: Number })
  totalAmount!: number;
}

export class ReportingReportingEventsResultResponseDtoDataItemDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  eventType!: string;

  @ApiProperty({ type: String })
  entityId!: string;

  @ApiProperty({ type: Object })
  payload!: Record<string, unknown>;

  @ApiProperty({ type: String })
  occurredAt!: string;

  @ApiProperty({ type: String, nullable: true })
  correlationId!: string;

  @ApiProperty({ type: String })
  createdAt!: string;
}

export class ReportingReportingEventsResultResponseDtoMetaDto {
  @ApiProperty({ type: Number })
  total!: number;

  @ApiProperty({ type: Number })
  page!: number;

  @ApiProperty({ type: Number })
  limit!: number;

  @ApiProperty({ type: Number })
  totalPages!: number;
}

export class ReportingReportingEventsResultResponseDto {
  @ApiProperty({
    type: () => [ReportingReportingEventsResultResponseDtoDataItemDto],
  })
  data!: ReportingReportingEventsResultResponseDtoDataItemDto[];

  @ApiProperty({ type: () => ReportingReportingEventsResultResponseDtoMetaDto })
  meta!: ReportingReportingEventsResultResponseDtoMetaDto;
}
