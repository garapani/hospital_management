import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  Patch,
  Post,
  Query,
  StreamableFile,
  UseGuards,
} from '@nestjs/common';
import { PermissionGuard, RequirePermission } from '@hospital/auth-guards';
import { InvoicesService } from './invoices.service.js';
import { InvoiceExportService } from './invoice-export.service.js';
import { CreateInvoiceDto } from './dto/create-invoice.dto.js';
import { RecordPaymentDto } from './dto/record-payment.dto.js';
import { CreateReturnDto } from './dto/create-return.dto.js';
import { ListInvoicesDto } from './dto/list-invoices.dto.js';
import { ReRunChargeCaptureDto } from './dto/re-run-charge-capture.dto.js';
import { ApiCreatedResponse, ApiOkResponse } from '@nestjs/swagger';
import {
  InvoicesInvoiceWithReturnsResponseDto,
  InvoicesChargeCaptureResultResponseDto,
  InvoicesInvoiceListResultResponseDto,
  InvoicesPaymentResponseDto,
  InvoicesInvoiceResponseDto,
  InvoicesInvoiceReturnResponseDto,
} from './dto/invoices-response.dto.js';

@Controller('billing/invoices')
@UseGuards(PermissionGuard)
export class InvoicesController {
  constructor(
    private readonly invoicesService: InvoicesService,
    private readonly invoiceExportService: InvoiceExportService,
  ) {}

  @Post()
  @RequirePermission('billing.manage')
  @ApiCreatedResponse({ type: InvoicesInvoiceWithReturnsResponseDto })
  async create(@Body() dto: CreateInvoiceDto) {
    return this.invoicesService.create(dto);
  }

  /** Recovery path: re-attempt charge capture for a completed order item whose automatic
   *  capture was skipped (e.g. it was unpriced at completion time) or failed. */
  @Post('charge-capture')
  @RequirePermission('billing.manage')
  @ApiCreatedResponse({ type: InvoicesChargeCaptureResultResponseDto })
  async reRunChargeCapture(@Body() dto: ReRunChargeCaptureDto) {
    return this.invoicesService.reRunChargeCapture(dto.orderItemId);
  }

  @Get()
  @RequirePermission('billing.read')
  @ApiOkResponse({ type: InvoicesInvoiceListResultResponseDto })
  async list(@Query() query: ListInvoicesDto) {
    return this.invoicesService.list(query);
  }

  /** Printable invoice/receipt PDF. Must precede `@Get(':id')` so the literal `invoice.pdf`
   *  segment isn't captured as an id. */
  @Get(':id/invoice.pdf')
  @RequirePermission('billing.read')
  @Header('Content-Type', 'application/pdf')
  @Header('Content-Disposition', 'inline; filename="invoice.pdf"')
  async invoicePdf(@Param('id') id: string): Promise<StreamableFile> {
    const buffer = await this.invoiceExportService.renderInvoicePdf(id);
    return new StreamableFile(buffer);
  }

  @Get(':id')
  @RequirePermission('billing.read')
  @ApiOkResponse({ type: InvoicesInvoiceWithReturnsResponseDto })
  async findOne(@Param('id') id: string) {
    return this.invoicesService.findOne(id);
  }

  @Patch(':id/cancel')
  @RequirePermission('billing.manage')
  @ApiOkResponse({ type: InvoicesInvoiceResponseDto })
  async cancel(@Param('id') id: string) {
    return this.invoicesService.cancel(id);
  }

  @Post(':id/payments')
  @RequirePermission('billing.manage')
  @ApiCreatedResponse({ type: InvoicesPaymentResponseDto })
  async recordPayment(@Param('id') id: string, @Body() dto: RecordPaymentDto) {
    return this.invoicesService.recordPayment(id, dto);
  }

  @Post(':id/returns')
  @RequirePermission('billing.manage')
  @ApiCreatedResponse({ type: InvoicesInvoiceReturnResponseDto })
  async createReturn(@Param('id') id: string, @Body() dto: CreateReturnDto) {
    return this.invoicesService.createReturn(id, dto);
  }
}
