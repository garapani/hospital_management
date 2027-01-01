import { MetricsService } from '@hospital/observability';
import { DataSource } from 'typeorm';
import { OperationalMetricsService } from './operational-metrics.service.js';

function metricValue(text: string, name: string): number {
  const line = text
    .split('\n')
    .find((candidate) => candidate.startsWith(`${name} `));
  if (!line) {
    throw new Error(`Missing metric ${name} in:\n${text}`);
  }
  return Number(line.trim().split(/\s+/)[1]);
}

describe('OperationalMetricsService', () => {
  it('sets vaidya_database_up to 0 and outbox collection to 0 when the database query fails', async () => {
    const metricsService = new MetricsService();
    const dataSource = {
      query: jest.fn().mockRejectedValue(new Error('connection refused')),
    } as unknown as DataSource;
    const service = new OperationalMetricsService(metricsService, dataSource);

    await service.collectOnce();

    const text = await metricsService.metricsText();
    expect(metricValue(text, 'vaidya_database_up')).toBe(0);
    expect(metricValue(text, 'vaidya_outbox_collection_up')).toBe(0);
  });

  it('reports database up but outbox collection down when tenant enumeration fails', async () => {
    const metricsService = new MetricsService();
    const query = jest
      .fn()
      .mockResolvedValueOnce([{ '?column?': 1 }])
      .mockRejectedValueOnce(new Error('permission denied'));
    const dataSource = { query } as unknown as DataSource;
    const service = new OperationalMetricsService(metricsService, dataSource);

    await service.collectOnce();

    const text = await metricsService.metricsText();
    expect(metricValue(text, 'vaidya_database_up')).toBe(1);
    expect(metricValue(text, 'vaidya_outbox_collection_up')).toBe(0);
  });

  it('aggregates outbox counts across tenant schemas and skips schemas without an outbox table', async () => {
    const metricsService = new MetricsService();
    const query = jest
      .fn()
      // SELECT 1
      .mockResolvedValueOnce([{ '?column?': 1 }])
      // tenant list
      .mockResolvedValueOnce([{ hospitalId: 'alpha' }, { hospitalId: 'beta' }])
      // alpha has an outbox table
      .mockResolvedValueOnce([{ relation: 'tenant_alpha.outbox_events' }])
      .mockResolvedValueOnce([
        {
          pending: 4,
          retrying: 2,
          failed: 1,
          oldest_pending_age_seconds: 30.5,
        },
      ])
      // beta predates the outbox migration
      .mockResolvedValueOnce([{ relation: null }]);
    const dataSource = { query } as unknown as DataSource;
    const service = new OperationalMetricsService(metricsService, dataSource);

    await service.collectOnce();

    const text = await metricsService.metricsText();
    expect(metricValue(text, 'vaidya_database_up')).toBe(1);
    expect(metricValue(text, 'vaidya_outbox_collection_up')).toBe(1);
    expect(metricValue(text, 'vaidya_outbox_pending_events')).toBe(4);
    expect(metricValue(text, 'vaidya_outbox_retrying_events')).toBe(2);
    expect(metricValue(text, 'vaidya_outbox_failed_events')).toBe(1);
    expect(metricValue(text, 'vaidya_outbox_oldest_pending_age_seconds')).toBe(
      30.5,
    );
  });
});
