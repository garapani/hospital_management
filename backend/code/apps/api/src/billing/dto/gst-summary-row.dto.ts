import { ApiProperty } from '@nestjs/swagger';

export class GstSummaryRowDto {
  @ApiProperty({
    type: String,
    description:
      'HSN/SAC code snapshotted on the invoice lines (trimmed); UNSPECIFIED when the line has no code.',
    example: '9993',
  })
  hsnSacCode!: string;

  @ApiProperty({
    type: Number,
    description: 'GST rate percentage snapshotted on the invoice lines (not resolved from the live catalog).',
    example: 18,
  })
  taxPercent!: number;

  @ApiProperty({
    type: Number,
    description: 'Taxable value: sum of (quantity * unitPrice rounded per line) minus line discount, from invoice-line snapshots.',
    example: 1000,
  })
  taxableAmount!: number;

  @ApiProperty({ type: Number, description: 'Sum of CGST snapshotted on the lines (intra-state supplies).', example: 90 })
  cgstAmount!: number;

  @ApiProperty({ type: Number, description: 'Sum of SGST snapshotted on the lines (intra-state supplies).', example: 90 })
  sgstAmount!: number;

  @ApiProperty({ type: Number, description: 'Sum of IGST snapshotted on the lines (inter-state supplies).', example: 0 })
  igstAmount!: number;

  @ApiProperty({
    type: Number,
    description: 'CGST + SGST + IGST for this HSN/SAC + tax-rate bucket.',
    example: 180,
  })
  totalTaxAmount!: number;

  @ApiProperty({
    type: Number,
    description:
      'Number of distinct non-cancelled invoices contributing lines to this HSN/SAC + tax-rate bucket. An invoice may span several buckets, so these counts are not additive across rows.',
    example: 2,
  })
  invoiceCount!: number;
}
