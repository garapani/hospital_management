import { Injectable } from '@nestjs/common';
import { PdfService } from '@hospital/pdf';
import { ExcelService } from '@hospital/excel';
import { TenantConnectionService } from '../database/tenant-connection.service.js';
import { ReportingEvent } from './entities/reporting-event.entity.js';
import { PaginationQueryDto, PaginatedResponseDto, paginate } from '@hospital/pagination';
import { EntityManager, SelectQueryBuilder } from 'typeorm';
import { toCsv } from './reporting-csv.util.js';
import { buildReportingEventsPdfDocument } from './reporting-events-pdf-document.js';

export interface ListEventsParams extends PaginationQueryDto {
  eventType?: string;
  from?: string;
  to?: string;
}

export interface DateRangeParams {
  from?: string;
  to?: string;
}

export interface EventCountRow {
  date: string;
  eventType: string;
  count: number;
}

export interface RevenueRow {
  date: string;
  totalAmount: number;
}

export interface EventTypeCountRow {
  eventType: string;
  count: number;
}

export interface RevenueSummary {
  netAmount: number;
  paymentsCollected: number;
  refundsIssued: number;
  paymentCount: number;
  returnCount: number;
}

export interface ReportingOverview {
  totalEvents: number;
  eventCountsByType: EventTypeCountRow[];
  eventCountsByDay: EventCountRow[];
  revenueSummary: RevenueSummary;
  revenueByDay: RevenueRow[];
}

// Revenue = money collected through payments minus money returned — the dashboard's old
// "PaymentRecorded + DepositReceived" sum double-counted deposit-funded payments (a deposit
// funds a payment, which fires BOTH events) and ignored refunds entirely
// (code-review-findings-2026-08-25 reporting P2). A deposit is patient money held, not revenue;
// the PaymentRecorded event it eventually funds is the revenue event. InvoiceReturned (the
// `returns` insert, added to the reporting subscriber) subtracts.
const REVENUE_POSITIVE_EVENT_TYPES = ['PaymentRecorded'];
const REVENUE_NEGATIVE_EVENT_TYPES = ['InvoiceReturned'];

@Injectable()
export class ReportingQueryService {
  constructor(
    private readonly tenantConnection: TenantConnectionService,
    private readonly pdfService: PdfService,
    private readonly excelService: ExcelService,
  ) {}

  async listEvents(params: ListEventsParams): Promise<PaginatedResponseDto<ReportingEvent>> {
    return this.tenantConnection.runInTenantSchema((manager) => {
      const qb = manager.createQueryBuilder(ReportingEvent, 'e').orderBy('e.occurredAt', 'DESC');

      if (params.eventType) {
        qb.andWhere('e.eventType = :eventType', { eventType: params.eventType });
      }
      this.applyDateRange(qb, params);

      // Shared pagination contract ({ data, meta }) — reporting previously hand-rolled a
      // divergent { items, total } shape (code-review-findings-2026-08-25 reporting P2).
      return paginate(qb, params);
    });
  }

  async getEventCounts(params: DateRangeParams): Promise<EventCountRow[]> {
    return this.tenantConnection.runInTenantSchema((manager) => this.queryEventCounts(manager, params));
  }

  async getRevenue(params: DateRangeParams): Promise<RevenueRow[]> {
    return this.tenantConnection.runInTenantSchema((manager) => this.queryRevenue(manager, params));
  }

