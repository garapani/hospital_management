import { Module } from '@nestjs/common';
import { PdfModule } from '@hospital/pdf';
import { AccountingModule } from '../accounting/accounting.module.js';
import { BillingSettingsService } from './billing-settings.service.js';
import { BillingSettingsController } from './billing-settings.controller.js';
import { InvoicesService } from './invoices.service.js';
import { InvoicesController } from './invoices.controller.js';
import { DepositsService } from './deposits.service.js';
import { DepositsController } from './deposits.controller.js';
import { ChargeCaptureSubscriber } from './charge-capture.subscriber.js';
import { InvoiceExportService } from './invoice-export.service.js';
import { CashierShiftService } from './cashier-shift.service.js';
import { CashierShiftController } from './cashier-shift.controller.js';
import { PaymentShiftTagSubscriber } from './payment-shift-tag.subscriber.js';
import { HsnSacTaxRatesController } from './hsn-sac-tax-rates.controller.js';
import { HsnSacTaxRatesService } from './hsn-sac-tax-rates.service.js';
import { HsnSacCatalogController } from './hsn-sac-catalog.controller.js';
import { HsnSacCatalogService } from './hsn-sac-catalog.service.js';
import { GstRateResolverService } from './gst-rate-resolver.service.js';

@Module({
  imports: [AccountingModule, PdfModule],
  controllers: [
    BillingSettingsController,
    InvoicesController,
    DepositsController,
    CashierShiftController,
    HsnSacTaxRatesController,
    HsnSacCatalogController,
  ],
  providers: [
    BillingSettingsService,
    InvoicesService,
    DepositsService,
    ChargeCaptureSubscriber,
    InvoiceExportService,
    CashierShiftService,
    PaymentShiftTagSubscriber,
    HsnSacTaxRatesService,
    HsnSacCatalogService,
    GstRateResolverService,
  ],
  exports: [
    BillingSettingsService,
    InvoicesService,
    DepositsService,
    CashierShiftService,
    HsnSacTaxRatesService,
    HsnSacCatalogService,
    GstRateResolverService,
  ],
})
export class BillingModule {}
