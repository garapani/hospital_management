import { ApiProperty } from '@nestjs/swagger';

export class PayrollRunMonthlyPayrollResponseDto {
  @ApiProperty({ type: Number })
  count!: number;
}

export class PayrollPayslipListResponseDtoDataItemDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  employeeId!: string;

  @ApiProperty({ type: Number })
  periodMonth!: number;

  @ApiProperty({ type: Number })
  periodYear!: number;

  @ApiProperty({ type: Number })
  basicAmount!: number;

  @ApiProperty({ type: Number })
  allowanceAmount!: number;

  @ApiProperty({ type: Number })
  grossAmount!: number;

  @ApiProperty({ type: Number })
  deductionAmount!: number;

  @ApiProperty({ type: Number })
  netAmount!: number;

  @ApiProperty({ enum: ['Draft', 'Paid'] })
  status!: 'Draft' | 'Paid';

  @ApiProperty({ type: String, nullable: true })
  paidAt!: string;

  @ApiProperty({ type: String })
  createdAt!: string;
}

export class PayrollPayslipListResponseDtoMetaDto {
  @ApiProperty({ type: Number })
  total!: number;

  @ApiProperty({ type: Number })
  page!: number;

  @ApiProperty({ type: Number })
  limit!: number;

  @ApiProperty({ type: Number })
  totalPages!: number;
}

export class PayrollPayslipListResponseDto {
  @ApiProperty({ type: () => [PayrollPayslipListResponseDtoDataItemDto] })
  data!: PayrollPayslipListResponseDtoDataItemDto[];

  @ApiProperty({ type: () => PayrollPayslipListResponseDtoMetaDto })
  meta!: PayrollPayslipListResponseDtoMetaDto;
}

export class PayrollPayslipResponseDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  employeeId!: string;

  @ApiProperty({ type: Number })
  periodMonth!: number;

  @ApiProperty({ type: Number })
  periodYear!: number;

  @ApiProperty({ type: Number })
  basicAmount!: number;

  @ApiProperty({ type: Number })
  allowanceAmount!: number;

  @ApiProperty({ type: Number })
  grossAmount!: number;

  @ApiProperty({ type: Number })
  deductionAmount!: number;

  @ApiProperty({ type: Number })
  netAmount!: number;

  @ApiProperty({ enum: ['Draft', 'Paid'] })
  status!: 'Draft' | 'Paid';

  @ApiProperty({ type: String, nullable: true })
  paidAt!: string;

  @ApiProperty({ type: String })
  createdAt!: string;
}
