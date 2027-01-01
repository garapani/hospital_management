import { ApiProperty } from '@nestjs/swagger';

export class InvoicesInvoiceWithReturnsResponseDtoReturnsItemDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  invoiceId!: string;

  @ApiProperty({ type: Number })
  amount!: number;

  @ApiProperty({ type: String })
  reason!: string;

  @ApiProperty({ type: String })
  returnedBy!: string;

  @ApiProperty({ type: String })
  createdAt!: string;
}

export class InvoicesInvoiceWithReturnsResponseDtoPaymentsItemDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  invoiceId!: string;

  @ApiProperty({ type: Number })
  amount!: number;

  @ApiProperty({ type: String })
  paymentMode!: string;

  @ApiProperty({ type: String, nullable: true })
  sourceDepositId!: string;

  @ApiProperty({ type: String, nullable: true })
  transactionReference!: string;

  @ApiProperty({ type: String, nullable: true })
  bankName!: string;

  @ApiProperty({ type: String })
  receivedBy!: string;

  @ApiProperty({ type: String })
  receivedAt!: string;

  @ApiProperty({ type: String })
  createdAt!: string;
}

export class InvoicesInvoiceWithReturnsResponseDto {
  @ApiProperty({
    type: () => [InvoicesInvoiceWithReturnsResponseDtoReturnsItemDto],
  })
  returns!: InvoicesInvoiceWithReturnsResponseDtoReturnsItemDto[];

  @ApiProperty({
    type: () => [InvoicesInvoiceWithReturnsResponseDtoPaymentsItemDto],
  })
  payments!: InvoicesInvoiceWithReturnsResponseDtoPaymentsItemDto[];

  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  patientId!: string;

  @ApiProperty({ type: Number })
  invoiceNumber!: number;

  @ApiProperty({ type: String })
  financialYear!: string;

  @ApiProperty({ type: Number })
  subtotal!: number;

  @ApiProperty({ type: Number })
  discountAmount!: number;

  @ApiProperty({ type: Number })
  taxableAmount!: number;

  @ApiProperty({ type: Number })
  taxAmount!: number;

  @ApiProperty({ type: Number })
  totalAmount!: number;

  @ApiProperty({ type: Number })
  paidAmount!: number;

  @ApiProperty({ enum: ['Unpaid', 'PartiallyPaid', 'Paid', 'Cancelled'] })
  status!: 'Unpaid' | 'PartiallyPaid' | 'Paid' | 'Cancelled';

  @ApiProperty({ type: String, nullable: true })
  notes!: string;

  @ApiProperty({ type: String })
  createdBy!: string;

  @ApiProperty({ type: String })
  createdAt!: string;

  @ApiProperty({ type: String })
  updatedAt!: string;
}

export class InvoicesChargeCaptureResultResponseDto {
  @ApiProperty({ type: Boolean })
  captured!: boolean;

  @ApiProperty({ type: String, required: false })
  reason?: string;
}

export class InvoicesInvoiceListResultResponseDtoDataItemDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  patientId!: string;

  @ApiProperty({ type: Number })
  invoiceNumber!: number;

  @ApiProperty({ type: String })
  financialYear!: string;

  @ApiProperty({ type: Number })
  subtotal!: number;

  @ApiProperty({ type: Number })
  discountAmount!: number;

  @ApiProperty({ type: Number })
  taxableAmount!: number;

  @ApiProperty({ type: Number })
  taxAmount!: number;

  @ApiProperty({ type: Number })
  totalAmount!: number;

  @ApiProperty({ type: Number })
  paidAmount!: number;

  @ApiProperty({ enum: ['Unpaid', 'PartiallyPaid', 'Paid', 'Cancelled'] })
  status!: 'Unpaid' | 'PartiallyPaid' | 'Paid' | 'Cancelled';

  @ApiProperty({ type: String, nullable: true })
  notes!: string;

  @ApiProperty({ type: String })
  createdBy!: string;

  @ApiProperty({ type: String })
  createdAt!: string;

  @ApiProperty({ type: String })
  updatedAt!: string;
}

export class InvoicesInvoiceListResultResponseDtoMetaDto {
  @ApiProperty({ type: Number })
  total!: number;

  @ApiProperty({ type: Number })
  page!: number;

  @ApiProperty({ type: Number })
  limit!: number;

  @ApiProperty({ type: Number })
  totalPages!: number;
}

export class InvoicesInvoiceListResultResponseDto {
  @ApiProperty({
    type: () => [InvoicesInvoiceListResultResponseDtoDataItemDto],
  })
  data!: InvoicesInvoiceListResultResponseDtoDataItemDto[];

  @ApiProperty({ type: () => InvoicesInvoiceListResultResponseDtoMetaDto })
  meta!: InvoicesInvoiceListResultResponseDtoMetaDto;
}

export class InvoicesPaymentResponseDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  invoiceId!: string;

  @ApiProperty({ type: Number })
  amount!: number;

  @ApiProperty({ type: String })
  paymentMode!: string;

  @ApiProperty({ type: String, nullable: true })
  sourceDepositId!: string;

  @ApiProperty({ type: String, nullable: true })
  transactionReference!: string;

  @ApiProperty({ type: String, nullable: true })
  bankName!: string;

  @ApiProperty({ type: String })
  receivedBy!: string;

  @ApiProperty({ type: String })
  receivedAt!: string;

  @ApiProperty({ type: String })
  createdAt!: string;
}

export class InvoicesInvoiceResponseDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  patientId!: string;

  @ApiProperty({ type: Number })
  invoiceNumber!: number;

  @ApiProperty({ type: String })
  financialYear!: string;

  @ApiProperty({ type: Number })
  subtotal!: number;

  @ApiProperty({ type: Number })
  discountAmount!: number;

  @ApiProperty({ type: Number })
  taxableAmount!: number;

  @ApiProperty({ type: Number })
  taxAmount!: number;

  @ApiProperty({ type: Number })
  totalAmount!: number;

  @ApiProperty({ type: Number })
  paidAmount!: number;

  @ApiProperty({ enum: ['Unpaid', 'PartiallyPaid', 'Paid', 'Cancelled'] })
  status!: 'Unpaid' | 'PartiallyPaid' | 'Paid' | 'Cancelled';

  @ApiProperty({ type: String, nullable: true })
  notes!: string;

  @ApiProperty({ type: String })
  createdBy!: string;

  @ApiProperty({ type: String })
  createdAt!: string;

  @ApiProperty({ type: String })
  updatedAt!: string;
}

export class InvoicesInvoiceReturnResponseDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  invoiceId!: string;

  @ApiProperty({ type: Number })
  amount!: number;

  @ApiProperty({ type: String })
  reason!: string;

  @ApiProperty({ type: String })
  returnedBy!: string;

  @ApiProperty({ type: String })
  createdAt!: string;
}
