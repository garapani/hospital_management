import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { MetricsService } from '@hospital/observability';
import { Gauge } from 'prom-client';
import { DataSource } from 'typeorm';

const DEFAULT_POLL_INTERVAL_MS = 15_000;
const SAFE_SCHEMA_NAME = /^[A-Za-z_][A-Za-z0-9_]*$/;

interface OutboxTotals {
  pending: number;
  retrying: number;
  failed: number;
  oldestPendingAgeSeconds: number;
}

/**
 * Operational gauges that Prometheus alert rules depend on, registered on the same registry that
 * serves `GET /api/metrics` (see libs/observability's MetricsService) — no separate exporter to
 * deploy or secure:
 *
 * - `vaidya_database_up`: 1 when the public-schema DataSource answered `SELECT 1` on the last
 *   check, 0 when it did not. Backs the database-unavailable alert.
 * - `vaidya_outbox_pending_events` / `vaidya_outbox_retrying_events` (Pending with attempts > 0) /
 *   `vaidya_outbox_failed_events` (attempts exhausted) / `vaidya_outbox_oldest_pending_age_seconds`:
 *   summed across every non-purged tenant schema's `outbox_events` table. Backs the outbox
 *   pending/attempt backlog alerts.
 * - `vaidya_outbox_collection_up`: 1 when the last outbox collection pass succeeded, 0 when it
 *   failed (or the database was unreachable), so a broken collector cannot silently look healthy.
 *
 * The values are polled on an unref'd interval so the timer never holds the process open, and
 * is disabled under NODE_ENV=test; integration tests call `collectOnce()` explicitly instead of
 * racing a background timer against shared-database tests.
 */
@Injectable()
export class OperationalMetricsService
  implements OnModuleInit, OnModuleDestroy
{
  private readonly logger = new Logger(OperationalMetricsService.name);
  private readonly databaseUp: Gauge<string>;
  private readonly outboxPending: Gauge<string>;
  private readonly outboxRetrying: Gauge<string>;
  private readonly outboxFailed: Gauge<string>;
  private readonly outboxOldestPendingAge: Gauge<string>;
  private readonly outboxCollectionUp: Gauge<string>;
  private timer: NodeJS.Timeout | null = null;
  private collecting = false;

  constructor(
    metricsService: MetricsService,
    private readonly dataSource: DataSource,
  ) {
    const register = metricsService.getRegistry();
    this.databaseUp = new Gauge({
      name: 'vaidya_database_up',
      help: '1 when the public-schema database answered SELECT 1 on the last check, 0 otherwise.',
      registers: [register],
    });
    this.outboxPending = new Gauge({
      name: 'vaidya_outbox_pending_events',
      help: 'Outbox events in Pending status summed across active tenant schemas.',
      registers: [register],
    });
    this.outboxRetrying = new Gauge({
      name: 'vaidya_outbox_retrying_events',
      help: 'Pending outbox events that already have at least one failed attempt, summed across active tenant schemas.',
      registers: [register],
    });
    this.outboxFailed = new Gauge({
      name: 'vaidya_outbox_failed_events',
      help: 'Outbox events in Failed status (attempts exhausted), summed across active tenant schemas.',
      registers: [register],
    });
    this.outboxOldestPendingAge = new Gauge({
      name: 'vaidya_outbox_oldest_pending_age_seconds',
      help: 'Age in seconds of the oldest Pending outbox event across active tenant schemas.',
      registers: [register],
    });
    this.outboxCollectionUp = new Gauge({
      name: 'vaidya_outbox_collection_up',
      help: '1 when the last outbox metrics collection pass succeeded, 0 otherwise.',
      registers: [register],
    });
  }

  onModuleInit(): void {
    if (process.env['NODE_ENV'] === 'test') {
      return;
    }
    const configured = Number(
      process.env['OPS_METRICS_POLL_INTERVAL_MS'] ?? DEFAULT_POLL_INTERVAL_MS,
    );
    const intervalMs =
      Number.isFinite(configured) && configured > 0
        ? configured
        : DEFAULT_POLL_INTERVAL_MS;
    void this.collectOnce();
    this.timer = setInterval(() => {
      void this.collectOnce();
    }, intervalMs);
    this.timer.unref?.();
  }

  onModuleDestroy(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  /** Exported for integration tests and the periodic timer. Never throws. */
  async collectOnce(): Promise<void> {
    if (this.collecting) {
      return;
    }
    this.collecting = true;
    try {
      let databaseReachable = true;
      try {
        await this.dataSource.query('SELECT 1');
      } catch (error) {
        databaseReachable = false;
        this.logger.warn(
          `Database health check failed: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
      this.databaseUp.set(databaseReachable ? 1 : 0);
      if (!databaseReachable) {
        this.outboxCollectionUp.set(0);
        return;
      }

      try {
        const totals = await this.collectOutboxTotals();
        this.outboxPending.set(totals.pending);
        this.outboxRetrying.set(totals.retrying);
        this.outboxFailed.set(totals.failed);
        this.outboxOldestPendingAge.set(totals.oldestPendingAgeSeconds);
        this.outboxCollectionUp.set(1);
      } catch (error) {
        this.outboxCollectionUp.set(0);
        this.logger.warn(
          `Outbox metrics collection failed: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
    } finally {
      this.collecting = false;
    }
  }

  private async collectOutboxTotals(): Promise<OutboxTotals> {
    // Mirrors the outbox dispatcher's tenant selection (outbox-dispatcher-entrypoint.ts): every
    // registered tenant except purged tombstones. Suspended/archived tenants keep their schema and
    // can still have rows the dispatcher drains, so they are included.
    const tenants: Array<{ hospitalId: string }> = await this.dataSource.query(
      `SELECT "hospitalId" FROM tenants WHERE status <> 'purged' ORDER BY "hospitalId"`,
    );
    const totals: OutboxTotals = {
      pending: 0,
      retrying: 0,
      failed: 0,
      oldestPendingAgeSeconds: 0,
    };
    for (const tenant of tenants) {
      const schema = `tenant_${tenant.hospitalId}`;
      if (!SAFE_SCHEMA_NAME.test(schema)) {
        continue;
      }
      // A tenant schema provisioned before the outbox migration may not have the table yet; skip
      // it instead of letting one old schema break collection for every other tenant.
      const [{ relation }]: Array<{ relation: string | null }> =
        await this.dataSource.query(
          `SELECT to_regclass(format('%I.outbox_events', $1::text))::text AS relation`,
          [schema],
        );
      if (!relation) {
        continue;
      }
      const [row]: Array<{
        pending: number;
        retrying: number;
        failed: number;
        oldest_pending_age_seconds: number;
      }> = await this.dataSource.query(
        `SELECT
           COUNT(*) FILTER (WHERE status = 'Pending')::int AS pending,
           COUNT(*) FILTER (WHERE status = 'Pending' AND attempts > 0)::int AS retrying,
           COUNT(*) FILTER (WHERE status = 'Failed')::int AS failed,
           COALESCE(
             MAX(EXTRACT(EPOCH FROM (now() - "createdAt"))) FILTER (WHERE status = 'Pending'),
             0
           )::float8 AS oldest_pending_age_seconds
         FROM "${schema}".outbox_events`,
      );
      totals.pending += row.pending;
      totals.retrying += row.retrying;
      totals.failed += row.failed;
      totals.oldestPendingAgeSeconds = Math.max(
        totals.oldestPendingAgeSeconds,
        row.oldest_pending_age_seconds,
      );
    }
    return totals;
  }
}
