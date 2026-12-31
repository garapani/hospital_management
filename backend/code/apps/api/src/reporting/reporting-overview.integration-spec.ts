import { PdfService } from '@hospital/pdf';
import { ExcelService } from '@hospital/excel';
import { ReportingQueryService } from './reporting-query.service.js';
import { ReportingEvent } from './entities/reporting-event.entity.js';
import {
  setupTenantTestContext,
  teardownTenantTestContext,
  TenantTestContext,
} from '../testing/tenant-test-context.js';

describe('reporting dashboard overview (integration)', () => {
  let ctx: TenantTestContext;
  let reportingQueryService: ReportingQueryService;

  beforeAll(async () => {
    ctx = await setupTenantTestContext({ namePrefix: 'reporting_overview' });
    reportingQueryService = new ReportingQueryService(ctx.tenantConnection, new PdfService(), new ExcelService());
  });

  afterAll(() => teardownTenantTestContext(ctx));

  async function insertEvent(
    eventType: string,
    payload: Record<string, unknown>,
    occurredAt: Date,
  ) {
    await ctx.inTenant(() =>
      ctx.tenantConnection.runInTenantSchema(async (manager) => {
        await manager.getRepository(ReportingEvent).save(
          manager.getRepository(ReportingEvent).create({
            eventType,
            entityId: '00000000-0000-4000-8000-0000000000aa',
            payload,
            occurredAt,
            correlationId: 'overview-test',
          }),
        );
      }),
    );
  }

  it('returns server-side event and revenue aggregates for the selected date range', async () => {
    await insertEvent('PaymentRecorded', { amount: 1000 }, new Date('2025-01-02T10:00:00Z'));
    await insertEvent('PaymentRecorded', { amount: 500 }, new Date('2025-01-02T11:00:00Z'));
    await insertEvent('InvoiceReturned', { amount: 200 }, new Date('2025-01-03T10:00:00Z'));
    await insertEvent('OrderPlaced', { patientId: 'patient-1' }, new Date('2025-01-03T11:00:00Z'));

    const overview = await ctx.inTenant(() =>
      reportingQueryService.getOverview({ from: '2025-01-01', to: '2025-01-31' }),
    );

    expect(overview.totalEvents).toBe(4);
    expect(overview.eventCountsByType).toEqual([
      { eventType: 'PaymentRecorded', count: 2 },
      { eventType: 'InvoiceReturned', count: 1 },
      { eventType: 'OrderPlaced', count: 1 },
    ]);
    expect(overview.eventCountsByDay).toEqual([
      { date: '2025-01-02', eventType: 'PaymentRecorded', count: 2 },
      { date: '2025-01-03', eventType: 'InvoiceReturned', count: 1 },
      { date: '2025-01-03', eventType: 'OrderPlaced', count: 1 },
    ]);
    expect(overview.revenueByDay).toEqual([
      { date: '2025-01-02', totalAmount: 1500 },
      { date: '2025-01-03', totalAmount: -200 },
    ]);
    expect(overview.revenueSummary).toEqual({
      netAmount: 1300,
      paymentsCollected: 1500,
      refundsIssued: 200,
      paymentCount: 2,
      returnCount: 1,
    });
  });

  it('treats a date-only end filter as inclusive of that whole day and excludes out-of-range events', async () => {
    await insertEvent('PaymentRecorded', { amount: 400 }, new Date('2025-03-31T23:30:00Z'));
    await insertEvent('PaymentRecorded', { amount: 900 }, new Date('2025-04-01T00:30:00Z'));

    const overview = await ctx.inTenant(() =>
      reportingQueryService.getOverview({ from: '2025-03-01', to: '2025-03-31' }),
    );

    expect(overview.totalEvents).toBe(1);
    expect(overview.eventCountsByType).toEqual([{ eventType: 'PaymentRecorded', count: 1 }]);
    expect(overview.eventCountsByDay).toEqual([
      { date: '2025-03-31', eventType: 'PaymentRecorded', count: 1 },
    ]);
    expect(overview.revenueSummary).toEqual({
      netAmount: 400,
      paymentsCollected: 400,
      refundsIssued: 0,
      paymentCount: 1,
      returnCount: 0,
    });
  });

  it('returns zero totals and empty series when the selected range has no events', async () => {
    const overview = await ctx.inTenant(() =>
      reportingQueryService.getOverview({ from: '1999-01-01', to: '1999-01-31' }),
    );

    expect(overview).toEqual({
      totalEvents: 0,
      eventCountsByType: [],
      eventCountsByDay: [],
      revenueSummary: {
        netAmount: 0,
        paymentsCollected: 0,
        refundsIssued: 0,
        paymentCount: 0,
        returnCount: 0,
      },
      revenueByDay: [],
    });
  });
});
