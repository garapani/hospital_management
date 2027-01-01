import { ApiProperty } from '@nestjs/swagger';

export class GstInvoiceTotalsDto {
  @ApiProperty({
    type: Number,
    description:
      'Number of non-cancelled, non-deleted invoices created in the date range (India business date). Includes invoices with no lines.',
    example: 2,
  })
  invoiceCount!: number;

  @ApiProperty({
    type: Number,
    description: 'Sum of invoice headers taxableAmount for the date range, for reconciliation against the line-based rows.',
    example: 1500,
  })
  taxableAmount!: number;

  @ApiProperty({
    type: Number,
    description: 'Sum of invoice headers taxAmount for the date range, for reconciliation against rows/totals totalTaxAmount.',
    example: 240,
  })
  taxAmount!: number;

  @ApiProperty({
    type: Number,
    description: 'Sum of invoice headers totalAmount for the date range (taxable value + tax).',
    example: 1740,
  })
  totalAmount!: number;
}
