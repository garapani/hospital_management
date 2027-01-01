import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { JwtService } from '@nestjs/jwt';
import { DataSource } from 'typeorm';
import ExcelJS from 'exceljs';
import { AuthContextMiddleware } from '@hospital/auth-guards';
import { TenantContextMiddleware, TenantContextService } from '@hospital/tenant-context';
import { ExcelService } from '@hospital/excel';
import { createApiValidationPipe } from '../app/api-validation-pipe.js';
import { TenantConnectionService } from '../database/tenant-connection.service.js';
import { signTestToken } from '../testing/test-jwt.js';
import { resolveJwtSecret } from '../auth/jwt-secret.js';
import {
  setupTenantTestContext,
  teardownTenantTestContext,
  TenantTestContext,
} from '../testing/tenant-test-context.js';
import { HsnSacTaxRatesController } from './hsn-sac-tax-rates.controller.js';
import { HsnSacTaxRatesService } from './hsn-sac-tax-rates.service.js';
import { GstRateResolverService } from './gst-rate-resolver.service.js';
import { GstSummaryExportService } from './gst-summary-export.service.js';

const INVOICE_A1 = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1';
const INVOICE_A2 = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2';
const INVOICE_A3 = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3';
const INVOICE_A4_CANCELLED = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa4';
const INVOICE_A5_DELETED = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa5';
const INVOICE_A6_IST_BOUNDARY = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa6';
const INVOICE_B1 = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1';

interface LineInput {
  hsnSacCode: string | null;
  unitPrice: number;
  discountAmount?: number;
  taxPercent: number;
  cgstAmount?: number;
  sgstAmount?: number;
  igstAmount?: number;
  totalAmount: number;
}

interface InvoiceInput {
  id: string;
  invoiceNumber: number;
  createdAt: string;
  status?: string;
  deletedAt?: string | null;
  lines: LineInput[];
}

async function loadWorkbook(buffer: Buffer): Promise<ExcelJS.Workbook> {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer as unknown as Parameters<typeof workbook.xlsx.load>[0]);
  return workbook;
}

