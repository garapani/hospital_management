import { EntityManager } from 'typeorm';
import { TenantContextService } from '@hospital/tenant-context';
import { AccountingService } from '../accounting/accounting.service.js';
import { TenantConnectionService } from '../database/tenant-connection.service.js';
import { Patient } from '../patients/entities/patient.entity.js';
import { Invoice } from './entities/invoice.entity.js';
import { InvoiceItem } from './entities/invoice-item.entity.js';
import { Return } from './entities/return.entity.js';
import { InvoicesService } from './invoices.service.js';

describe('InvoicesService SSU subsidy wiring (unit)', () => {
  const PATIENT_ID = '11111111-1111-4111-8111-111111111111';
  const ORDER_ID = '22222222-2222-4222-8222-222222222222';
  const ORDER_ITEM_ID = '33333333-3333-4333-8333-333333333333';

  function createHarness(options: {
    subsidyPercent?: number | null;
    defaultTaxPercent?: number;
    existingInvoice?: Invoice;
  }) {
    const savedInvoices: Invoice[] = [];
    const savedItems: InvoiceItem[] = [];
    const savedReturns: Return[] = [];

    const patientRepo = {
      findOne: jest.fn().mockResolvedValue({ id: PATIENT_ID }),
    };

    const invoiceRepo = {
      create: jest.fn((data: Partial<Invoice>) => ({ id: 'inv-1', ...data } as Invoice)),
      save: jest.fn((inv: Invoice) => {
        savedInvoices.push({ ...inv });
        return Promise.resolve(inv);
      }),
      findOne: jest.fn().mockResolvedValue(options.existingInvoice ?? null),
    };

    const itemRepo = {
      create: jest.fn((data: Partial<InvoiceItem>) => ({ id: 'item-1', ...data } as InvoiceItem)),
      save: jest.fn((items: InvoiceItem | InvoiceItem[]) => {
        if (Array.isArray(items)) {
          savedItems.push(...items.map((i) => ({ ...i })));
        } else {
          savedItems.push({ ...items });
        }
        return Promise.resolve(items);
      }),
    };

    const returnRepo = {
      create: jest.fn((data: Partial<Return>) => ({ id: 'ret-1', ...data } as Return)),
      save: jest.fn((ret: Return) => {
        savedReturns.push({ ...ret });
        return Promise.resolve(ret);
      }),
    };

    const manager = {
      queryRunner: { isTransactionActive: true },
      getRepository: jest.fn((entity: unknown) => {
        if (entity === Patient) return patientRepo;
        if (entity === Invoice) return invoiceRepo;
        if (entity === InvoiceItem) return itemRepo;
        if (entity === Return) return returnRepo;
        throw new Error(`Unexpected repository requested: ${String(entity)}`);
      }),
      query: jest.fn((sql: string) => {
        if (sql.includes('INSERT INTO billing_sequences')) {
          return Promise.resolve([{ lastSequence: 1 }]);
        }
        if (sql.includes('pg_advisory_xact_lock')) {
          return Promise.resolve([]);
        }
        if (sql.includes('SELECT "stateCode" FROM billing_settings')) {
          return Promise.resolve([{ stateCode: null }]);
        }
        if (sql.includes('SELECT "defaultTaxPercent" FROM billing_settings')) {
          return Promise.resolve([{ defaultTaxPercent: options.defaultTaxPercent ?? 0 }]);
        }
        if (sql.includes('FROM ssu_cases')) {
          if (options.subsidyPercent === null || options.subsidyPercent === undefined) {
            return Promise.resolve([]);
          }
          return Promise.resolve([{ subsidyPercent: String(options.subsidyPercent) }]);
        }
        if (sql.includes('SELECT "patientId" FROM orders')) {
          return Promise.resolve([{ patientId: PATIENT_ID }]);
        }
        if (sql.includes('SELECT 1 FROM invoice_items')) {
          return Promise.resolve([]);
        }
        if (sql.includes('FROM lab_requisitions')) {
          return Promise.resolve([{ price: '1000.00', name: 'CBC Panel' }]);
        }
        return Promise.resolve([]);
      }),
    } as unknown as EntityManager;

    const tenantConnection = {
      runInTenantSchema: jest.fn((fn: (m: EntityManager) => unknown) => fn(manager)),
    } as unknown as TenantConnectionService;

    const tenantContext = {
      getAccountId: jest.fn().mockReturnValue('actor-1'),
    } as unknown as TenantContextService;

    const accountingService = {
      postAutoJournal: jest.fn().mockResolvedValue(undefined),
    } as unknown as AccountingService;

    const service = new InvoicesService(tenantConnection, tenantContext, accountingService);

    return {
      service,
      manager,
      savedInvoices,
      savedItems,
      savedReturns,
      postAutoJournal: accountingService.postAutoJournal as jest.Mock,
    };
  }

  describe('create() with SSU subsidy', () => {
    it('leaves totals unchanged when no Approved SSU case exists (0%)', async () => {
      const { service } = createHarness({ subsidyPercent: null });
      const inv = await service.create({
        patientId: PATIENT_ID,
        items: [{ description: 'Consult', unitPrice: 1000, taxPercent: 10 }],
      });

      expect(inv.subtotal).toBe(1000);
      expect(inv.discountAmount).toBe(0);
      expect(inv.taxableAmount).toBe(1000);
      expect(inv.taxAmount).toBe(100);
      expect(inv.totalAmount).toBe(1100);
      expect(inv.status).toBe('Unpaid');
    });

    it('applies 50% partial SSU subsidy on top of manual discount and recomputes tax', async () => {
      const { service } = createHarness({ subsidyPercent: 50 });
      const inv = await service.create({
        patientId: PATIENT_ID,
        items: [{ description: 'MRI Scan', unitPrice: 1000, discountAmount: 200, taxPercent: 10 }],
      });

      // netAfterManual = 800, ssuDiscount = 400 => total discount = 600, taxable = 400, tax = 40, total = 440
      expect(inv.subtotal).toBe(1000);
      expect(inv.discountAmount).toBe(600);
      expect(inv.taxableAmount).toBe(400);
      expect(inv.taxAmount).toBe(40);
      expect(inv.totalAmount).toBe(440);
      expect(inv.status).toBe('Unpaid');
      expect(inv.items[0].discountAmount).toBe(600);
      expect(inv.items[0].totalAmount).toBe(440);
    });

    it('marks invoice Paid with zero total when SSU subsidy is 100%', async () => {
      const { service } = createHarness({ subsidyPercent: 100 });
      const inv = await service.create({
        patientId: PATIENT_ID,
        items: [{ description: 'Ward Stay', unitPrice: 2500, taxPercent: 18 }],
      });

      expect(inv.subtotal).toBe(2500);
      expect(inv.discountAmount).toBe(2500);
      expect(inv.taxableAmount).toBe(0);
      expect(inv.taxAmount).toBe(0);
      expect(inv.totalAmount).toBe(0);
      expect(inv.status).toBe('Paid');
    });
  });

  describe('captureChargeForOrderItem() with SSU subsidy', () => {
    it('applies partial SSU subsidy (40%) and posts net total to AR/revenue journal', async () => {
      const { service, manager, savedInvoices, savedItems, postAutoJournal } = createHarness({
        subsidyPercent: 40,
        defaultTaxPercent: 10,
      });

      const res = await service.captureChargeForOrderItem(manager, {
        id: ORDER_ITEM_ID,
        orderId: ORDER_ID,
        itemType: 'Lab',
        itemDescription: 'CBC Panel',
        completedBy: 'tech-1',
      });

      expect(res).toEqual({ captured: true });
      // subtotal = 1000, discount = 400, taxable = 600, tax = 60, total = 660
      expect(savedItems[0].discountAmount).toBe(400);
      expect(savedItems[0].totalAmount).toBe(660);

      const finalInvoice = savedInvoices[savedInvoices.length - 1];
      expect(finalInvoice.subtotal).toBe(1000);
      expect(finalInvoice.discountAmount).toBe(400);
      expect(finalInvoice.taxableAmount).toBe(600);
      expect(finalInvoice.taxAmount).toBe(60);
      expect(finalInvoice.totalAmount).toBe(660);

      expect(postAutoJournal).toHaveBeenCalledTimes(1);
      expect(postAutoJournal.mock.calls[0][1].lines).toEqual([
        expect.objectContaining({ debit: 660 }),
        expect.objectContaining({ credit: 660 }),
      ]);
    });

    it('skips zero-amount journal posting when SSU subsidy is 100%', async () => {
      const { service, manager, savedInvoices, postAutoJournal } = createHarness({
        subsidyPercent: 100,
        defaultTaxPercent: 10,
      });

      const res = await service.captureChargeForOrderItem(manager, {
        id: ORDER_ITEM_ID,
        orderId: ORDER_ID,
        itemType: 'Lab',
        itemDescription: 'CBC Panel',
        completedBy: 'tech-1',
      });

      expect(res).toEqual({ captured: true });
      const finalInvoice = savedInvoices[savedInvoices.length - 1];
      expect(finalInvoice.subtotal).toBe(1000);
      expect(finalInvoice.discountAmount).toBe(1000);
      expect(finalInvoice.taxableAmount).toBe(0);
      expect(finalInvoice.taxAmount).toBe(0);
      expect(finalInvoice.totalAmount).toBe(0);
      expect(finalInvoice.status).toBe('Paid');
      expect(postAutoJournal).not.toHaveBeenCalled();
    });
  });

  describe('createReturn() preserves invariants on SSU-subsidized invoices', () => {
    it('reverses partial return proportionally while keeping subtotal - discount = taxable', async () => {
      const subsidizedInvoice = {
        id: 'inv-sub',
        patientId: PATIENT_ID,
        subtotal: 1000,
        discountAmount: 500,
        taxableAmount: 500,
        taxAmount: 50,
        totalAmount: 550,
        paidAmount: 550,
        status: 'Paid',
      } as Invoice;

      const { service, savedInvoices, postAutoJournal } = createHarness({
        existingInvoice: subsidizedInvoice,
      });

      await service.createReturn('inv-sub', { amount: 275, reason: 'Partial refund' });

      const updated = savedInvoices[savedInvoices.length - 1];
      expect(updated.subtotal).toBe(750);
      expect(updated.discountAmount).toBe(500);
      expect(updated.taxableAmount).toBe(250);
      expect(updated.taxAmount).toBe(25);
      expect(updated.totalAmount).toBe(275);
      expect(updated.paidAmount).toBe(275);
      expect(updated.subtotal - updated.discountAmount).toBe(updated.taxableAmount);
      expect(updated.taxableAmount + updated.taxAmount).toBe(updated.totalAmount);
      expect(postAutoJournal).toHaveBeenCalledTimes(1);
      expect(postAutoJournal.mock.calls[0][1].lines).toEqual([
        expect.objectContaining({ debit: 275 }),
        expect.objectContaining({ credit: 275 }),
      ]);
    });
  });
});
