import { Injectable } from '@nestjs/common';
import { ExcelService } from '@hospital/excel';
import { HsnSacTaxRatesService } from './hsn-sac-tax-rates.service.js';
import { toCsv } from './gst-summary-csv.util.js';
import { roundMoney } from './money.util.js';
import type { GstSummaryReportDto } from './dto/gst-summary-report-response.dto.js';

type GstSummaryExportRow = Record<string, string | number | null>;

const EXPORT_COLUMNS = [
  'recordType',
  'hsnSacCode',
  'taxPercent',
  'taxableAmount',
  'cgstAmount',
  'sgstAmount',
  'igstAmount',
  'totalTaxAmount',
  'invoiceCount',
  'invoiceTotalAmount',
];

/**
 * CSV/XLSX export for the internal GST outward-supply summary (Phase 8.3).
 *
 * Kept separate from `HsnSacTaxRatesService` so that service's constructor stays free of
 * `ExcelService` — other specs construct `new HsnSacTaxRatesService(...)` directly (the same
 * service-boundary pattern as `AccountingExportService`, Development-Standards.md §131).
 *
 * Both formats flatten the same report into one table: one `HSN_SAC` row per HSN/SAC + tax-rate
 * bucket, a `TOTAL` row (rows summed, invoice-header count/total for the range), and an
 * `INVOICE_TOTALS` row (invoice-header totals for reconciliation). `invoiceTotalAmount` on an
 * HSN_SAC/TOTAL row is that row's taxable value + total tax.
 */
@Injectable()
export class GstSummaryExportService {
  constructor(
    private readonly hsnSacTaxRatesService: HsnSacTaxRatesService,
    private readonly excelService: ExcelService,
  ) {}

  private buildExportRows(report: GstSummaryReportDto): GstSummaryExportRow[] {
    const rows: GstSummaryExportRow[] = report.rows.map((row) => ({
      recordType: 'HSN_SAC',
      hsnSacCode: row.hsnSacCode,
      taxPercent: row.taxPercent,
      taxableAmount: row.taxableAmount,
      cgstAmount: row.cgstAmount,
      sgstAmount: row.sgstAmount,
      igstAmount: row.igstAmount,
      totalTaxAmount: row.totalTaxAmount,
      invoiceCount: row.invoiceCount,
      invoiceTotalAmount: roundMoney(row.taxableAmount + row.totalTaxAmount),
    }));
    rows.push({
      recordType: 'TOTAL',
      hsnSacCode: 'TOTAL',
      taxPercent: null,
      taxableAmount: report.totals.taxableAmount,
      cgstAmount: report.totals.cgstAmount,
      sgstAmount: report.totals.sgstAmount,
      igstAmount: report.totals.igstAmount,
      totalTaxAmount: report.totals.totalTaxAmount,
      invoiceCount: report.invoiceTotals.invoiceCount,
      invoiceTotalAmount: roundMoney(report.totals.taxableAmount + report.totals.totalTaxAmount),
    });
    rows.push({
      recordType: 'INVOICE_TOTALS',
      hsnSacCode: '',
      taxPercent: null,
      taxableAmount: report.invoiceTotals.taxableAmount,
      cgstAmount: null,
      sgstAmount: null,
      igstAmount: null,
      totalTaxAmount: report.invoiceTotals.taxAmount,
      invoiceCount: report.invoiceTotals.invoiceCount,
      invoiceTotalAmount: report.invoiceTotals.totalAmount,
    });
    return rows;
  }

  async exportCsv(from?: string, to?: string): Promise<string> {
    const report = await this.hsnSacTaxRatesService.getGstSummary(from, to);
    return toCsv(this.buildExportRows(report), EXPORT_COLUMNS);
  }

  async exportXlsx(from?: string, to?: string): Promise<Buffer> {
    const report = await this.hsnSacTaxRatesService.getGstSummary(from, to);
    return this.excelService.renderWorkbook([
      {
        name: 'GST Summary',
        columns: [
          { header: 'Record Type', key: 'recordType', width: 16 },
          { header: 'HSN/SAC Code', key: 'hsnSacCode', width: 18 },
          { header: 'Tax Rate (%)', key: 'taxPercent', width: 12 },
          { header: 'Taxable Value', key: 'taxableAmount', width: 16 },
          { header: 'CGST', key: 'cgstAmount', width: 14 },
          { header: 'SGST', key: 'sgstAmount', width: 14 },
          { header: 'IGST', key: 'igstAmount', width: 14 },
          { header: 'Total Tax', key: 'totalTaxAmount', width: 14 },
          { header: 'Invoice Count', key: 'invoiceCount', width: 13 },
          { header: 'Invoice Total', key: 'invoiceTotalAmount', width: 16 },
        ],
        rows: this.buildExportRows(report),
      },
    ]);
  }
}
