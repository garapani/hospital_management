import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { EntityManager } from 'typeorm';
import { PermissionGuard } from '@hospital/auth-guards';
import { TenantContextService } from '@hospital/tenant-context';
import { createApiValidationPipe } from '../app/api-validation-pipe.js';
import { AccountingService } from '../accounting/accounting.service.js';
import { LEDGER_ACCOUNT_IDS } from '../accounting/ledger-account-codes.js';
import { TenantConnectionService } from '../database/tenant-connection.service.js';
import { Patient } from '../patients/entities/patient.entity.js';
import { HsnSacTaxRate } from './entities/hsn-sac-tax-rate.entity.js';
import { Invoice } from './entities/invoice.entity.js';
import { InvoiceItem } from './entities/invoice-item.entity.js';
import { Return } from './entities/return.entity.js';
import { HsnSacTaxRatesController } from './hsn-sac-tax-rates.controller.js';
import { HsnSacTaxRatesService } from './hsn-sac-tax-rates.service.js';
import { InvoicesService } from './invoices.service.js';

describe('HSN/SAC GST rates & GST-liability ledger (unit)', () => {
  describe('HsnSacTaxRatesController + Service', () => {
    let app: INestApplication;
    let rates: Map<string, HsnSacTaxRate>;

    const repoMock = {
      find: jest.fn(() => Promise.resolve([...rates.values()].sort((a, b) => a.code.localeCompare(b.code)))),
      findOne: jest.fn(({ where }: { where: { id?: string; code?: string } }) => {
        if (where.id) return Promise.resolve(rates.get(where.id) ?? null);
        if (where.code) {
          return Promise.resolve([...rates.values()].find((r) => r.code === where.code) ?? null);
        }
        return Promise.resolve(null);
      }),
      create: jest.fn((data: Partial<HsnSacTaxRate>) => ({ id: 'rate-1', ...data } as HsnSacTaxRate)),
      save: jest.fn((entity: HsnSacTaxRate) => {
        rates.set(entity.id, entity);
        return Promise.resolve(entity);
      }),
    };

    const managerMock = {
      getRepository: jest.fn(() => repoMock),
      query: jest.fn().mockResolvedValue([
        {
          hsnSacCode: '9993',
          taxPercent: '18.00',
          taxableAmount: '1000.00',
          cgstAmount: '90.00',
          sgstAmount: '90.00',
          igstAmount: '0.00',
        },
        {
          hsnSacCode: '3004',
          taxPercent: '12.00',
          taxableAmount: '500.00',
          cgstAmount: '0.00',
          sgstAmount: '0.00',
          igstAmount: '60.00',
        },
      ]),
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
      rates = new Map();
      jest.clearAllMocks();
    });

    it('creates, normalizes code, rejects duplicate with 409, and updates rate', async () => {
      const createRes = await request(app.getHttpServer())
        .post('/billing/hsn-sac-rates')
        .send({ code: '  9993 ', description: 'Medical services', ratePercent: 18, category: 'SAC' });
      expect(createRes.status).toBe(201);
      expect(createRes.body.code).toBe('9993');

      const dupRes = await request(app.getHttpServer())
        .post('/billing/hsn-sac-rates')
        .send({ code: '9993', description: 'Dup', ratePercent: 5, category: 'SAC' });
      expect(dupRes.status).toBe(409);

      const patchRes = await request(app.getHttpServer())
        .patch(`/billing/hsn-sac-rates/${createRes.body.id}`)
        .send({ ratePercent: 12, isActive: false });
      expect(patchRes.status).toBe(200);
      expect(patchRes.body.ratePercent).toBe(12);
      expect(patchRes.body.isActive).toBe(false);
    });

    it('validates DTOs and query dates on HSN/SAC and GST summary endpoints', async () => {
      const badRate = await request(app.getHttpServer())
        .post('/billing/hsn-sac-rates')
        .send({ code: '3004', description: 'Drugs', ratePercent: 150, category: 'HSN' });
      expect(badRate.status).toBe(400);

      const badSummary = await request(app.getHttpServer())
        .get('/billing/reports/gst-summary')
        .query({ from: 'not-a-date' });
      expect(badSummary.status).toBe(400);
    });

    it('aggregates GST summary rows and totals', async () => {
      const res = await request(app.getHttpServer())
        .get('/billing/reports/gst-summary')
        .query({ from: '2026-01-01', to: '2026-12-31' });
      expect(res.status).toBe(200);
      expect(res.body.rows).toHaveLength(2);
      expect(res.body.totals).toEqual({
        taxableAmount: 1500,
        cgstAmount: 90,
        sgstAmount: 90,
        igstAmount: 60,
        totalTaxAmount: 240,
      });
    });
  });

  describe('InvoicesService HSN/SAC lookup & GST-liability journal split', () => {
    const PATIENT_ID = '11111111-1111-4111-8111-111111111111';
    const ORDER_ID = '22222222-2222-4222-8222-222222222222';
    const ORDER_ITEM_ID = '33333333-3333-4333-8333-333333333333';

    function makeService(opts: { hasGstLiabilityAccount: boolean; hsnRate?: number; defaultTaxPercent?: number; existingInvoice?: Invoice }) {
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
          if (sql.includes('FROM hsn_sac_tax_rates')) {
            return Promise.resolve(opts.hsnRate !== undefined ? [{ ratePercent: String(opts.hsnRate) }] : []);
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

    it('resolves ratePercent from active HSN/SAC rate when taxPercent is omitted', async () => {
      const { service } = makeService({ hasGstLiabilityAccount: true, hsnRate: 12 });
      const inv = await service.create({
        patientId: PATIENT_ID,
        items: [{ description: 'Antibiotic', hsnSacCode: '3004', unitPrice: 500 }],
      });
      expect(inv.items[0].taxPercent).toBe(12);
      expect(inv.taxAmount).toBe(60);
      expect(inv.totalAmount).toBe(560);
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
