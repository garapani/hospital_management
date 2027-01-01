import { ApiProperty } from '@nestjs/swagger';
import { GstInvoiceTotalsDto } from './gst-invoice-totals-response.dto.js';
import { GstSummaryRowDto } from './gst-summary-row-response.dto.js';
import { GstSummaryTotalsDto } from './gst-summary-totals-response.dto.js';

export class GstSummaryReportDto {
  @ApiProperty({
    type: String,
    nullable: true,
    description: 'Inclusive lower bound of the invoice creation date range (YYYY-MM-DD or ISO instant), or null when unbounded.',
    example: '2026-04-01',
  })
  from!: string | null;

  @ApiProperty({
    type: String,
    nullable: true,
    description: 'Inclusive upper bound of the invoice creation date range (YYYY-MM-DD or ISO instant), or null when unbounded.',
    example: '2026-06-30',
  })
  to!: string | null;

  @ApiProperty({
    type: () => [GstSummaryRowDto],
    description:
      'Internal HSN/SAC-wise outward-supply summary by snapshotted tax rate (not an official GSTR-1/3B filing format).',
  })
  rows!: GstSummaryRowDto[];

  @ApiProperty({ type: GstSummaryTotalsDto, description: 'Totals across the summary rows.' })
  totals!: GstSummaryTotalsDto;

  @ApiProperty({
    type: GstInvoiceTotalsDto,
    description: 'Invoice-header totals for the same date range, for reconciliation against the line-based summary.',
  })
  invoiceTotals!: GstInvoiceTotalsDto;
}