  /**
   * One server-side read model for the dashboard overview: event totals by type and by day,
   * plus collected payments and refunds for the same date range. Keeping the arithmetic here
   * avoids a dashboard screen having to re-derive money totals from per-day buckets.
   */
  async getOverview(params: DateRangeParams): Promise<ReportingOverview> {
    return this.tenantConnection.runInTenantSchema(async (manager) => {
      const eventCountsByDay = await this.queryEventCounts(manager, params);
      const revenueByDay = await this.queryRevenue(manager, params);
      const typeRows = await this.queryEventTypeTotals(manager, params);

      let paymentsCollected = 0;
      let refundsIssued = 0;
      let paymentCount = 0;
      let returnCount = 0;

      const eventCountsByType = typeRows.map((row) => {
        const count = Number(row.count);
        paymentsCollected += Number(row.paymentsCollected ?? 0);
        refundsIssued += Number(row.refundsIssued ?? 0);
        if (row.eventType === 'PaymentRecorded') paymentCount = count;
        if (row.eventType === 'InvoiceReturned') returnCount = count;
        return { eventType: row.eventType, count };
      });

      return {
        totalEvents: eventCountsByType.reduce((total, row) => total + row.count, 0),
        eventCountsByType,
        eventCountsByDay,
        revenueSummary: {
          netAmount: paymentsCollected - refundsIssued,
          paymentsCollected,
          refundsIssued,
          paymentCount,
          returnCount,
        },
        revenueByDay,
      };
    });
  }

  private async queryEventCounts(
    manager: EntityManager,
    params: DateRangeParams,
  ): Promise<EventCountRow[]> {
    const qb = manager
      .createQueryBuilder(ReportingEvent, 'e')
      .select(`date_trunc('day', e.occurredAt)`, 'date')
      .addSelect('e.eventType', 'eventType')
      .addSelect('COUNT(*)', 'count')
      .groupBy(`date_trunc('day', e.occurredAt)`)
      .addGroupBy('e.eventType')
      .orderBy('date', 'ASC')
      .addOrderBy('e.eventType', 'ASC');
    this.applyDateRange(qb, params);

    const rows = await qb.getRawMany<{ date: Date; eventType: string; count: string }>();
    return rows.map((row) => ({
      date: row.date.toISOString().slice(0, 10),
      eventType: row.eventType,
      count: Number(row.count),
    }));
  }

  private async queryRevenue(
    manager: EntityManager,
    params: DateRangeParams,
  ): Promise<RevenueRow[]> {
    const qb = manager
      .createQueryBuilder(ReportingEvent, 'e')
      .select(`date_trunc('day', e.occurredAt)`, 'date')
      // PaymentRecorded adds, InvoiceReturned subtracts — one pass, net revenue per day
      // (the old query summed both event types as positive, double-counting deposits and
      // ignoring refunds; reporting P2).
      .addSelect(
        `SUM(CASE WHEN e.eventType = 'PaymentRecorded'
             THEN (e.payload->>'amount')::numeric
             ELSE -((e.payload->>'amount')::numeric) END)`,
        'totalAmount',
      )
      .where('e.eventType IN (:...types)', {
        types: [...REVENUE_POSITIVE_EVENT_TYPES, ...REVENUE_NEGATIVE_EVENT_TYPES],
      })
      .groupBy(`date_trunc('day', e.occurredAt)`)
      .orderBy('date', 'ASC');
    this.applyDateRange(qb, params);

    const rows = await qb.getRawMany<{ date: Date; totalAmount: string | null }>();
    return rows.map((row) => ({
      date: row.date.toISOString().slice(0, 10),
      totalAmount: Number(row.totalAmount ?? 0),
    }));
  }

  private async queryEventTypeTotals(
    manager: EntityManager,
    params: DateRangeParams,
  ): Promise<
    {
      eventType: string;
      count: string;
      paymentsCollected: string;
      refundsIssued: string;
    }[]
  > {
    const qb = manager
      .createQueryBuilder(ReportingEvent, 'e')
      .select('e.eventType', 'eventType')
      .addSelect('COUNT(*)', 'count')
      .addSelect(
        `COALESCE(SUM(CASE WHEN e.eventType = 'PaymentRecorded'
             THEN (e.payload->>'amount')::numeric ELSE 0 END), 0)`,
        'paymentsCollected',
      )
      .addSelect(
        `COALESCE(SUM(CASE WHEN e.eventType = 'InvoiceReturned'
             THEN (e.payload->>'amount')::numeric ELSE 0 END), 0)`,
        'refundsIssued',
      )
      .groupBy('e.eventType')
      .orderBy('COUNT(*)', 'DESC')
      .addOrderBy('e.eventType', 'ASC');
    this.applyDateRange(qb, params);

    return qb.getRawMany();
  }

