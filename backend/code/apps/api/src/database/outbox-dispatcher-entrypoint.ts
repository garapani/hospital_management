import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { createDataSource } from './data-source.js';
import { createOutboxDispatchDataSource } from './outbox-dispatch-data-source.js';
import { Tenant } from '../tenants/entities/tenant.entity.js';
import { OutboxEvent } from '../outbox/entities/outbox-event.entity.js';
import { ReportingEvent } from '../reporting/entities/reporting-event.entity.js';
import { AuditRecord, type AuditAction } from '../audit/entities/audit-record.entity.js';
import type { EntityManager } from 'typeorm';

export interface ReportingOutboxPayload {
  eventType: string;
  entityId: string;
  payload: Record<string, unknown>;
  correlationId: string | null;
}

export interface AuditOutboxPayload {
  tableName: string;
  recordId: string;
  action: AuditAction;
  changedByAccountId: string | null;
  correlationId: string | null;
  diff: unknown;
  occurredAt: string;
}

export type OutboxHandler = (manager: EntityManager, payload: unknown) => Promise<void>;

export const OUTBOX_HANDLERS: Readonly<Record<string, OutboxHandler>> = {
  Reporting: async (manager, rawPayload) => {
    const payload = rawPayload as ReportingOutboxPayload;
    const repo = manager.getRepository(ReportingEvent);
    await repo.save(
      repo.create({
        eventType: payload.eventType,
        entityId: payload.entityId,
        payload: payload.payload,
        correlationId: payload.correlationId,
      }),
    );
  },
  Audit: async (manager, rawPayload) => {
    const payload = rawPayload as AuditOutboxPayload;
    const repo = manager.getRepository(AuditRecord);
    await repo.save(
      repo.create({
        tableName: payload.tableName,
        recordId: payload.recordId,
        action: payload.action,
        changedByAccountId: payload.changedByAccountId,
        correlationId: payload.correlationId,
        diff: payload.diff,
        occurredAt: new Date(payload.occurredAt),
      }),
    );
  },
};

const BATCH_SIZE = Number(process.env['OUTBOX_BATCH_SIZE'] ?? 50);
const MAX_ATTEMPTS = Number(process.env['OUTBOX_MAX_ATTEMPTS'] ?? 5);
const POLL_INTERVAL_MS = Number(process.env['OUTBOX_POLL_INTERVAL_MS'] ?? 5000);

/**
 * Materializes one outbox row into its target table, in the SAME transaction as marking the
 * outbox row Processed — so a crash between the two can never leave a row silently stuck as
 * Pending-but-already-materialized (which would double-write on the next pass) or
 * Processed-but-never-materialized.
 */
export async function processRow(dataSource: DataSource, row: OutboxEvent): Promise<boolean> {
  const queryRunner = dataSource.createQueryRunner();
  await queryRunner.connect();
  await queryRunner.startTransaction();
  let failed = false;
  let failedError: unknown;
  let processed = false;
  try {
    // Re-read under a row lock: a second dispatcher instance (not how this ships today — one
    // `outbox-dispatcher` container — but cheap insurance) must never process the same row twice.
    const locked = await queryRunner.manager
      .getRepository(OutboxEvent)
      .findOne({ where: { id: row.id }, lock: { mode: 'pessimistic_write' } });
    if (!locked || locked.status !== 'Pending') {
      await queryRunner.rollbackTransaction();
      return false;
    }

    const handler = OUTBOX_HANDLERS[locked.kind];
    if (!handler) {
      throw new Error(`Unknown outbox event kind: ${locked.kind}`);
    }
    await handler(queryRunner.manager, locked.payload);

    locked.status = 'Processed';
    locked.processedAt = new Date();
    await queryRunner.manager.getRepository(OutboxEvent).save(locked);
    await queryRunner.commitTransaction();
    processed = true;
  } catch (error) {
    failed = true;
    failedError = error;
    try {
      await queryRunner.rollbackTransaction();
    } catch (rollbackError) {
      console.error(
        `outbox-dispatcher: rollback failed for row ${row.id}: ${
          rollbackError instanceof Error ? rollbackError.message : String(rollbackError)
        }`,
      );
    }
  } finally {
    await queryRunner.release();
  }

  if (failed) {
    // Attempt/failure bookkeeping happens on the main pool, after this queryRunner's own
    // connection is released back to it — reusing a connection for a second query before its
    // first one has fully finished releasing is what the "client is already executing a query"
    // warning flags, not just a cosmetic issue: it risks the two queries interleaving on state
    // that isn't actually safe to share.
    const lastError = failedError instanceof Error ? failedError.message : String(failedError);
    const [updatedRows] = (await dataSource.query(
      `UPDATE outbox_events
       SET attempts = attempts + 1,
           "lastError" = $2,
           status = CASE WHEN attempts + 1 >= $3 THEN 'Failed' ELSE 'Pending' END
       WHERE id = $1
       RETURNING attempts`,
      [row.id, lastError, MAX_ATTEMPTS],
    )) as [Array<{ attempts: number }>, number];
    const attempts = updatedRows[0]?.attempts ?? row.attempts + 1;
    console.error(`outbox-dispatcher: row ${row.id} (${row.kind}) failed (attempt ${attempts}): ${lastError}`);
    return false;
  }

  return processed;
}

const tenantDataSources = new Map<string, DataSource>();

