import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from './app.module.js';
import { OperationalMetricsService } from './operational-metrics.service.js';
import {
  setupTenantTestContext,
  teardownTenantTestContext,
  TenantTestContext,
} from '../testing/tenant-test-context.js';

function metricValue(text: string, name: string): number {
  const line = text
    .split('\n')
    .find((candidate) => candidate.startsWith(`${name} `));
  if (!line) {
    throw new Error(`Missing metric ${name} in:\n${text}`);
  }
  return Number(line.trim().split(/\s+/)[1]);
}

describe('Operational metrics (integration)', () => {
  let app: INestApplication;
  let operationalMetrics: OperationalMetricsService;
  let ctx: TenantTestContext;

  async function scrapeMetrics(): Promise<string> {
    const response = await request(app.getHttpServer()).get('/metrics');
    expect(response.status).toBe(200);
    return response.text;
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
    operationalMetrics = app.get(OperationalMetricsService);
    ctx = await setupTenantTestContext({ namePrefix: 'opsmetrics' });

    await ctx.dataSource.query(
      `INSERT INTO tenants ("hospitalId", "hospitalName", status, "packageCode")
       VALUES ($1, $2, 'active', 'basic')
       ON CONFLICT ("hospitalId") DO NOTHING`,
      [ctx.tenantId, 'operational metrics spec'],
    );
    await ctx.dataSource.query(
      `INSERT INTO "tenant_${ctx.tenantId}".outbox_events (kind, payload, status, attempts)
       VALUES
         ('Audit', '{}'::jsonb, 'Pending', 0),
         ('Audit', '{}'::jsonb, 'Pending', 1),
         ('Audit', '{}'::jsonb, 'Failed', 5)`,
    );
  });

  afterAll(async () => {
    await ctx.dataSource.query(`DELETE FROM tenants WHERE "hospitalId" = $1`, [
      ctx.tenantId,
    ]);
    await teardownTenantTestContext(ctx);
    await app.close();
  });

  it('exposes database reachability and real outbox row counts on /metrics', async () => {
    await operationalMetrics.collectOnce();

    const text = await scrapeMetrics();
    expect(metricValue(text, 'vaidya_database_up')).toBe(1);
    expect(metricValue(text, 'vaidya_outbox_collection_up')).toBe(1);
    // Counts are summed across all active tenants in the shared test database, so assert lower
    // bounds guaranteed by this suite's own provisioned tenant schema.
    expect(
      metricValue(text, 'vaidya_outbox_pending_events'),
    ).toBeGreaterThanOrEqual(2);
    expect(
      metricValue(text, 'vaidya_outbox_retrying_events'),
    ).toBeGreaterThanOrEqual(1);
    expect(
      metricValue(text, 'vaidya_outbox_failed_events'),
    ).toBeGreaterThanOrEqual(1);
    expect(
      metricValue(text, 'vaidya_outbox_oldest_pending_age_seconds'),
    ).toBeGreaterThanOrEqual(0);
  });

  it('reflects newly inserted pending rows in the backlog gauge', async () => {
    await ctx.dataSource.query(
      `INSERT INTO "tenant_${ctx.tenantId}".outbox_events (kind, payload, status, attempts)
       SELECT 'Audit', '{}'::jsonb, 'Pending', 0
       FROM generate_series(1, 120)`,
    );

    await operationalMetrics.collectOnce();

    const text = await scrapeMetrics();
    expect(
      metricValue(text, 'vaidya_outbox_pending_events'),
    ).toBeGreaterThanOrEqual(122);
  });
});
