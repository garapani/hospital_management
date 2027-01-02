import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { EntityManager } from 'typeorm';
import { PermissionGuard } from '@hospital/auth-guards';
import { TenantContextService } from '@hospital/tenant-context';
import { ExcelService } from '@hospital/excel';
import { createApiValidationPipe } from '../app/api-validation-pipe.js';
import { AccountingService } from '../accounting/accounting.service.js';
import { LEDGER_ACCOUNT_IDS } from '../accounting/ledger-account-codes.js';
import { TenantConnectionService } from '../database/tenant-connection.service.js';
import { Patient } from '../patients/entities/patient.entity.js';
import { Invoice } from './entities/invoice.entity.js';
import { InvoiceItem } from './entities/invoice-item.entity.js';
import { Return } from './entities/return.entity.js';
import { HsnSacTaxRatesController } from './hsn-sac-tax-rates.controller.js';
import { HsnSacTaxRatesService } from './hsn-sac-tax-rates.service.js';
import { GstRateResolverService } from './gst-rate-resolver.service.js';
import { GstSummaryExportService } from './gst-summary-export.service.js';
import { InvoicesService } from './invoices.service.js';

describe('HSN/SAC GST rates & GST-liability ledger (unit)', () => {
  describe('HsnSacTaxRatesController + Service (validation, resolve wiring, GST summary)', () => {
    let app: INestApplication;
    const resolveForDate = jest.fn();

    const bucketRows = [
        {
          hsnSacCode: '3004',
          taxPercent: '12.00',
          taxableAmount: '500.00',
          cgstAmount: '0.00',
          sgstAmount: '0.00',
          igstAmount: '60.00',
          invoiceCount: 1,
        },
        {
          hsnSacCode: '9993',
          taxPercent: '18.00',
          taxableAmount: '1000.00',
          cgstAmount: '90.00',
          sgstAmount: '90.00',
          igstAmount: '0.00',
          invoiceCount: 1,
        },
      ];
    const managerMock = {
      query: jest.fn(),
    };

    beforeAll(async () => {
      const moduleRef = await Test.createTestingModule({
        controllers: [HsnSacTaxRatesController],
        providers: [
          HsnSacTaxRatesService,
          {
            provide: TenantConnectionService,
            useValue: { runInTenantSchema: jest.fn((fn: (m: unknown) => unknown) => fn(managerMock)) },
          },
          { provide: TenantContextService, useValue: { getAccountId: () => 'admin-1' } },
          { provide: GstRateResolverService, useValue: { resolveForDate } },
          GstSummaryExportService,
          ExcelService,
        ],
      })
        .overrideGuard(PermissionGuard)
        .useValue({ canActivate: () => true })
        .compile();

      app = moduleRef.createNestApplication();
      app.useGlobalPipes(createApiValidationPipe());
      await app.init();
    });

    afterAll(async () => {
      await app.close();
    });

    beforeEach(() => {
      jest.clearAllMocks();
      managerMock.query.mockImplementation((sql: string) => {
        if (sql.includes('FROM invoices i')) {
          return Promise.resolve([
            { invoiceCount: 2, taxableAmount: '1500.00', taxAmount: '240.00', totalAmount: '1740.00' },
          ]);
        }
        return Promise.resolve(bucketRows);
      });
    });

    it('validates DTOs and query dates on HSN/SAC and GST summary endpoints', async () => {
      const badRate = await request(app.getHttpServer())
        .post('/billing/hsn-sac-rates')
        .send({ code: '3004', description: 'Drugs', ratePercent: 150, category: 'HSN' });
      expect(badRate.status).toBe(400);

      const badEffectiveFrom = await request(app.getHttpServer())
        .post('/billing/hsn-sac-rates')
        .send({
          code: '3004',
          description: 'Drugs',
          ratePercent: 12,
          category: 'HSN',
          effectiveFrom: 'not-a-date',
        });
      expect(badEffectiveFrom.status).toBe(400);

      const badSummary = await request(app.getHttpServer())
        .get('/billing/reports/gst-summary')
        .query({ from: 'not-a-date' });
      expect(badSummary.status).toBe(400);

      const missingCode = await request(app.getHttpServer()).get('/billing/hsn-sac-rates/resolve');
      expect(missingCode.status).toBe(400);

      const badEffectiveOn = await request(app.getHttpServer())
        .get('/billing/hsn-sac-rates/resolve')
        .query({ code: '3004', effectiveOn: 'not-a-date' });
      expect(badEffectiveOn.status).toBe(400);

      const badTemplateEffectiveOn = await request(app.getHttpServer())
        .get('/billing/hsn-sac-rates/templates')
        .query({ effectiveOn: 'not-a-date' });
      expect(badTemplateEffectiveOn.status).toBe(400);

      const emptyTemplateImport = await request(app.getHttpServer())
        .post('/billing/hsn-sac-rates/templates/import')
        .send({ codes: [] });
      expect(emptyTemplateImport.status).toBe(400);

      const nonArrayTemplateImport = await request(app.getHttpServer())
        .post('/billing/hsn-sac-rates/templates/import')
        .send({ codes: '3004' });
      expect(nonArrayTemplateImport.status).toBe(400);
    });

    it('resolves an effective rate through the resolver and reports no match distinctly', async () => {
      resolveForDate.mockResolvedValueOnce({
        code: '3004',
        ratePercent: 12,
        source: 'tenant',
        effectiveFrom: '2027-01-01',
      });
      const matched = await request(app.getHttpServer())
        .get('/billing/hsn-sac-rates/resolve')
        .query({ code: ' 3004 ', effectiveOn: '2027-02-01' });
      expect(matched.status).toBe(200);
      expect(matched.body).toEqual({
        code: '3004',
        matched: true,
        ratePercent: 12,
        source: 'tenant',
        effectiveFrom: '2027-01-01',
      });
      expect(resolveForDate).toHaveBeenCalledWith(' 3004 ', '2027-02-01');

      resolveForDate.mockResolvedValueOnce(null);
      const unmatched = await request(app.getHttpServer())
        .get('/billing/hsn-sac-rates/resolve')
        .query({ code: '9999' });
      expect(unmatched.status).toBe(200);
      expect(unmatched.body).toEqual({
        code: '9999',
        matched: false,
        ratePercent: null,
        source: null,
        effectiveFrom: null,
      });
    });

    it('aggregates GST summary rows and totals', async () => {
      const res = await request(app.getHttpServer())
        .get('/billing/reports/gst-summary')
        .query({ from: '2026-01-01', to: '2026-12-31' });
      expect(res.status).toBe(200);
      expect(res.body.rows).toHaveLength(2);
      expect(res.body.rows[0]).toMatchObject({ hsnSacCode: '3004', taxPercent: 12, invoiceCount: 1 });
      expect(res.body.rows[1]).toMatchObject({ hsnSacCode: '9993', taxPercent: 18, invoiceCount: 1 });
      expect(res.body.totals).toEqual({
        taxableAmount: 1500,
        cgstAmount: 90,
        sgstAmount: 90,
        igstAmount: 60,
        totalTaxAmount: 240,
      });
      expect(res.body.invoiceTotals).toEqual({
        invoiceCount: 2,
        taxableAmount: 1500,
        taxAmount: 240,
        totalAmount: 1740,
      });
      // The report must filter the date range in India (Asia/Kolkata) and read invoice-line
      // snapshots; it never queries the live catalog or a non-existent invoice_items.deletedAt.
      const bucketSql = managerMock.query.mock.calls[0][0] as string;
      expect(bucketSql).toContain(`AT TIME ZONE 'Asia/Kolkata'`);
      expect(bucketSql).not.toContain('ii."deletedAt"');
      expect(bucketSql).not.toContain('hsn_sac_catalog');
      expect(bucketSql).not.toContain('hsn_sac_rate_overrides');
    });

    it('exports the GST summary as CSV and XLSX with matching totals', async () => {
      const csv = await request(app.getHttpServer())
        .get('/billing/reports/gst-summary/export.csv')
        .query({ from: '2026-01-01', to: '2026-12-31' });
      expect(csv.status).toBe(200);
      expect(csv.headers['content-type']).toContain('text/csv');
      expect(csv.headers['content-disposition']).toContain('gst-summary.csv');
      const lines = csv.text.trim().split('\r\n');
      expect(lines[0]).toBe(
        'recordType,hsnSacCode,taxPercent,taxableAmount,cgstAmount,sgstAmount,igstAmount,totalTaxAmount,invoiceCount,invoiceTotalAmount',
      );
      expect(lines[1]).toBe('HSN_SAC,3004,12,500,0,0,60,60,1,560');
      expect(lines[2]).toBe('HSN_SAC,9993,18,1000,90,90,0,180,1,1180');
      expect(lines[3]).toBe('TOTAL,TOTAL,,1500,90,90,60,240,2,1740');
      expect(lines[4]).toBe('INVOICE_TOTALS,,,1500,,,,240,2,1740');
      expect(lines).toHaveLength(5);

      const xlsx = await request(app.getHttpServer())
        .get('/billing/reports/gst-summary/export.xlsx')
        .query({ from: '2026-01-01', to: '2026-12-31' })
        .buffer(true)
        .parse((stream, callback) => {
          const chunks: Buffer[] = [];
          stream.on('data', (chunk: Buffer) => chunks.push(Buffer.from(chunk)));
          stream.on('end', () => callback(null, Buffer.concat(chunks)));
        });
      expect(xlsx.status).toBe(200);
      expect(xlsx.headers['content-type']).toBe(
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      );
      expect(xlsx.headers['content-disposition']).toContain('gst-summary.xlsx');
      expect(xlsx.body.subarray(0, 2).toString()).toBe('PK');
    });
  });

  describe('InvoicesService HSN/SAC lookup & GST-liability journal split', () => {
    const PATIENT_ID = '11111111-1111-4111-8111-111111111111';
    const ORDER_ID = '22222222-2222-4222-8222-222222222222';
    const ORDER_ITEM_ID = '33333333-3333-4333-8333-333333333333';

    function makeService(opts: {
      hasGstLiabilityAccount: boolean;
      overrideRate?: number;
      defaultTaxPercent?: number;
      existingInvoice?: Invoice;
    }) {
      const savedInvoices: Invoice[] = [];
      const postAutoJournal = jest.fn().mockResolvedValue(undefined);
      const manager = {
        queryRunner: { isTransactionActive: true },
        getRepository: jest.fn((entity: unknown) => {
          if (entity === Patient) return { findOne: jest.fn().mockResolvedValue({ id: PATIENT_ID }) };
          if (entity === Invoice) {
            return {
              findOne: jest.fn().mockResolvedValue(opts.existingInvoice ?? null),
              create: jest.fn((d: Partial<Invoice>) => ({ id: 'inv-1', ...d } as Invoice)),
              save: jest.fn((inv: Invoice) => {
                savedInvoices.push({ ...inv });
                return Promise.resolve(inv);
              }),
            };
          }
          if (entity === InvoiceItem) {
            return {
              create: jest.fn((d: Partial<InvoiceItem>) => ({ id: 'item-1', ...d } as InvoiceItem)),
              save: jest.fn((d: unknown) => Promise.resolve(d)),
            };
          }
          if (entity === Return) {
            return {
              create: jest.fn((d: Partial<Return>) => ({ id: 'ret-1', ...d } as Return)),
              save: jest.fn((d: unknown) => Promise.resolve(d)),
            };
          }
          throw new Error(`Unexpected repo ${String(entity)}`);
        }),
        query: jest.fn((sql: string) => {
          if (sql.includes('INSERT INTO billing_sequences')) return Promise.resolve([{ lastSequence: 1 }]);
          if (sql.includes('pg_advisory_xact_lock')) return Promise.resolve([]);
          if (sql.includes('SELECT "stateCode" FROM billing_settings')) return Promise.resolve([{ stateCode: null }]);
          if (sql.includes('SELECT "defaultTaxPercent" FROM billing_settings')) {
            return Promise.resolve([{ defaultTaxPercent: opts.defaultTaxPercent ?? 0 }]);
          }
          if (sql.includes('FROM ssu_cases')) return Promise.resolve([]);
          // Effective-date resolver: tenant catalog query only; the global library is never read.
          if (sql.includes('FROM hsn_sac_rate_overrides')) {
            return Promise.resolve(
              opts.overrideRate !== undefined
                ? [{ ratePercent: String(opts.overrideRate), effectiveFrom: '2020-01-01' }]
                : [],
            );
          }
          if (sql.includes('FROM public.hsn_sac_catalog')) {
            throw new Error(
              'The global template library must never be queried when resolving an invoice rate',
            );
          }
          if (sql.includes('FROM ledger_accounts')) {
            return Promise.resolve(opts.hasGstLiabilityAccount ? [{ '?column?': 1 }] : []);
          }
          if (sql.includes('SELECT "patientId" FROM orders')) return Promise.resolve([{ patientId: PATIENT_ID }]);
          if (sql.includes('SELECT 1 FROM invoice_items')) return Promise.resolve([]);
          if (sql.includes('FROM lab_requisitions')) return Promise.resolve([{ price: '300.00', name: 'CBC' }]);
          return Promise.resolve([]);
        }),
      } as unknown as EntityManager;

      const service = new InvoicesService(
        { runInTenantSchema: jest.fn((fn: (m: EntityManager) => unknown) => fn(manager)) } as unknown as TenantConnectionService,
        { getAccountId: jest.fn().mockReturnValue('actor-1') } as unknown as TenantContextService,
        { postAutoJournal } as unknown as AccountingService,
      );
      return { service, manager, savedInvoices, postAutoJournal };
    }

    it('resolves taxPercent from the effective tenant HSN/SAC catalog rate when taxPercent is omitted', async () => {
      const { service } = makeService({ hasGstLiabilityAccount: true, overrideRate: 12 });
      const inv = await service.create({
        patientId: PATIENT_ID,
        items: [{ description: 'Antibiotic', hsnSacCode: '3004', unitPrice: 500 }],
      });
      expect(inv.items[0].taxPercent).toBe(12);
      expect(inv.taxAmount).toBe(60);
      expect(inv.totalAmount).toBe(560);
    });

    it('uses the effective tenant catalog rate for the code', async () => {
      const { service } = makeService({ hasGstLiabilityAccount: true, overrideRate: 5 });
      const inv = await service.create({
        patientId: PATIENT_ID,
        items: [{ description: 'Antibiotic', hsnSacCode: '3004', unitPrice: 500 }],
      });
      expect(inv.items[0].taxPercent).toBe(5);
      expect(inv.taxAmount).toBe(25);
    });

    it('falls back to defaultTaxPercent when the tenant catalog has no effective rate for the code', async () => {
      const { service } = makeService({ hasGstLiabilityAccount: true, defaultTaxPercent: 18 });
      const inv = await service.create({
        patientId: PATIENT_ID,
        items: [{ description: 'Antibiotic', hsnSacCode: '3004', unitPrice: 100 }],
      });
      expect(inv.items[0].taxPercent).toBe(18);
      expect(inv.taxAmount).toBe(18);
    });

    it('falls back to zero when the tenant catalog has no match and no default tax is configured', async () => {
      const { service } = makeService({ hasGstLiabilityAccount: true });
      const inv = await service.create({
        patientId: PATIENT_ID,
        items: [{ description: 'Uncoded service', hsnSacCode: '9999', unitPrice: 500 }],
      });
      expect(inv.items[0].taxPercent).toBe(0);
      expect(inv.taxAmount).toBe(0);
    });

    it('splits tax into GST_OUTPUT_TAX_LIABILITY on charge capture when account exists', async () => {
      const { service, manager, postAutoJournal } = makeService({
        hasGstLiabilityAccount: true,
        defaultTaxPercent: 18,
      });
      await service.captureChargeForOrderItem(manager, {
        id: ORDER_ITEM_ID,
        orderId: ORDER_ID,
        itemType: 'Lab',
        itemDescription: 'CBC',
      });
      expect(postAutoJournal).toHaveBeenCalledTimes(1);
      expect(postAutoJournal.mock.calls[0][1].lines).toEqual([
        { accountId: LEDGER_ACCOUNT_IDS.PATIENT_ACCOUNTS_RECEIVABLE, debit: 354 },
        { accountId: LEDGER_ACCOUNT_IDS.PATIENT_SERVICE_REVENUE, credit: 300 },
        { accountId: LEDGER_ACCOUNT_IDS.GST_OUTPUT_TAX_LIABILITY, credit: 54 },
      ]);
    });

    it('debits GST_OUTPUT_TAX_LIABILITY proportionally on return when account exists', async () => {
      const existingInvoice = {
        id: 'inv-gst',
        patientId: PATIENT_ID,
        subtotal: 1000,
        discountAmount: 0,
        taxableAmount: 1000,
        taxAmount: 180,
        totalAmount: 1180,
        paidAmount: 1180,
        status: 'Paid',
      } as Invoice;
      const { service, postAutoJournal } = makeService({
        hasGstLiabilityAccount: true,
        existingInvoice,
      });
      await service.createReturn('inv-gst', { amount: 590, reason: 'Partial return' });
      expect(postAutoJournal.mock.calls[0][1].lines).toEqual([
        { accountId: LEDGER_ACCOUNT_IDS.SALES_RETURNS, debit: 500 },
        { accountId: LEDGER_ACCOUNT_IDS.GST_OUTPUT_TAX_LIABILITY, debit: 90 },
        { accountId: LEDGER_ACCOUNT_IDS.PATIENT_ACCOUNTS_RECEIVABLE, credit: 590 },
      ]);
    });
  });
});