async function getOrCreateTenantDataSource(schemaName: string): Promise<DataSource> {
  const existing = tenantDataSources.get(schemaName);
  if (existing?.isInitialized) {
    return existing;
  }
  if (existing) {
    tenantDataSources.delete(schemaName);
  }
  const dataSource = createOutboxDispatchDataSource(schemaName);
  await dataSource.initialize();
  tenantDataSources.set(schemaName, dataSource);
  return dataSource;
}

export async function evictTenantDataSource(schemaName: string): Promise<void> {
  const existing = tenantDataSources.get(schemaName);
  if (!existing) {
    return;
  }
  tenantDataSources.delete(schemaName);
  if (existing.isInitialized) {
    await existing.destroy();
  }
}

export async function destroyAllTenantDataSources(): Promise<void> {
  const entries = Array.from(tenantDataSources.entries());
  tenantDataSources.clear();
  for (const [schemaName, dataSource] of entries) {
    try {
      if (dataSource.isInitialized) {
        await dataSource.destroy();
      }
    } catch (error) {
      console.error(
        `outbox-dispatcher: failed to destroy DataSource for ${schemaName}: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }
}

/** Exported for tests: drains one tenant schema's pending outbox rows synchronously, so a spec
 *  can assert on the materialized reporting_events/audit_records row instead of polling. */
export async function dispatchTenant(schemaName: string): Promise<number> {
  const dataSource = await getOrCreateTenantDataSource(schemaName);
  const [{ current_schema: currentSchema }]: { current_schema: string | null }[] =
    await dataSource.query('SELECT current_schema()');
  if (currentSchema !== schemaName) {
    await evictTenantDataSource(schemaName);
    return 0; // Purged/dropped since the registry snapshot — nothing to do.
  }

  const pending = await dataSource.getRepository(OutboxEvent).find({
    where: { status: 'Pending' },
    order: { createdAt: 'ASC' },
    take: BATCH_SIZE,
  });
  let processedCount = 0;
  for (const row of pending) {
    if (await processRow(dataSource, row)) {
      processedCount += 1;
    }
  }
  return processedCount;
}

export async function dispatchOnce(): Promise<void> {
  const registryDataSource = createDataSource();
  await registryDataSource.initialize();
  let tenants: Tenant[];
  let existingSchemas: Set<string>;
  try {
    tenants = await registryDataSource.getRepository(Tenant).find();
    const schemaRows: { schema_name: string }[] = await registryDataSource.query(
      `SELECT schema_name FROM information_schema.schemata WHERE schema_name LIKE 'tenant\\_%'`,
    );
    existingSchemas = new Set(schemaRows.map((row) => row.schema_name));
  } finally {
    await registryDataSource.destroy();
  }

  const activeSchemas = new Set<string>();
  let totalProcessed = 0;
  for (const tenant of tenants) {
    const schemaName = `tenant_${tenant.hospitalId}`;
    if (tenant.status === 'purged' || !existingSchemas.has(schemaName)) {
      continue;
    }
    activeSchemas.add(schemaName);
    totalProcessed += await dispatchTenant(schemaName);
  }

  for (const cachedSchema of Array.from(tenantDataSources.keys())) {
    if (!activeSchemas.has(cachedSchema)) {
      await evictTenantDataSource(cachedSchema);
    }
  }

  if (totalProcessed > 0) {
    console.log(`outbox-dispatcher: processed ${totalProcessed} outbox row(s) across ${tenants.length} tenant(s).`);
  }
}

async function main(): Promise<void> {
  console.log(`outbox-dispatcher started. Polling every ${POLL_INTERVAL_MS}ms, batch size ${BATCH_SIZE}, max ${MAX_ATTEMPTS} attempts.`);
  let running = true;
  let sleepResolve: (() => void) | null = null;
  let sleepTimer: ReturnType<typeof setTimeout> | null = null;

  const stop = (signal: string) => {
    if (!running) {
      return;
    }
    running = false;
    console.log(`outbox-dispatcher received ${signal}; shutting down gracefully.`);
    if (sleepTimer) {
      clearTimeout(sleepTimer);
      sleepTimer = null;
    }
    sleepResolve?.();
  };

  process.on('SIGINT', () => stop('SIGINT'));
  process.on('SIGTERM', () => stop('SIGTERM'));

  try {
    // Runs forever (this is the container's whole process) — a failure in one poll cycle (e.g. a
    // transient DB connectivity blip while enumerating tenants) is logged and retried next cycle,
    // never crashes the container, matching backup-cron-entrypoint.sh's precedent for a long-running
    // scheduled service.
    while (running) {
      try {
        await dispatchOnce();
      } catch (error) {
        console.error(`outbox-dispatcher: poll cycle failed: ${error instanceof Error ? error.message : String(error)}`);
      }
      if (!running) {
        break;
      }
      await new Promise<void>((resolve) => {
        sleepResolve = resolve;
        sleepTimer = setTimeout(() => {
          sleepResolve = null;
          sleepTimer = null;
          resolve();
        }, POLL_INTERVAL_MS);
      });
    }
  } finally {
    await destroyAllTenantDataSources();
  }
}

if (process.argv[1]?.endsWith('outbox-dispatcher-entrypoint.js') || process.argv[1]?.endsWith('outbox-dispatcher-entrypoint.ts')) {
  main();
}
