import { ApiProperty } from '@nestjs/swagger';

export class GstSummaryTotalsDto {
  @ApiProperty({ type: Number, description: 'Sum of taxable value across all HSN/SAC + tax-rate rows.', example: 1500 })
  taxableAmount!: number;

  @ApiProperty({ type: Number, description: 'Sum of CGST across all HSN/SAC + tax-rate rows.', example: 90 })
  cgstAmount!: number;

  @ApiProperty({ type: Number, description: 'Sum of SGST across all HSN/SAC + tax-rate rows.', example: 90 })
  sgstAmount!: number;

  @ApiProperty({ type: Number, description: 'Sum of IGST across all HSN/SAC + tax-rate rows.', example: 60 })
  igstAmount!: number;

  @ApiProperty({ type: Number, description: 'Sum of total tax (CGST + SGST + IGST) across all rows.', example: 240 })
  totalTaxAmount!: number;
}