  private applyDateRange(
    qb: SelectQueryBuilder<ReportingEvent>,
    params: DateRangeParams,
  ): void {
    if (params.from) {
      qb.andWhere('e.occurredAt >= :from', { from: this.rangeBoundary(params.from, false) });
    }
    if (params.to) {
      qb.andWhere('e.occurredAt <= :to', { to: this.rangeBoundary(params.to, true) });
    }
  }

  /**
   * A date-only filter comes from the dashboard's date picker and must cover the whole calendar
   * day. Passing `YYYY-MM-DD` straight to Postgres casts it to midnight, which silently drops
   * events later that day (especially "to today" ranges). Full ISO instants stay untouched.
   */
  private rangeBoundary(value: string, endOfDay: boolean): string {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      return value;
    }
    return `${value}T${endOfDay ? '23:59:59.999' : '00:00:00.000'}Z`;
  }

  private mapEventToExportRow(e: ReportingEvent) {
    return {
      id: e.id,
      occurredAt: e.occurredAt.toISOString(),
      eventType: e.eventType,
      entityId: e.entityId,
      correlationId: e.correlationId ?? '',
      payload: JSON.stringify(e.payload),
    };
  }

  /** Whole-set CSV export (capped at 10000 rows — the cap is what bounds the in-memory
   *  materialization; true response streaming is a larger response-layer feature, per the
   *  findings note) of the events archive matching the filters. */
  async exportEventsCsv(params: ListEventsParams): Promise<string> {
    const { data } = await this.listEvents({ ...params, page: 1, limit: 10000 });
    const columns = ['id', 'occurredAt', 'eventType', 'entityId', 'correlationId', 'payload'];
    return toCsv(data.map((e) => this.mapEventToExportRow(e)), columns);
  }

  /** CSV export of the daily revenue aggregates. */
  async exportRevenueCsv(params: DateRangeParams): Promise<string> {
    const rows = await this.getRevenue(params);
    return toCsv(rows.map((r) => ({ date: r.date, totalAmount: r.totalAmount })), ['date', 'totalAmount']);
  }

  /** Whole-set PDF export (capped at 500 rows to prevent event-loop blocking) of the events archive matching
   *  the filters, via the shared `@hospital/pdf` lib. */
  async exportEventsPdf(params: ListEventsParams): Promise<Buffer> {
    const { data, meta } = await this.listEvents({ ...params, page: 1, limit: 500 });
    return this.pdfService.render(
      buildReportingEventsPdfDocument({
        rows: data.map((e) => this.mapEventToExportRow(e)),
        totalMatching: meta.total,
        eventType: params.eventType,
        from: params.from,
        to: params.to,
      }),
    );
  }

  /** Whole-set Excel export, same 10000-row cap as the CSV sibling (both materialize the full
   *  matching set in memory). */
  async exportEventsExcel(params: ListEventsParams): Promise<Buffer> {
    const { data } = await this.listEvents({ ...params, page: 1, limit: 10000 });
    return this.excelService.renderWorkbook([
      {
        name: 'Events',
        columns: [
          { header: 'ID', key: 'id', width: 36 },
          { header: 'Occurred At', key: 'occurredAt', width: 24 },
          { header: 'Event Type', key: 'eventType', width: 20 },
          { header: 'Entity ID', key: 'entityId', width: 36 },
          { header: 'Correlation ID', key: 'correlationId', width: 36 },
          { header: 'Payload', key: 'payload', width: 50 },
        ],
        rows: data.map((e) => this.mapEventToExportRow(e)),
      },
    ]);
  }

  /** Excel export of the daily revenue aggregates. */
  async exportRevenueExcel(params: DateRangeParams): Promise<Buffer> {
    const rows = await this.getRevenue(params);
    return this.excelService.renderWorkbook([
      {
        name: 'Revenue',
        columns: [
          { header: 'Date', key: 'date', width: 16 },
          { header: 'Total Amount', key: 'totalAmount', width: 18 },
        ],
        rows: rows.map((r) => ({ date: r.date, totalAmount: r.totalAmount })),
      },
    ]);
  }
}