describe('GST outward-supply summary report and exports (integration)', () => {
  let app: INestApplication;
  let ctx: TenantTestContext;
  let tenantB: TenantTestContext;
  let hsnSacTaxRatesService: HsnSacTaxRatesService;
  let overrideId: string;
  let noPermissionToken: string;
  let manageOnlyToken: string;
  let readToken: string;
  let tenantBReadToken: string;

  async function insertInvoice(tenantCtx: TenantTestContext, input: InvoiceInput): Promise<void> {
    const subtotal = input.lines.reduce((sum, line) => sum + line.unitPrice, 0);
    const discountAmount = input.lines.reduce((sum, line) => sum + (line.discountAmount ?? 0), 0);
    const taxableAmount = input.lines.reduce(
      (sum, line) => sum + line.unitPrice - (line.discountAmount ?? 0),
      0,
    );
    const taxAmount = input.lines.reduce(
      (sum, line) => sum + (line.cgstAmount ?? 0) + (line.sgstAmount ?? 0) + (line.igstAmount ?? 0),
      0,
    );
    const totalAmount = input.lines.reduce((sum, line) => sum + line.totalAmount, 0);

    await tenantCtx.inTenant(() =>
      tenantCtx.tenantConnection.runInTenantSchema(async (manager) => {
        await manager.query(
          `INSERT INTO invoices
             (id, "patientId", "invoiceNumber", "financialYear", subtotal, "discountAmount",
              "taxableAmount", "taxAmount", "totalAmount", "paidAmount", status, "createdBy",
              "createdAt", "deletedAt")
           VALUES ($1, $2, $3, '2026-27', $4, $5, $6, $7, $8, 0, $9, 'report-test', $10, $11)`,
          [
            input.id,
            randomUUID(),
            input.invoiceNumber,
            subtotal,
            discountAmount,
            taxableAmount,
            taxAmount,
            totalAmount,
            input.status ?? 'Unpaid',
            input.createdAt,
            input.deletedAt ?? null,
          ],
        );
        for (const line of input.lines) {
          await manager.query(
            `INSERT INTO invoice_items
               (id, "invoiceId", description, "hsnSacCode", quantity, "unitPrice", "discountAmount",
                "taxPercent", "cgstAmount", "sgstAmount", "igstAmount", "totalAmount", "createdAt")
             VALUES ($1, $2, 'Test line', $3, 1, $4, $5, $6, $7, $8, $9, $10, $11)`,
            [
              randomUUID(),
              input.id,
              line.hsnSacCode,
              line.unitPrice,
              line.discountAmount ?? 0,
              line.taxPercent,
              line.cgstAmount ?? 0,
              line.sgstAmount ?? 0,
              line.igstAmount ?? 0,
              line.totalAmount,
              input.createdAt,
            ],
          );
        }
      }),
    );
  }

  async function seedInvoices(): Promise<void> {
    // April invoice with intra-state (CGST+SGST) and inter-state (IGST) lines, using invoice-line
    // snapshots: HSN 3004 at 12%, HSN 9993 at 18% with a line discount.
    await insertInvoice(ctx, {
      id: INVOICE_A1,
      invoiceNumber: 101,
      createdAt: '2026-04-10T05:00:00Z',
      lines: [
        {
          hsnSacCode: '3004',
          unitPrice: 500,
          taxPercent: 12,
          igstAmount: 60,
          totalAmount: 560,
        },
        {
          hsnSacCode: '9993',
          unitPrice: 1000,
          discountAmount: 100,
          taxPercent: 18,
          cgstAmount: 81,
          sgstAmount: 81,
          totalAmount: 1062,
        },
      ],
    });
    // April invoice with a second 3004 line and an uncoded (whitespace) zero-rated line.
    await insertInvoice(ctx, {
      id: INVOICE_A2,
      invoiceNumber: 102,
      createdAt: '2026-04-20T05:00:00Z',
      lines: [
        {
          hsnSacCode: '3004',
          unitPrice: 1000,
          taxPercent: 12,
          cgstAmount: 60,
          sgstAmount: 60,
          totalAmount: 1120,
        },
        {
          hsnSacCode: '  ',
          unitPrice: 200,
          taxPercent: 0,
          totalAmount: 200,
        },
      ],
    });
    // May invoice — excluded from April, included in May and unbounded ranges.
    await insertInvoice(ctx, {
      id: INVOICE_A3,
      invoiceNumber: 103,
      createdAt: '2026-05-05T05:00:00Z',
      lines: [
        {
          hsnSacCode: '9993',
          unitPrice: 500,
          taxPercent: 18,
          cgstAmount: 45,
          sgstAmount: 45,
          totalAmount: 590,
        },
      ],
    });
    // Cancelled and soft-deleted invoices must never contribute.
    await insertInvoice(ctx, {
      id: INVOICE_A4_CANCELLED,
      invoiceNumber: 104,
      createdAt: '2026-04-15T05:00:00Z',
      status: 'Cancelled',
      lines: [
        {
          hsnSacCode: '9993',
          unitPrice: 300,
          taxPercent: 18,
          cgstAmount: 27,
          sgstAmount: 27,
          totalAmount: 354,
        },
      ],
    });
    await insertInvoice(ctx, {
      id: INVOICE_A5_DELETED,
      invoiceNumber: 105,
      createdAt: '2026-04-16T05:00:00Z',
      deletedAt: '2026-04-17T05:00:00Z',
      lines: [
        {
          hsnSacCode: '3004',
          unitPrice: 200,
          taxPercent: 12,
          cgstAmount: 12,
          sgstAmount: 12,
          totalAmount: 224,
        },
      ],
    });
    // 2026-04-30T20:00Z is 2026-05-01 01:30 in India (Asia/Kolkata), so this belongs to May.
    await insertInvoice(ctx, {
      id: INVOICE_A6_IST_BOUNDARY,
      invoiceNumber: 106,
      createdAt: '2026-04-30T20:00:00Z',
      lines: [
        {
          hsnSacCode: '9999',
          unitPrice: 400,
          taxPercent: 5,
          cgstAmount: 10,
          sgstAmount: 10,
          totalAmount: 420,
        },
      ],
    });
    // Another tenant's invoice must never leak into tenant A's report.
    await insertInvoice(tenantB, {
      id: INVOICE_B1,
      invoiceNumber: 201,
      createdAt: '2026-04-12T05:00:00Z',
      lines: [
        {
          hsnSacCode: '7777',
          unitPrice: 1000,
          taxPercent: 28,
          cgstAmount: 140,
          sgstAmount: 140,
          totalAmount: 1280,
        },
      ],
    });
  }

  beforeAll(async () => {
    ctx = await setupTenantTestContext({ namePrefix: 'gst_summary', seedRbac: true });
    tenantB = await ctx.createTenant();
    await seedInvoices();

    noPermissionToken = await signTestToken({ sub: 'gst-summary-no-perm', hospitalId: ctx.tenantId });
    manageOnlyToken = await signTestToken({
      sub: 'gst-summary-manage-only',
      hospitalId: ctx.tenantId,
      permissions: ['billing.manage'],
    });
    readToken = await signTestToken({
      sub: 'gst-summary-read',
      hospitalId: ctx.tenantId,
      permissions: ['billing.read'],
    });
    tenantBReadToken = await signTestToken({
      sub: 'gst-summary-tenant-b',
      hospitalId: tenantB.tenantId,
      permissions: ['billing.read'],
    });

    const moduleRef = await Test.createTestingModule({
      controllers: [HsnSacTaxRatesController],
      providers: [
        HsnSacTaxRatesService,
        GstRateResolverService,
        GstSummaryExportService,
        ExcelService,
        { provide: TenantConnectionService, useValue: ctx.tenantConnection },
        { provide: TenantContextService, useValue: ctx.tenantContext },
        { provide: DataSource, useValue: ctx.dataSource },
      ],
    }).compile();

    hsnSacTaxRatesService = moduleRef.get(HsnSacTaxRatesService);
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(createApiValidationPipe());
    const jwtService = new JwtService({ secret: resolveJwtSecret() });
    const authContextMiddleware = new AuthContextMiddleware(jwtService);
    app.use(authContextMiddleware.use.bind(authContextMiddleware));
    const tenantContextMiddleware = new TenantContextMiddleware(moduleRef.get(TenantContextService));
    app.use(tenantContextMiddleware.use.bind(tenantContextMiddleware));
    await app.init();

    // Live catalog says 18% for HSN 3004 from 2020-01-01, while the invoice lines snapshot 12%.
    // Every report assertion below therefore also proves the report reads snapshots, not the
    // current catalog resolution.
    const created = await ctx.inTenant(() =>
      hsnSacTaxRatesService.create({
        code: '3004',
        description: 'Live override that must not rewrite invoice snapshots',
        ratePercent: 18,
        category: 'HSN',
        effectiveFrom: '2020-01-01',
      }),
    );
    overrideId = created.id;
  });

  afterAll(async () => {
    await teardownTenantTestContext(ctx);
    await app.close();
  });

  it('returns HSN/SAC-wise totals by tax rate from invoice-line snapshots and reconciles to invoice totals', async () => {
    const res = await request(app.getHttpServer())
      .get('/billing/reports/gst-summary')
      .set('Authorization', `Bearer ${readToken}`)
      .query({ from: '2026-04-01', to: '2026-04-30' });

    expect(res.status).toBe(200);
    expect(res.body.from).toBe('2026-04-01');
    expect(res.body.to).toBe('2026-04-30');
    expect(res.body.rows).toEqual([
      {
        hsnSacCode: '3004',
        taxPercent: 12,
        taxableAmount: 1500,
        cgstAmount: 60,
        sgstAmount: 60,
        igstAmount: 60,
        totalTaxAmount: 180,
        invoiceCount: 2,
      },
      {
        hsnSacCode: '9993',
        taxPercent: 18,
        taxableAmount: 900,
        cgstAmount: 81,
        sgstAmount: 81,
        igstAmount: 0,
        totalTaxAmount: 162,
        invoiceCount: 1,
      },
      {
        hsnSacCode: 'UNSPECIFIED',
        taxPercent: 0,
        taxableAmount: 200,
        cgstAmount: 0,
        sgstAmount: 0,
        igstAmount: 0,
        totalTaxAmount: 0,
        invoiceCount: 1,
      },
    ]);
    expect(res.body.totals).toEqual({
      taxableAmount: 2600,
      cgstAmount: 141,
      sgstAmount: 141,
      igstAmount: 60,
      totalTaxAmount: 342,
    });
    expect(res.body.invoiceTotals).toEqual({
      invoiceCount: 2,
      taxableAmount: 2600,
      taxAmount: 342,
      totalAmount: 2942,
    });

    // Line-based buckets sum to the report totals; report totals reconcile to invoice headers.
    const sum = (key: string) =>
      res.body.rows.reduce((total: number, row: Record<string, number>) => total + row[key], 0);
    expect(sum('taxableAmount')).toBe(res.body.totals.taxableAmount);
    expect(sum('cgstAmount')).toBe(res.body.totals.cgstAmount);
    expect(sum('sgstAmount')).toBe(res.body.totals.sgstAmount);
    expect(sum('igstAmount')).toBe(res.body.totals.igstAmount);
    expect(sum('totalTaxAmount')).toBe(res.body.totals.totalTaxAmount);
    expect(res.body.totals.taxableAmount).toBe(res.body.invoiceTotals.taxableAmount);
    expect(res.body.totals.totalTaxAmount).toBe(res.body.invoiceTotals.taxAmount);
    expect(res.body.invoiceTotals.totalAmount).toBe(2942);
    expect(res.body.invoiceTotals.taxableAmount + res.body.invoiceTotals.taxAmount).toBe(
      res.body.invoiceTotals.totalAmount,
    );
  });

  it('applies inclusive date bounds in India business days and excludes cancelled, deleted and other-tenant invoices', async () => {
    const may = await request(app.getHttpServer())
      .get('/billing/reports/gst-summary')
      .set('Authorization', `Bearer ${readToken}`)
      .query({ from: '2026-05-01', to: '2026-05-31' });
    expect(may.status).toBe(200);
    expect(may.body.rows).toEqual([
      {
        hsnSacCode: '9993',
        taxPercent: 18,
        taxableAmount: 500,
        cgstAmount: 45,
        sgstAmount: 45,
        igstAmount: 0,
        totalTaxAmount: 90,
        invoiceCount: 1,
      },
      {
        hsnSacCode: '9999',
        taxPercent: 5,
        taxableAmount: 400,
        cgstAmount: 10,
        sgstAmount: 10,
        igstAmount: 0,
        totalTaxAmount: 20,
        invoiceCount: 1,
      },
    ]);
    expect(may.body.totals).toEqual({
      taxableAmount: 900,
      cgstAmount: 55,
      sgstAmount: 55,
      igstAmount: 0,
      totalTaxAmount: 110,
    });
    expect(may.body.invoiceTotals).toEqual({
      invoiceCount: 2,
      taxableAmount: 900,
      taxAmount: 110,
      totalAmount: 1010,
    });

    // Unbounded report includes both months, still excluding cancelled/deleted/tenant-B invoices,
    // and reconciles to the four eligible invoice headers.
    const all = await request(app.getHttpServer())
      .get('/billing/reports/gst-summary')
      .set('Authorization', `Bearer ${readToken}`);
    expect(all.status).toBe(200);
    expect(all.body.from).toBeNull();
    expect(all.body.to).toBeNull();
    expect(all.body.rows.map((row: { hsnSacCode: string; taxPercent: number }) => [row.hsnSacCode, row.taxPercent])).toEqual([
      ['3004', 12],
      ['9993', 18],
      ['9999', 5],
      ['UNSPECIFIED', 0],
    ]);
    expect(all.body.totals).toEqual({
      taxableAmount: 3500,
      cgstAmount: 196,
      sgstAmount: 196,
      igstAmount: 60,
      totalTaxAmount: 452,
    });
    expect(all.body.invoiceTotals).toEqual({
      invoiceCount: 4,
      taxableAmount: 3500,
      taxAmount: 452,
      totalAmount: 3952,
    });

    // A cancelled invoice in the range never appears even when filtering to its creation date.
    const cancelledOnly = await request(app.getHttpServer())
      .get('/billing/reports/gst-summary')
      .set('Authorization', `Bearer ${readToken}`)
      .query({ from: '2026-04-15', to: '2026-04-15' });
    expect(cancelledOnly.status).toBe(200);
    expect(cancelledOnly.body.rows).toEqual([]);
    expect(cancelledOnly.body.totals).toEqual({
      taxableAmount: 0,
      cgstAmount: 0,
      sgstAmount: 0,
      igstAmount: 0,
      totalTaxAmount: 0,
    });
    expect(cancelledOnly.body.invoiceTotals).toEqual({
      invoiceCount: 0,
      taxableAmount: 0,
      taxAmount: 0,
      totalAmount: 0,
    });
  });

  it('keeps report figures on invoice-line snapshots after the live catalog rate changes', async () => {
    const before = await request(app.getHttpServer())
      .get('/billing/reports/gst-summary')
      .set('Authorization', `Bearer ${readToken}`)
      .query({ from: '2026-04-01', to: '2026-04-30' });
    expect(before.status).toBe(200);
    expect(before.body.rows.find((row: { hsnSacCode: string }) => row.hsnSacCode === '3004')).toMatchObject({
      taxPercent: 12,
      taxableAmount: 1500,
      cgstAmount: 60,
      sgstAmount: 60,
      igstAmount: 60,
      totalTaxAmount: 180,
    });

    // Change the live override rate; existing invoice lines keep their 12% snapshot.
    await ctx.inTenant(() =>
      hsnSacTaxRatesService.update(overrideId, { ratePercent: 28 }),
    );

    const after = await request(app.getHttpServer())
      .get('/billing/reports/gst-summary')
      .set('Authorization', `Bearer ${readToken}`)
      .query({ from: '2026-04-01', to: '2026-04-30' });
    expect(after.status).toBe(200);
    expect(after.body).toEqual(before.body);
  });

  it('exports CSV with header, HSN_SAC rows, TOTAL and INVOICE_TOTALS matching the report', async () => {
    const query = { from: '2026-04-01', to: '2026-04-30' };
    const summary = await request(app.getHttpServer())
      .get('/billing/reports/gst-summary')
      .set('Authorization', `Bearer ${readToken}`)
      .query(query);
    expect(summary.status).toBe(200);

    const res = await request(app.getHttpServer())
      .get('/billing/reports/gst-summary/export.csv')
      .set('Authorization', `Bearer ${readToken}`)
      .query(query);
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('text/csv');
    expect(res.headers['content-disposition']).toContain('attachment');
    expect(res.headers['content-disposition']).toContain('gst-summary.csv');

    const lines = res.text.trim().split('\r\n');
    expect(lines[0]).toBe(
      'recordType,hsnSacCode,taxPercent,taxableAmount,cgstAmount,sgstAmount,igstAmount,totalTaxAmount,invoiceCount,invoiceTotalAmount',
    );
    expect(lines).toEqual([
      'recordType,hsnSacCode,taxPercent,taxableAmount,cgstAmount,sgstAmount,igstAmount,totalTaxAmount,invoiceCount,invoiceTotalAmount',
      'HSN_SAC,3004,12,1500,60,60,60,180,2,1680',
      'HSN_SAC,9993,18,900,81,81,0,162,1,1062',
      'HSN_SAC,UNSPECIFIED,0,200,0,0,0,0,1,200',
      'TOTAL,TOTAL,,2600,141,141,60,342,2,2942',
      'INVOICE_TOTALS,,,2600,,,,342,2,2942',
    ]);

    // The export's HSN_SAC rows carry exactly the JSON report's bucket figures.
    const headers = lines[0].split(',');
    const parsed = lines.slice(1).map((line) => {
      const cells = line.split(',');
      return Object.fromEntries(headers.map((header, index) => [header, cells[index]]));
    });
    const hsnRows = parsed.filter((row) => row.recordType === 'HSN_SAC');
    expect(hsnRows).toHaveLength(summary.body.rows.length);
    hsnRows.forEach((row, index) => {
      const expected = summary.body.rows[index];
      expect(row.hsnSacCode).toBe(expected.hsnSacCode);
      expect(Number(row.taxPercent)).toBe(expected.taxPercent);
      expect(Number(row.taxableAmount)).toBe(expected.taxableAmount);
      expect(Number(row.cgstAmount)).toBe(expected.cgstAmount);
      expect(Number(row.sgstAmount)).toBe(expected.sgstAmount);
      expect(Number(row.igstAmount)).toBe(expected.igstAmount);
      expect(Number(row.totalTaxAmount)).toBe(expected.totalTaxAmount);
      expect(Number(row.invoiceCount)).toBe(expected.invoiceCount);
    });
    const totalRow = parsed.find((row) => row.recordType === 'TOTAL');
    expect(totalRow).toBeDefined();
    if (!totalRow) throw new Error('CSV is missing the TOTAL row');
    expect(Number(totalRow.taxableAmount)).toBe(summary.body.totals.taxableAmount);
    expect(Number(totalRow.cgstAmount)).toBe(summary.body.totals.cgstAmount);
    expect(Number(totalRow.sgstAmount)).toBe(summary.body.totals.sgstAmount);
    expect(Number(totalRow.igstAmount)).toBe(summary.body.totals.igstAmount);
    expect(Number(totalRow.totalTaxAmount)).toBe(summary.body.totals.totalTaxAmount);
    const invoiceTotalsRow = parsed.find((row) => row.recordType === 'INVOICE_TOTALS');
    expect(invoiceTotalsRow).toBeDefined();
    if (!invoiceTotalsRow) throw new Error('CSV is missing the INVOICE_TOTALS row');
    expect(Number(invoiceTotalsRow.taxableAmount)).toBe(summary.body.invoiceTotals.taxableAmount);
    expect(Number(invoiceTotalsRow.totalTaxAmount)).toBe(summary.body.invoiceTotals.taxAmount);
    expect(Number(invoiceTotalsRow.invoiceCount)).toBe(summary.body.invoiceTotals.invoiceCount);
    expect(Number(invoiceTotalsRow.invoiceTotalAmount)).toBe(summary.body.invoiceTotals.totalAmount);
  });

  it('exports XLSX with a parseable GST Summary sheet mirroring the CSV rows', async () => {
    const res = await request(app.getHttpServer())
      .get('/billing/reports/gst-summary/export.xlsx')
      .set('Authorization', `Bearer ${readToken}`)
      .query({ from: '2026-04-01', to: '2026-04-30' })
      .buffer(true)
      .parse((stream, callback) => {
        const chunks: Buffer[] = [];
        stream.on('data', (chunk: Buffer) => chunks.push(Buffer.from(chunk)));
        stream.on('end', () => callback(null, Buffer.concat(chunks)));
      });
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toBe(
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    expect(res.headers['content-disposition']).toContain('attachment');
    expect(res.headers['content-disposition']).toContain('gst-summary.xlsx');
    const buffer = res.body as Buffer;
    expect(buffer.subarray(0, 2).toString()).toBe('PK');

    const workbook = await loadWorkbook(buffer);
    const sheet = workbook.getWorksheet('GST Summary');
    expect(sheet).toBeDefined();
    if (!sheet) throw new Error('XLSX is missing the GST Summary sheet');
    expect(sheet.rowCount).toBe(6); // header + 3 HSN_SAC rows + TOTAL + INVOICE_TOTALS
    expect((sheet.getRow(1).values as unknown[]).slice(1)).toEqual([
      'Record Type',
      'HSN/SAC Code',
      'Tax Rate (%)',
      'Taxable Value',
      'CGST',
      'SGST',
      'IGST',
      'Total Tax',
      'Invoice Count',
      'Invoice Total',
    ]);

    const cells = (rowNumber: number) =>
      Array.from({ length: 10 }, (_, index) => sheet.getRow(rowNumber).getCell(index + 1).value ?? null);
    expect(cells(2)).toEqual(['HSN_SAC', '3004', 12, 1500, 60, 60, 60, 180, 2, 1680]);
    expect(cells(3)).toEqual(['HSN_SAC', '9993', 18, 900, 81, 81, 0, 162, 1, 1062]);
    expect(cells(4)).toEqual(['HSN_SAC', 'UNSPECIFIED', 0, 200, 0, 0, 0, 0, 1, 200]);
    expect(cells(5)).toEqual(['TOTAL', 'TOTAL', null, 2600, 141, 141, 60, 342, 2, 2942]);
    expect(cells(6)).toEqual(['INVOICE_TOTALS', '', null, 2600, null, null, null, 342, 2, 2942]);
  });

  it('gates the summary and both exports behind billing.read', async () => {
    for (const path of [
      '/billing/reports/gst-summary',
      '/billing/reports/gst-summary/export.csv',
      '/billing/reports/gst-summary/export.xlsx',
    ]) {
      const noPerm = await request(app.getHttpServer())
        .get(path)
        .set('Authorization', `Bearer ${noPermissionToken}`);
      expect(noPerm.status).toBe(403);

      // billing.manage alone does not grant read access (matches the existing summary endpoint).
      const manageOnly = await request(app.getHttpServer())
        .get(path)
        .set('Authorization', `Bearer ${manageOnlyToken}`);
      expect(manageOnly.status).toBe(403);

      const read = await request(app.getHttpServer())
        .get(path)
        .set('Authorization', `Bearer ${readToken}`);
      expect(read.status).toBe(200);
    }

    const badDate = await request(app.getHttpServer())
      .get('/billing/reports/gst-summary/export.csv')
      .set('Authorization', `Bearer ${readToken}`)
      .query({ from: 'not-a-date' });
    expect(badDate.status).toBe(400);
  });

  it('is tenant-isolated for the summary and exports', async () => {
    const summary = await request(app.getHttpServer())
      .get('/billing/reports/gst-summary')
      .set('Authorization', `Bearer ${tenantBReadToken}`)
      .query({ from: '2026-04-01', to: '2026-04-30' });
    expect(summary.status).toBe(200);
    expect(summary.body.rows).toEqual([
      {
        hsnSacCode: '7777',
        taxPercent: 28,
        taxableAmount: 1000,
        cgstAmount: 140,
        sgstAmount: 140,
        igstAmount: 0,
        totalTaxAmount: 280,
        invoiceCount: 1,
      },
    ]);
    expect(summary.body.invoiceTotals).toEqual({
      invoiceCount: 1,
      taxableAmount: 1000,
      taxAmount: 280,
      totalAmount: 1280,
    });

    const csv = await request(app.getHttpServer())
      .get('/billing/reports/gst-summary/export.csv')
      .set('Authorization', `Bearer ${tenantBReadToken}`)
      .query({ from: '2026-04-01', to: '2026-04-30' });
    expect(csv.status).toBe(200);
    expect(csv.text).toContain('HSN_SAC,7777,28,1000,140,140,0,280,1,1280');
    expect(csv.text).not.toContain('3004');
    expect(csv.text).not.toContain('9993');
    expect(csv.text).not.toContain('UNSPECIFIED');

    const xlsx = await request(app.getHttpServer())
      .get('/billing/reports/gst-summary/export.xlsx')
      .set('Authorization', `Bearer ${tenantBReadToken}`)
      .query({ from: '2026-04-01', to: '2026-04-30' })
      .buffer(true)
      .parse((stream, callback) => {
        const chunks: Buffer[] = [];
        stream.on('data', (chunk: Buffer) => chunks.push(Buffer.from(chunk)));
        stream.on('end', () => callback(null, Buffer.concat(chunks)));
      });
    expect(xlsx.status).toBe(200);
    const workbook = await loadWorkbook(xlsx.body as Buffer);
    const sheet = workbook.getWorksheet('GST Summary');
    expect(sheet).toBeDefined();
    if (!sheet) throw new Error('XLSX is missing the GST Summary sheet');
    expect(sheet.rowCount).toBe(4); // header + one HSN_SAC row + TOTAL + INVOICE_TOTALS
    expect(
      Array.from({ length: 10 }, (_, index) => sheet.getRow(2).getCell(index + 1).value ?? null),
    ).toEqual(['HSN_SAC', '7777', 28, 1000, 140, 140, 0, 280, 1, 1280]);
  });
});
