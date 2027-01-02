# Runbook

This document provides operational instructions for managing, monitoring, and troubleshooting the Hospital Management System Backend.

## 1. Tenant Provisioning Failures
Tenant isolation is managed via Postgres schemas plus a per-tenant `NOLOGIN` Postgres role. When a
new tenant is created via `POST /tenants`, `TenantsService.provisionTenant()` calls
`TenantProvisioningService.provisionTenantSchema()`, which: creates the `tenant_<id>` schema,
creates the `tenant_<id>` role, grants it schema `USAGE` plus `ALTER DEFAULT PRIVILEGES` on future
tables/sequences, runs `TENANT_MIGRATIONS` against that schema, grants the role explicit access to
the tables/sequences the migrations just created, and grants `tenant_<id>` membership to
`hospital_db_user` (so `SET LOCAL ROLE` can switch into it — see `TenantConnectionService`).

### Symptoms
- 500 Internal Server Errors when a specific tenant tries to log in or use the API.
- Logs indicating: `relation "orders" does not exist` or `schema "tenant_<id>" does not exist`.
- `permission denied for schema tenant_<id>` — the role/grant half of provisioning didn't complete.

### Resolution
1. Verify if the tenant schema was actually created in the DB:
   ```sql
   SELECT schema_name FROM information_schema.schemata WHERE schema_name = 'tenant_XYZ';
   ```
2. Verify the role exists and has the expected grants:
   ```sql
   SELECT rolname FROM pg_roles WHERE rolname = 'tenant_XYZ';
   SELECT * FROM information_schema.role_table_grants WHERE table_schema = 'tenant_XYZ';
   ```
3. If schema, role, or grants are missing or incomplete, provisioning failed midway —
   `provisionTenantSchema()` is not currently retried/resumed automatically (see the code comment
   on `TenantsService.provisionTenant()`). Check the API logs for the failing step, then either
   manually complete the missing piece (schema/role/grants/migrations) or drop the schema and role
   and re-provision the tenant from scratch.

### Deploying a new tenant migration
Adding a file to `TENANT_MIGRATIONS` only changes what a *newly* provisioned tenant gets — it does
not reach any tenant schema that already exists. **After deploying a tenant migration, run
`pnpm exec nx run api:migrate-tenants` (or, in prod, `docker compose -f docker-compose.prod.yml run
--rm migrate`, which runs `migrate.ts` then `migrate-tenants.ts`) against every environment that
has existing tenant data — dev, staging, and prod each need their own run.** Forgetting this step is
silent: the app boots fine and only fails per-query, per-tenant, at the point something touches the
missing column/table. This exact gap shipped on 2026-08-23 (migration 0057 added
`accounts.patientId`, `migrate-tenants` was never re-run against the already-provisioned `demo`,
`demo1`, and `__platform` schemas) and took down login everywhere, because
`AuthService.login`'s anti-enumeration catch folded the underlying `column Account.patientId does
not exist` error into a generic "Invalid username or password" 401. The
`migrate-tenants-backfill.integration-spec.ts` gate (`apps/api/src/database/`) exists to catch a
regression in the backfill mechanism itself in CI, but it cannot force the deploy-time command to
actually be run — treat this as a mandatory manual step in the deploy checklist, not optional.

#### `api:migrate` vs `api:migrate-tenants` — don't mix them up

`api:migrate` runs only `PLATFORM_MIGRATIONS` (the shared `public`-schema RBAC and tenant-registry
tables). Tenant-scoped migrations such as `0105`–`0107` are **never** applied by `api:migrate`;
`api:migrate-tenants` is the only command that reaches already-provisioned tenant schemas (and
`TenantProvisioningService` covers newly provisioned tenants). `api:migrate-tenants` walks every
row in the `tenants` registry, skips `status='purged'` tombstones and any row with no live
`tenant_<hospitalId>` schema, and is safe to re-run: TypeORM's per-schema migration tracking means
a second run applies nothing. The runner prints only the processed count and the skipped-ID list;
derive the processed tenant IDs from the registry/SQL, record both the processed and skipped
lists, and SQL-verify the migration rows and tables in every processed schema — don't trust only
the count. (Its "applied pending migrations across N tenant schema(s)" line prints even when
nothing was pending, so it means "walked/processed", not "changed".)

#### Phase 7.2 rollout evidence (2026-12-31, migrations 0105–0107)

Applied against the local dev database (`localhost:5435`, `hospital_db_user` / `hospital_db`) with:

```bash
DB_HOST=localhost DB_PORT=5435 DB_USERNAME=hospital_db_user \
DB_PASSWORD=hospital_db_password DB_DATABASE=hospital_db \
  pnpm exec nx run api:migrate-tenants
# migrate-tenants: applied pending migrations across 2 tenant schema(s).
# migrate-tenants: skipped 92 tenant(s) with no live schema: [92 purged test_* tombstones]
```

- **Processed (2):** `tenant___platform`, `tenant_demo`.
- **Skipped (92):** purged test tombstones (`test_auth_purge_cp_*` / `test_auth_purge_login_*`,
  no live schema). A second run reported the same 2 processed / 92 skipped and left each processed
  schema at 13 migration rows (3 of them `0105`–`0107`) with `doctor_schedules`, `doctor_leaves`,
  `hsn_sac_tax_rates`, and `patient_consents` present and granted to the tenant's own role.
- **Row backfill: none.** `0105`–`0107` are `CREATE TABLE`-only — no existing row is rewritten and
  the new tables start empty (pinned by the `0104`→head test in
  `apps/api/src/database/migrate-tenants-backfill.integration-spec.ts`). Existing rows, e.g.
  patients, are untouched. `0107` deliberately creates no default consent rows: absence of a row
  is not consent.
- **Fresh provisioning:** `tenant-provisioning.service.integration-spec.ts` asserts all four new
  tables, their key constraints/FKs and indexes, and that the tenant role can insert/select across
  all four after a fresh `provisionTenantSchema()`.
- **Demo/seed coverage:** `api:seed-demo-data` ensures HSN/SAC rates (catalog, per code), the demo
  doctor's schedules/leaves (per natural key), and DPDP consents for demo patients (onboarding
  patients by phone, or the first 3 active patients on an already-seeded tenant), without
  overwriting existing rows. Runs against the already-seeded dev demo tenant left the final state
  at 26 patients, 6 schedules, 2 leaves, 4 tax rates, and 9 consent rows, with repeat runs creating
  nothing. (The saved 2026-12-31 run-1 log predates the consent wiring; the final code calls
  consent seeding in both the fresh and already-seeded branches, so a clean first run should
  produce the same final state — re-capture a clean first-run log at the next drill.)
  **Never point `api:seed-demo-data` at a real tenant.** Its consent fallback writes synthetic
  DPDP decisions (Registration/Treatment granted, Marketing possibly true) for the first three
  active patients in the target tenant; it targets the demo tenant and refuses the platform
  tenant, but `MASTER_ADMIN_TENANT_ID` can redirect it. Treat it as a demo-only tool.

#### Phase 8.1 GST governance rollout

See Development-Standards §149 for the model and migration details. Upgrade order:
`api:migrate` (0108 creates the platform template library/version/audit tables), then
`api:migrate-tenants` (0109 adds tenant overrides and renames the legacy tenant rate table), then
**`api:seed-rbac`** — the new `billing.gst-catalog.manage` and `billing.gst-override.manage`
permissions are seed rows, not migrations, so without this step every role gets 403 on the new
write routes — then deploy/restart the API. The template library starts empty; existing tenant
rates are preserved in each tenant's catalog. Rollback is documented in §149; take a dump first, and note
that tenant rollback (0109 → 0107 → 0106 → 0105) and platform rollback (0108) are separate.

**Phase 8.9 revision (2027-01-02):** no schema migration and no `api:seed-rbac` rerun are needed —
the template-library tables and both permission keys are unchanged from 8.1. (The two GST
permission *descriptions* in `seed-rbac-catalog.ts` were reworded; existing DB descriptions stay
stale until the next `api:seed-rbac`, with no functional effect.) After deploying the new API and
frontend, invoice resolution reads only the tenant's own catalog and the platform
catalog is an optional template library that tenants explicitly import from
(`GET /billing/hsn-sac-rates/templates`, `POST /billing/hsn-sac-rates/templates/import`). Existing
tenant rates are already tenant-schema rows, so no data migration or backfill is required.
**Rollout warning:** a tenant that previously relied on the platform-global rate without a
tenant catalog entry for that code will now fall back to `billing_settings.defaultTaxPercent`
until it imports the template code (or adds its own entry). Tell tenants to review/import the
template library as part of the rollout; invoice lines already created keep their snapshots.

#### Rolling back additive tenant migrations (0105–0110)

There is no `nx run api:rollback-tenants` target. Roll back one tenant schema with TypeORM's
`undoLastMigration()` against a DataSource scoped to that schema (the same
`createTenantMigrationDataSource(schemaName)` helper `migrate-tenants.ts` uses, in a one-off
script), which runs the last migration's `down()` and removes its `migrations` row:

```ts
const ds = createTenantMigrationDataSource('tenant_<hospitalId>');
await ds.initialize();
await ds.undoLastMigration(); // 0110 → drop consent notice columns + DataSharing rows
await ds.undoLastMigration(); // 0109 → drop overrides, rename legacy table back
await ds.undoLastMigration(); // 0107 → DROP TABLE patient_consents
await ds.undoLastMigration(); // 0106 → DROP TABLE hsn_sac_tax_rates
await ds.undoLastMigration(); // 0105 → DROP TABLE doctor_leaves, doctor_schedules
await ds.destroy();
```

Rollback is per tenant schema; repeat for every affected schema, or rehearse in a fresh throwaway
schema first. The integration spec
`apps/api/src/database/migrations-0105-0107-rollback.integration-spec.ts` exercises the
0110 → 0109 → 0107 → 0106 → 0105 sequence in a scratch schema and asserts each table and migration
row disappears, then re-applies with `runMigrations({ transaction: 'each' })` and checks the
tables return. (0108 and 0111 are platform migrations, rolled back separately with a
platform-scoped DataSource; see Development-Standards §149/§151.) Re-run the drill with:

```bash
DB_HOST=localhost DB_PORT=5435 DB_USERNAME=hospital_db_user \
DB_PASSWORD=hospital_db_password DB_DATABASE=hospital_db \
  pnpm exec nx run api:test --skip-nx-cache \
  --testPathPatterns="src/database/migrations-0105-0107-rollback"
```

**Data-loss limits:** 0110 `down()` deletes `DataSharing` consent rows and drops the notice
attribution columns (other consent purposes survive); 0109 `down()` drops override
entries/versions created after the migration but renames `hsn_sac_tax_rates_legacy` back to
`hsn_sac_tax_rates`, preserving its pre-0109 rows; 0107/0106/0105 `down()` are `DROP TABLE` and
destroy `patient_consents`, the (legacy) `hsn_sac_tax_rates` table, and
`doctor_leaves`/`doctor_schedules`. All of that is recoverable only from a backup or PITR (see
"Restoring from Backup"). Other tables such as `patients` survive; the `patient_consents` foreign
key drops with its table. Before rolling back an environment with real data: take a `pg_dump` of
the schema (or confirm the nightly backup is current), stop writers / put the app in maintenance,
and accept that consent evidence and schedule data captured since the last backup will be lost.
Roll back only while the deployed app no longer references the removed tables — otherwise keep
them and fix forward.

## 2. Event Archiver and Audit Logs Missing
We use asynchronous TypeORM `EntitySubscriberInterface` hooks (`AuditSubscriber`/
`ReportingSubscriber`) plus a transactional outbox to capture Audit Logs and Reporting Events
without either blocking the core business transaction or silently orphaning a record if that
transaction later rolls back — see Development-Standards.md §140 for the full design and the two
generations of bug this replaced.

### How persistence actually happens (two hops, not one)

1. **Write**: `AuditSubscriber`/`ReportingSubscriber`'s `afterInsert`/`afterUpdate`/`afterRemove`
   hooks call `PersistingAuditEventPublisher`/`PersistingReportingEventPublisher.publish()`
   synchronously with the `EntityManager` TypeORM's subscriber API hands them (`event.manager`) —
   the publisher writes a row to `outbox_events` (tenant-scoped) on that SAME manager, so it commits
   or rolls back exactly with the business write that triggered it. `PersistingAuditEventPublisher`
   additionally checks `current_schema()` first and skips (logs a warning, does not write) for a
   platform-level entity save (main/`public`-schema manager, e.g. `Tenant`/`Subscription`/
   `Package`) — not yet supported, a known gap, not a bug.
2. **Materialize**: a separate `outbox-dispatcher` process (own container in
   `docker-compose.prod.yml`, own DB connection) polls every `OUTBOX_POLL_INTERVAL_MS` (default
   5s), drains `Pending` `outbox_events` rows per tenant schema, and writes the corresponding
   `audit_records`/`reporting_events` row — fully decoupled from any business transaction by then.

### Symptoms
- Actions occur, but no records appear in `outbox_events` at all → step 1 (the write) never ran or
  was skipped; see below.
- A row sits in `outbox_events` with `status = 'Pending'` far longer than the poll interval, or
  `status = 'Failed'` → step 2 (the dispatcher) isn't running, or is failing to materialize that
  row — see `Deployment-Guide.md` §9's troubleshooting section (query, retry, and
  `docker compose ps outbox-dispatcher` check).
- No records in `outbox_events` for a platform-level entity (`Tenant`, `Subscription`, `Package`,
  ...) → expected, not a bug. Check application logs for
  `[PersistingAuditEventPublisher] Skipped audit event for .../... : current schema "public" is not
  a tenant schema` to confirm that's what happened, rather than assuming something's broken.
- In test environments: "Jest did not exit one second after the test run has completed."

### Resolution
1. **Check `outbox_events` first, not `audit_records`/`reporting_events` directly** — a record that
   looks "missing" is very often just still `Pending`, waiting on the next dispatcher poll (default
   5s lag is expected, not a bug — see Development-Standards.md §140's "Product-visible
   consequence").
2. **Check logs for publisher errors**: the tenant-scoped write itself is deliberately NOT wrapped
   in a try/catch (a failure there is meant to roll back the business transaction, not vanish
   silently) — so a genuine failure at step 1 surfaces as a request-level 500, not a quiet log line.
   A quiet `[PersistingAuditEventPublisher] Skipped ...` log line is the one *expected*, non-error
   skip (platform-level entity, see Symptoms above).
3. **Check the dispatcher's own logs/exit status** for step 2 failures:
   `docker compose -f docker-compose.prod.yml logs outbox-dispatcher`, or in test environments,
   console output prefixed `outbox-dispatcher:`.

## 3. Dealing with Test Flakiness (inTenant utility)
`inTenant()` (from `apps/api/src/testing/tenant-test-context.ts`) is **not** a rolled-back
transaction wrapper — it runs the callback inside `TenantContextService.run({ tenantId, ... }, work)`,
which just sets `AsyncLocalStorage` context for the duration of `work`. Each test's schema/role is
created for real by `TenantProvisioningService` in `setupTenantTestContext()` and dropped in
`teardownTenantTestContext()`; there is no per-test rollback.

### Symptoms
- `relation "..." does not exist` from a test that expects an earlier test's data — usually a
  missing/wrong `namePrefix` causing two tests to collide on the same tenant id, or a schema/role
  that a prior crashed run left behind (both `setupTenantTestContext`/`provisionTenant` handle the
  latter by dropping any existing schema/role before provisioning).
- `role "tenant_<id>" already exists` / `schema "tenant_<id>" already exists` on a suite rerun — a
  prior run's `afterAll` didn't drop the schema/role (check the spec's `afterAll` does
  `DROP SCHEMA ... CASCADE` + `DROP ROLE` for every tenant id it created, not just
  `teardownTenantTestContext(ctx)` for the primary one — several specs create additional tenants
  directly and need their own cleanup).

### Resolution
- Confirm the failing spec's `afterAll` cleans up every tenant schema/role it created, including
  ones constructed via `ctx.createTenant()` or a directly-instantiated `TenantsService`/
  `TenantProvisioningService`, not just the one `setupTenantTestContext()` returns.
- If asserting on `outbox_events`, remember that write happens inside the same transaction as the
  triggering action (see Section 2) — no need to wait for anything. If asserting on
  `audit_records`/`reporting_events` directly, that row only exists after the outbox dispatcher has
  drained it — call `dispatchTenant('tenant_<id>')` (exported from
  `database/outbox-dispatcher-entrypoint.ts`) to drain synchronously in a test rather than polling
  or sleeping; see `persisting-audit-event-publisher.integration-spec.ts`/
  `persisting-reporting-event-publisher.integration-spec.ts` for the pattern.

## 4. Resetting the Environment
If your local development database gets corrupted:
```bash
docker-compose -f docker-compose.dev.yml down -v
docker-compose -f docker-compose.dev.yml up -d
npx nx serve api
```
This drops the volume and restarts Postgres with a clean slate.

## 5. Restoring from Backup

Backups are nightly `pg_dump -Fc` files produced either by the `backup` compose service or by
`scripts/backup-db.sh` on a host cron entry (see `Deployment-Guide.md` "Backup Configuration" for
both — same dump format, same restore steps either way), uploaded to the configured S3 bucket. **Default
RPO: up to 24 hours of data loss** on the nightly-dump path alone. Continuous WAL archiving
narrows this to minutes when enabled — see "Continuous WAL Archiving / Point-in-Time Recovery"
below; it is **opt-in, not yet turned on in any deployed environment**, so treat 24h as the actual
RPO until it's enabled and drilled at least once.

### Full-database restore

```bash
aws s3 cp s3://$S3_BUCKET/$S3_PREFIX/<filename>.dump.gz ./restore.dump.gz
gunzip ./restore.dump.gz
docker compose -f docker-compose.prod.yml exec -T postgres \
  pg_restore -U hospital_db_user -d hospital_db --clean --if-exists < ./restore.dump
```
(Substitute `docker-compose.dev.yml`/`api-postgres` if rehearsing this against a local dev stack
instead of the actual production host.)
`--clean --if-exists` drops existing objects before recreating them, so this is safe to run
against a database that already has stale or corrupt data in it.

### Per-tenant schema restore

Restores exactly one tenant's schema without touching any other tenant or the platform's `public`
schema:
```bash
docker compose -f docker-compose.prod.yml exec -T postgres \
  pg_restore -U hospital_db_user -d hospital_db --schema=tenant_<hospitalId> --clean --if-exists < ./restore.dump
```

### Monthly restore-drill procedure

Once a month, prove a real backup actually restores:
Runs against the actual production Postgres instance — the whole point is proving a real
production backup restores cleanly on the real production Postgres version/config, not a
same-shaped dev one. It's still safe: everything below targets a throwaway `restore_drill_scratch`
database, never the live `hospital_db`. (Substitute `docker-compose.dev.yml`/`api-postgres` if
rehearsing this against a local dev stack instead.)

1. Restore the latest dump into a scratch database:
   ```bash
   docker compose -f docker-compose.prod.yml exec -T postgres createdb -U hospital_db_user restore_drill_scratch
   docker compose -f docker-compose.prod.yml exec -T postgres \
     pg_restore -U hospital_db_user -d restore_drill_scratch --clean --if-exists < ./restore.dump
   ```
2. Run smoke queries confirming non-zero row counts on both a platform table and at least one
   tenant schema:
   ```bash
   docker compose -f docker-compose.prod.yml exec -T postgres \
     psql -U hospital_db_user -d restore_drill_scratch -c "SELECT count(*) FROM public.tenants;"
   docker compose -f docker-compose.prod.yml exec -T postgres \
     psql -U hospital_db_user -d restore_drill_scratch -c "SELECT count(*) FROM tenant_<any-known-tenant-id>.patients;"
   ```
3. Drop the scratch database:
   ```bash
   docker compose -f docker-compose.prod.yml exec -T postgres dropdb -U hospital_db_user restore_drill_scratch
   ```
4. Log the result below.

**Drill log:**

| Date | Dump used (filename/date) | Result | Notes |
|---|---|---|---|
| 2026-12-31 | `hospital_db_20261231_153932.dump.gz` (181 KB, sha256 `2a20e461…d30422`) | **PASS (local dev stack)** | Backup → scratch restore matched source: 96 tenants; demo 26 patients / 6 schedules / 2 leaves / 4 rates / 9 consents / 13 migration rows; 0107 migration-recovery re-apply also verified; scratch DB dropped afterwards. A production-Postgres drill is still due per the monthly procedure. |

#### Phase 7.4 operational-confidence evidence (2026-12-31, local dev stack)

- **Backup:** ran `scripts/backup-db.sh` with the dev-compose overrides
  (`COMPOSE_FILE=docker-compose.dev.yml POSTGRES_SERVICE=api-postgres BACKUP_DIR=/tmp/hospital-drills/backup`);
  it dumped, validated (`pg_restore --list`), compressed, and pruned successfully. The dump is
  `hospital_db_20261231_153932.dump.gz`, 181 KB, sha256
  `2a20e461fd747866986163538270e606dc6e0338b85f09453dd4117b28d30422`.
- **Restore:** created scratch database `restore_drill_20261231_2109` on the same Postgres, ran
  `pg_restore --no-owner --no-privileges` from the dump, and compared row counts with the source
  (`hospital_db`): both had 96 tenants, demo 26 patients, 6 doctor schedules, 2 doctor leaves,
  4 HSN/SAC rates, 9 patient consents, and 13 migration rows in each of `tenant_demo` and
  `tenant___platform`. Scratch database dropped after the drill.
- **Migration recovery:** in the restored scratch database dropped
  `tenant_demo.patient_consents` and deleted its `0107` migration row, then ran
  `api:migrate-tenants` against the scratch DB: it processed the 2 live schemas and recreated the
  table + migration row (table empty, as expected for a create-table-only migration). This proves
  the recovery path; the `0107` row count went 0→1 and `to_regclass` resolved again.
- **Production builds:** `api:build` exit 0 (`apps/api/dist/main.js`),
  `staff-console:build` exit 0 (`dist/apps/staff-console/browser/index.html`).
- **Built-artifact smoke:** started `apps/api/dist/main.js` with `NODE_ENV=production`, `PORT=3100`
  and the restored scratch DB; `GET /api/health/ready` → 200
  `{"status":"ok","database":"up"}`, `GET /api/health` → 200, and a tenant query
  (`GET /api/branding` with `x-tenant-id: demo`) → 200. Logs were structured Pino JSON with
  correlation IDs. Served the built frontend with `python3 -m http.server` and fetched `/` → 200.
- **Outbox worker:** ran the dispatcher entrypoint against scratch with a 60 s poll interval;
  it logged `processed 50 outbox row(s) across 96 tenant(s)`, pending `tenant_demo.outbox_events`
  fell 556 → 506, then it handled SIGTERM gracefully. (This was a first batch, not a full drain.
  The "96 tenant(s)" denominator is the registry row count — mostly purged tombstones; only the
  live schemas are actually processed.)
- **Health probes added:** `GET /api/health` (liveness, no dependencies) and
  `GET /api/health/ready` (public-DataSource `SELECT 1`), both public exact routes in
  `UNAUTHENTICATED_ROUTES` and `@SkipThrottle()`; pinned by `health.integration-spec.ts` and the
  unauthenticated-routes spec. See Development-Standards §148.
- **Alerts:** at the time of the 7.4 drill `deploy/` had Prometheus scrape config + Grafana
  dashboards/provisioning but **no alert rules or alerting provisioning** (recorded as
  pending-tasks 7.9). **Resolved (2027-01-01, item 7.9):** alert rules, Alertmanager webhook
  routing, backup heartbeat metrics, and a firing/resolution drill are now in place — see §10.
- **Dev-only MinIO interim:** `docker-compose.dev.yml` now points at the digest-pinned
  `dappros/minio` mirror used by CI (the upstream image is unpullable); `docker-compose.prod.yml`
  is deliberately unchanged pending the Tech Lead's 7.6 decision.
- **Caveat:** these drills ran against the local dev Postgres/compose, not production Postgres;
  the monthly production restore drill in this Runbook is still the required production check.

### Continuous WAL Archiving / Point-in-Time Recovery (PITR)

**Status: documented procedure, opt-in — not enabled in any deployed environment today.**
Nightly `pg_dump` alone caps RPO at 24h; enabling WAL archiving lets you replay every committed
transaction up to (or just before) the moment of failure instead of losing up to a day of data.
This is additive to the nightly dumps, not a replacement — the dumps remain the PITR base backup's
fallback if the WAL archive itself is lost or corrupted.

**Enabling archiving** (both `docker-compose.dev.yml`'s `api-postgres` and
`docker-compose.prod.yml`'s `postgres` run `postgres:16`/`postgres:16-alpine` with a bind-mounted
data volume — add a second bind mount for the archive directory):

1. Add an archive volume to the Postgres service, e.g. `- ./.data/wal-archive:/wal-archive` (dev)
   or a dedicated volume in prod.
2. Set these in `postgresql.conf` (or via `command:`/a mounted `postgresql.conf` override —
   whichever the compose file already uses for Postgres config; there is none today, so this is a
   net-new mount):
   ```
   wal_level = replica
   archive_mode = on
   archive_command = 'test ! -f /wal-archive/%f && cp %p /wal-archive/%f'
   archive_timeout = 300
   ```
   `archive_timeout = 300` forces a WAL segment switch at least every 5 minutes even under low
   write volume, bounding RPO to ~5 minutes instead of depending entirely on segment fill rate.
3. Restart the Postgres container so the config takes effect (`archive_mode` requires a restart,
   not just a reload).
4. Take a fresh base backup once archiving is confirmed running (check `archive_command` is
   succeeding — no `.ready` files piling up in `pg_wal/archive_status/` inside the container):
   ```bash
   docker compose -f docker-compose.prod.yml exec postgres \
     pg_basebackup -U hospital_db_user -D /wal-archive/base/$(date +%Y%m%d) -Fp -Xs -P
   ```
   (Substitute `docker-compose.dev.yml`/`api-postgres` when exercising this against a local dev
   stack instead of the actual production host.)
5. Periodically ship `/wal-archive` offsite (same S3 target `backup-db.sh` already uploads to,
   under its own `S3_PREFIX` e.g. `wal-archive`) — a local-only archive volume defeats the purpose
   if the host itself is lost (see "Hardware Failure Recovery" below).

**Restoring to a point in time:**

1. Restore the most recent base backup's data directory into a fresh Postgres data volume.
2. Drop a `recovery.signal` file (empty file, PG16+) into that data directory — its mere presence
   is what puts Postgres into recovery mode; there is no separate `recovery.conf` in PG12+.
3. Set in `postgresql.conf` (or `postgresql.auto.conf`) on the restored instance:
   ```
   restore_command = 'cp /wal-archive/%f %p'
   recovery_target_time = '2026-08-25 14:30:00+00'
   ```
   Omit `recovery_target_time` to replay every archived WAL segment (recover to the latest
   available point); set it to stop replay at a specific timestamp — e.g. just before a bad
   migration or an accidental mass-delete.
4. Start Postgres. It replays WAL from `restore_command` until it reaches `recovery_target_time`
   (or runs out of WAL), then promotes to a normal read-write instance and renames
   `recovery.signal` away automatically.
5. Run the same restore-drill smoke queries from "Monthly restore-drill procedure" above to confirm
   data is present and consistent before treating the instance as authoritative.

**Not yet done:** this procedure has not been exercised end-to-end against a real deployment —
treat it as a documented starting point, not a validated runbook, until it's been drilled at least
once the way the nightly-dump restore already is.

#### WAL/PITR restore drill checklist

Run quarterly (and before relying on PITR as the stated RPO) on an isolated scratch instance or
throwaway volume — never overwrite the live `hospital_db` data directory:

- [ ] Confirm `archive_mode = on`, `wal_level = replica`, and `archive_timeout` are active on the
  source Postgres instance (`SHOW archive_mode; SHOW wal_level; SHOW archive_timeout;`).
- [ ] Verify no `.ready` files are backing up under `pg_wal/archive_status/` and the latest WAL
  segments are present in offsite S3 (`wal-archive/` prefix).
- [ ] Record a canary timestamp and row marker in a test tenant schema (`SELECT now();`).
- [ ] Restore the latest `pg_basebackup` into an isolated data directory, add `recovery.signal`,
  configure `restore_command` and `recovery_target_time` (just before or after the canary marker),
  and start the scratch Postgres container.
- [ ] Confirm Postgres replays WAL cleanly, reaches `recovery_target_time`, removes/renames
  `recovery.signal`, and promotes to read-write.
- [ ] Run smoke queries confirming `public.tenants`, at least one `tenant_<id>.patients` table,
  and the canary marker match the expected target timestamp.
- [ ] Record total wall-clock elapsed time (measured RTO), target vs. actual timestamp (measured
  RPO), operator, and any issues in the drill log above, then tear down the scratch instance.

## 6. Hardware Failure Recovery

Scope: the **Hostinger VPS** hosting path. `PRD.md` §12 open question #1 (self-owned server vs.
VPS) is still unresolved — this runbook covers what's actually deployed today. If the self-owned
direction is finalized later, this section needs a follow-up rewrite, not a patch.

**Target RTO: ~4 hours.**

### Recovery steps

1. Provision a replacement: either restore from a recent Hostinger-level VPS snapshot if one
   exists and is fresh enough, or provision a new VPS instance from scratch.
2. Install Docker + Docker Compose on the new instance.
3. Clone the repo (`new_hospital`) and check out the commit currently running in production (tag
   or note this as part of your deploy process — not yet formalized; see `pending-tasks.md`'s
   tracked production-infra gap).
4. Bring up the compose stack: `docker compose -f docker-compose.prod.yml up -d`.
5. Pull the latest dump from S3 and restore it (see "Restoring from Backup" above) — accept the
   RPO stated there (up to 24h of data since the last nightly backup).
6. Run the restore-drill smoke queries above against the now-live database to confirm the restore
   is good before cutting traffic over.
7. Cut DNS over: update the A record for the production hostname to the new VPS's IP. TTL and the
   specific DNS provider/registrar are host-specific — fill in against whatever is actually in use
   once that's decided (not yet documented anywhere in this repo).
8. Monitor error logs/health after cutover for any residual issues.

### Self-owned-server variant

Scope: if `PRD.md` §12 open question #1 resolves toward a **self-owned server** (colo/on-prem)
instead of a VPS. The steps above assume a VPS provider that can snapshot or reprovision an
instance in minutes; none of that exists for physical hardware, so the procedure differs in the
ways that matter for RTO:

1. **No provider-level snapshot/reprovision step.** Step 1 above ("restore from a VPS snapshot or
   provision a new VPS instance") is replaced by either: swapping in cold-spare hardware already
   racked and powered (if one is kept on hand) or physically sourcing/installing replacement
   hardware — the latter can take from hours to days depending on parts availability, and blows
   through the ~4h RTO target the VPS path assumes. **A cold spare (or a documented decision to
   accept a longer RTO) is a prerequisite for self-owned hosting to hit any RTO target at all** —
   this is not optional infrastructure, it's the load-bearing assumption behind step 1.
2. **Network/power are now your dependency, not the provider's.** Confirm whether the failure is
   the server itself vs. upstream power/network/cooling at the facility before starting hardware
   recovery — a self-owned box has no automatic failover to a different physical location the way
   a VPS provider's infrastructure might.
3. **OS + Docker install is no longer a provider base image.** Step 2 ("Install Docker + Docker
   Compose on the new instance") now also needs a documented base-OS provisioning step (which
   distro/version, disk partitioning, network config) — none of this is captured yet because no
   self-owned server exists today. Treat this as the first thing to document once hardware is
   actually chosen, not something this runbook can specify in the abstract.
4. **DNS cutover (step 7) is unchanged** — it's provider-agnostic either way.
5. **Steps 3–6 (clone repo, bring up compose stack, restore backup, run smoke queries) are
   unchanged** from the VPS path once the replacement hardware is up and reachable.

This subsection is a placeholder for the operational differences, not a complete self-owned
runbook — it cannot be made complete until the self-owned-vs-VPS decision in `PRD.md` §12 is
actually made and real hardware/facility details exist to document against.

### Owner and escalation

_(Placeholder — fill in the actual on-call owner/escalation contact for this procedure. Not
something this runbook can supply on its own. Explicitly deferred as of 2026-08-25 — asked, human
chose to leave it open rather than name someone yet.)_

## 7. Object Storage Backup Policy

**Status: documented policy only — no implementing script yet.** There is currently no domain
module writing real objects to MinIO (see `Development-Standards.md` §13), so there is nothing to
back up today. This section exists so the policy doesn't have to be invented later under time
pressure once a real writer (e.g. DICOM in Phase 2, reporting exports in Phase 6) lands.

**Policy, once a real writer exists:**

1. Enable bucket versioning on the shared `hospital-objects` bucket (`mc version enable`), so an
   overwritten or deleted object stays recoverable.
2. Run a periodic `mc mirror` job from the `hospital-objects` bucket to the same offsite
   S3-compatible target `scripts/backup-db.sh` already uploads Postgres dumps to (`S3_BUCKET`/
   `S3_PREFIX` env vars, see `Deployment-Guide.md` "Backup Configuration") — a separate
   `S3_PREFIX` (e.g. `object-storage-backups`) keeps it from colliding with the Postgres dump
   prefix in the same bucket.
3. Apply the same 30-day retention lifecycle rule used for Postgres backups (`Deployment-Guide.md`
   §"Configure a bucket lifecycle rule expiring objects... after 30 days").

**Not yet decided:** cron schedule and frequency for the mirror job — likely nightly, alongside
`backup-db.sh`, but not fixed until real object volume exists to size it against.

## 8. DPDP Act 2023 Breach Notification & Incident Response

Scope: personal data and PHI processed by this platform under India's Digital Personal Data
Protection (DPDP) Act, 2023 (and applicable rules once notified). **Status: operational
checklist — legal counsel must confirm final statutory notification timelines and wording.
Named breach contacts are tenant-configured (Incident Commander / DPO / Legal) in the tenant
schema through the privacy API; see Contacts below.**

Breach contacts are stored per tenant in `breach_contacts` (migration `0114`) — one named contact
per role, with name and at least one of email/phone. Read the current contacts with
`GET /privacy/breach-contacts` (`privacy.read`); configure or replace one with
`PUT /privacy/breach-contacts/:role` (`privacy.manage`, roles `IncidentCommander`, `DPO`,
`Legal`). Changes are captured in the tenant audit trail. These contacts are operational owners
for this runbook, not a substitute for the platform's own legal escalation path; the 8.8 UI is
still pending, so configure them through the API before go-live. Also note that
`POST /privacy/retention-policies/evaluate` is a dry-run/flagging check only — there is no
automatic deletion or breach-detection/notification automation in this release.

### 1. Detection & triage (first 1 hour)
- Classify the incident: unauthorized access, cross-tenant exposure, credential compromise,
  ransomware/availability loss, or accidental disclosure.
- Identify affected tenant(s) (`hospitalId`), data categories (patient demographics, clinical
  records, billing/insurance data, staff accounts), and approximate record count.
- Freeze the blast radius immediately:
  - Revoke compromised credentials / deactivate affected staff accounts (or suspend/lock the
    affected tenant if compromise is tenant-wide).
  - Rotate `JWT_SECRET` (invalidates all active access/refresh tokens platform-wide) and affected
    DB/object-storage/API secrets if infrastructure compromise is suspected.
  - Preserve logs and snapshots before wiping or rebuilding containers.

### 2. Evidence preservation & investigation
- Export `audit_records` (and any un-drained `outbox_events`) for the affected tenant schema(s) and
  correlate timestamps against API structured logs (`correlationId`, `tenantId`, `accountId`).
- If a tenant's retention policies are configured, the `retention_policies` audit rows
  (`action = 'read'`, `diff` field `retentionEvaluation`) record dry-run candidate evaluations
  that were run; treat them as context only — they do not delete or modify records.
- Note current limitation: write/mutation events are audited in `audit_records`; verify whether
  relevant PHI read-access audit entries exist for the affected endpoints and time window.
- Record root cause, exact exposure window (start/end UTC/IST), affected `hospitalId` values, and
  remediation steps in a timestamped incident log.

### 3. Notification obligations
- **Data Protection Board of India (DPBI):** submit breach intimation in the prescribed form and
  within the statutory window once notified (commonly modeled on an initial prompt intimation plus
  detailed follow-up report; confirm exact deadline with legal counsel).
- **Affected Data Principals (patients/staff) & hospital tenants (Data Fiduciaries):** notify
  affected hospital administrators immediately so they can meet their tenant-level notice duties,
  and issue plain-language notices covering what happened, likely impact, containment/remediation
  taken, protective steps advised to affected individuals, and the Grievance Officer contact.
- Do not wait for a complete root-cause report before issuing initial containment guidance if
  active risk remains.

### 4. Containment, recovery & post-mortem
- Patch the vulnerability or misconfiguration, verify regression tests (including tenant isolation
  checks), and re-verify backups/PITR integrity before returning affected services to normal load.
- Conduct a post-incident review within 5 business days documenting timeline, detection gap,
  preventive engineering actions, and any runbook updates.
- Retain the incident record, exported audit evidence, and copies of all notifications per
  statutory retention policy.

### Contacts (configure before production go-live)

Each tenant's Hospital Admin (or Super Admin) holds `privacy.manage` and configures the named
contacts via `PUT /api/privacy/breach-contacts/:role`; anyone with `privacy.read` can verify them
via `GET /api/privacy/breach-contacts`. Roles returned in order:
- **Incident Commander:** `IncidentCommander` — on-call lead who owns detection, containment, and
  this runbook.
- **DPO / Grievance Officer:** `DPO` — data-protection owner and patient grievance escalation.
- **Legal Counsel:** `Legal` — statutory notification wording, DPBI intimation, and privilege.

If a role shows `configured: false`, assign a named owner through the API before onboarding the
tenant; do not go live with a null contact. Contact rows are never deleted — replacing a contact
supersedes the same role's row and leaves the previous values in the audit trail. The 8.8 UI
for these settings is pending; until then the API is the supported configuration path.

## 9. Core Workflow Smoke Gate (pre-release / post-restore)

`api:smoke` is the named pre-release smoke gate: it boots the real `AppModule` and drives the core
product workflow end to end over HTTP — registration → appointment → admission → order →
inventory/stock → lab/radiology/pharmacy → invoice & payment → ledger → HR/payroll →
notifications → reporting — asserting persisted state at every stage (not just 2xx responses).
The suite is `backend/code/apps/api/src/app/mvp-workflow.integration-spec.ts` (real `AppModule`,
no mocks, no `overrideProvider`, no `.skip`); it provisions and drops its own tenant schema
(`tenant_mvp_workflow_1`). It covers `pending-tasks.md` Phase 7.3.

### When to run
- **Every CI run** — the spec is part of `api:test`, so `.github/workflows/backend-ci.yml`'s
  `pnpm exec nx run-many -t test typecheck lint` already runs it with the CI DB/Redis/MinIO env.
  There is deliberately no duplicate CI step for `api:smoke`.
- **Pre-release gate** — run the targeted command below before tagging/cutting a release or
  deploying to a pre-release/staging environment.
- **After restore or migration recovery** — after a restore drill (§5) or a tenant-migration
  rollout (§1), run it against the recovered environment as an end-to-end integrity check.

### Command (local dev stack)
```bash
cd backend/code
DB_HOST=localhost DB_PORT=5435 DB_USERNAME=hospital_db_user DB_PASSWORD=hospital_db_password \
DB_DATABASE=hospital_db REDIS_HOST=localhost REDIS_PORT=6380 \
OBJECT_STORAGE_ENDPOINT=localhost OBJECT_STORAGE_PORT=9002 \
OBJECT_STORAGE_ACCESS_KEY=hospital_dev OBJECT_STORAGE_SECRET_KEY=hospital_dev_password \
pnpm exec nx run api:smoke
```
Use the target environment's own `DB_*`/`REDIS_*` values when running against a staging/pre-release
environment. MinIO is not touched by this walk; the `OBJECT_STORAGE_*` vars are included for
consistency with the other API targets.

Expected result: exit 0 with `Test Suites: 1 passed, 1 total` and `Tests: 2 passed, 2 total`
(~8–10 s locally; `api:smoke` is a non-cached Nx target, so it always executes). A regression
exits non-zero with the failing stage's assertion.

### What it asserts
- **Appointment**: `Scheduled` → `CheckedIn` → `Completed` read back from
  `GET /appointments/:id`, linked to the registered patient and the staff doctor.
- **Admission / bed**: admission is `Admitted`, linked to the checked-in appointment; the bed
  flips `Available` → `Occupied` in `GET /beds/:id` and the ward bed list; the active-admission
  worklist shows the patient.
- **Clinical work**: the three order items reach `Completed`; lab/radiology requisitions
  `Verified`; pharmacy dispensing `Dispensed`.
- **Stock**: after a 100-unit goods receipt, dispensing 10 leaves exactly 90 in the item's stock
  balance (`GET /inventory/purchase-orders/stock-balances`).
- **Billing**: exactly one auto-created invoice with three itemized lines (CBC 300, X-ray 450,
  paracetamol 2 × 10 = 20), exact line quantities/totals and invoice totals (770), a 770 payment
  recorded against the invoice (`Paid`, `paidAmount` 770, one payment row), and the
  charge-capture recovery re-run is a safe no-op.
- **Ledger**: four auto-posted `Posted` double-entry journals (3 `InvoiceItem` revenue journals +
  1 `Payment` settlement) with exact accounts/amounts, balanced per journal.
- **HR/payroll**: the payslip snapshot (basic/gross/net 25000, `Draft`, processed by the actor).
- **Notifications**: exactly 2 unread (appointment + admission) addressed to the doctor.
- **Reporting**: the transactional outbox is drained deterministically with
  `dispatchTenant('tenant_<id>')` looped until empty (no sleeps; the dispatcher process does not
  need to be running for tests). Asserts zero non-`Processed` outbox rows, one `audit_records` row
  per drained Audit outbox row, and exact reporting counts — `OrderPlaced`, `PatientAdmitted`,
  `BedTransferred`, `InvoiceCreated`, `PaymentRecorded`, one each (5 events) — through
  `event-counts`, `dashboard/overview` (collected revenue 770) and `events` payloads.

### Interpreting failures
- **Reporting counts / dashboard aggregates wrong**: inspect `outbox_events` status in the tenant
  schema and re-run; if rows are `Failed`, see §2 for dispatcher handling. The test loops the
  dispatcher's batch (50 rows/pass) until empty and fails if anything is left unprocessed; a count
  mismatch usually means a subscriber's emitted event set changed — check intent before loosening
  the assertion.
- **Stock/bed/ledger assertions**: these read actual persisted state through the public read
  endpoints or the tenant schema; a failure means the originating write path (bed occupancy
  update, FEFO stock decrement, billing auto-journal, charge capture) regressed — not a flaky
  wait.
- **Concurrent runs**: the suite uses the fixed tenant prefix `mvp_workflow`, so do not run
  `api:smoke` and a full `api:test` (or two smoke runs) against the same database at the same
  time — they would drop/recreate the same tenant schema. Retry after the other run finishes; on a
  shared dev box use a separate `DB_DATABASE` if isolation is needed.

## 10. Alerting and On-Call Route

**Status: provisioned in `docker-compose.prod.yml` (item 7.9, 2027-01-01).** Prometheus evaluates
the rules in `deploy/prometheus/rules/vaidya.yml`, Alertmanager routes firing and resolved alerts
to the shared ops channel through a generic webhook, and the operator triage route is the alert
catalogue below.

### Pipeline

```
Prometheus (deploy/prometheus.yml, rules/vaidya.yml)
  ├─ vaidya-api         GET /api/metrics (API gauges: vaidya_database_up, vaidya_outbox_*)
  ├─ vaidya-api-probes  blackbox-exporter → GET /api/health, GET /api/health/ready
  └─ vaidya-backup      node-exporter textfile collector → vaidya_backup.prom heartbeat
        │
        ▼
Alertmanager (deploy/alertmanager, OPS_ALERT_WEBHOOK_URL rendered at start)
        │  webhook_configs, send_resolved: true
        ▼
Shared ops channel webhook (URL in the deployment host's .env/secret store — never committed)
```

- **Webhook URL:** `OPS_ALERT_WEBHOOK_URL` in the deployment `.env` (or secret store). The
  committed `deploy/alertmanager/alertmanager.yml.tmpl` contains only the
  `__OPS_WEBHOOK_URL__` placeholder; `deploy/alertmanager/entrypoint.sh` renders the real URL
  into `/tmp/alertmanager.yml` inside the container at start (mode 0600). To rotate the URL,
  update `OPS_ALERT_WEBHOOK_URL` and run
  `docker compose -f docker-compose.prod.yml up -d alertmanager`.
- **Alertmanager UI/API:** bound to `127.0.0.1:9093` on the host only (Prometheus reaches it over
  `hospital-network`). Inspect with `curl -s http://127.0.0.1:9093/api/v2/alerts` on the host or
  through an SSH tunnel. Prometheus remains on `:9090` (see Deployment-Guide §10 for its exposure
  warning).
- **Grouping:** alerts are grouped by `alertname` + `severity`; `group_wait` 10s,
  `group_interval` 1m, `repeat_interval` 4h. Both firing and resolved notifications are sent.
- **No secrets in alerts:** alert payloads carry only metric labels/annotations (no tenant data,
  no DB contents). Outbox gauges are aggregated across tenants with no tenant label to bound
  cardinality.

### Alert catalogue and operator route

Every alert annotation carries `runbook: Runbook.md section 10 (Alerting and on-call route)`;
this table is the first triage step.

| Alert | Severity | Signal / threshold | First action |
|---|---|---|---|
| `VaidyaApiLivenessFailing` | critical | blackbox HTTP probe of `GET /api/health` fails (non-200/unreachable) for 30s | Check `docker compose -f docker-compose.prod.yml ps api` and `logs api`; confirm host/process health. If the API is down, follow the incident process and restore service. |
| `VaidyaApiReadinessFailing` | critical | blackbox probe of `GET /api/health/ready` returns non-200 (503 when its `SELECT 1` fails) for 30s | The process is up but its public-schema database check fails. Check `postgres` container health/logs, disk, connections, and `VaidyaDatabaseUnavailable`. |
| `VaidyaApiMetricsScrapeDown` | warning | Prometheus cannot scrape `GET /api/metrics` (`up{job="vaidya-api"} == 0`) for 2m | API may be down or `/api/metrics` failing; DB/outbox gauges are blind until this clears. Check `api` container/logs and network. |
| `VaidyaDatabaseUnavailable` | critical | API gauge `vaidya_database_up == 0` (its `SELECT 1` failed) for 30s | Check the Postgres container, its logs, disk space, and connections. Readiness is also failing for API traffic that needs the database. |
| `VaidyaOutboxPendingBacklog` | warning | `vaidya_outbox_pending_events > 100` summed across active tenant schemas for 2m | Check the `outbox-dispatcher` container is running and its logs (`docker compose -f docker-compose.prod.yml logs outbox-dispatcher`). See Deployment-Guide §9 troubleshooting. |
| `VaidyaOutboxAttemptBacklog` | warning | `vaidya_outbox_retrying_events > 0` (Pending rows with `attempts > 0`) for 2m | Inspect `outbox_events."lastError"` in the affected tenant schema(s) — poison payload/missing target. Rows retry up to `OUTBOX_MAX_ATTEMPTS` (default 5) before becoming `Failed`. See Runbook §2. |
| `VaidyaOutboxFailed` | critical | `vaidya_outbox_failed_events > 0` (rows exhausted retries) for 1m | Reporting/audit materialization for those rows has stopped. Fix the underlying cause, then reset the rows to `Pending` (with attempts reset) for re-dispatch; see Deployment-Guide §9 troubleshooting. |
| `VaidyaOutboxCollectionFailing` | warning | `vaidya_outbox_collection_up == 0` (API outbox metrics collection failing) for 10m | Outbox backlog alerts may not reflect reality. Check API logs for outbox collection warnings and DB permissions/connectivity. |
| `VaidyaBackupFailed` | critical | `vaidya_backup_last_run_success == 0` (most recent run failed) for 30s | Check `docker compose -f docker-compose.prod.yml logs backup` (or the host cron log), disk space in the backups volume, and S3 credentials if `S3_BUCKET` is set. Run a one-off backup to verify before the next window. |
| `VaidyaBackupStale` | critical | last successful backup heartbeat older than 26h (nightly default 02:00 UTC + 2h grace), for 1m | RPO is at risk. Verify the backup job runs and uploads; run `scripts/backup-db.sh` (or trigger the backup container run) and confirm the heartbeat timestamp updates. |
| `VaidyaBackupHeartbeatMissing` | critical | `vaidya_backup_last_run_timestamp_seconds` has been absent for 26h | No backup run has reported a heartbeat for over a day. Check the `backup` service / host cron, that `BACKUP_METRICS_DIR` (default `BACKUP_DIR`) writes `vaidya_backup.prom` into the directory node-exporter mounts, and the `node-exporter` container. |
| `VaidyaBackupMetricsUnavailable` | warning | Prometheus cannot scrape the backup heartbeat exporter (`up{job="vaidya-backup"} == 0`) for 2m | Check the `node-exporter` container and the backups-volume mount; backup failed/stale alerts cannot evaluate while this persists. |

### Instrumentation and metrics

- **API (`apps/api/src/app/operational-metrics.service.ts`):** registers `vaidya_database_up`,
  `vaidya_outbox_pending_events`, `vaidya_outbox_retrying_events`, `vaidya_outbox_failed_events`,
  `vaidya_outbox_oldest_pending_age_seconds`, and `vaidya_outbox_collection_up` on the existing
  `GET /api/metrics` registry. It polls the public DataSource every
  `OPS_METRICS_POLL_INTERVAL_MS` (default 15s; the timer is unref'd and disabled under tests,
  where `collectOnce()` is called directly). Outbox counts cover every registered tenant except
  `purged` tombstones (same selection as the dispatcher), skipping schemas without an
  `outbox_events` table.
- **Liveness/readiness (`deploy/prometheus.yml` job `vaidya-api-probes`):** blackbox-exporter
  (`deploy/blackbox/blackbox.yml`, module `http_2xx`, only HTTP 200 passes) probes both public
  health endpoints independently of `/api/metrics`.
- **Backups (`scripts/backup-metrics.sh`):** both `scripts/backup-db.sh` (host cron) and the
  `backup` compose service's `scripts/backup-cron-entrypoint.sh` write
  `vaidya_backup.prom` atomically (0644) into `BACKUP_METRICS_DIR` (defaults to `BACKUP_DIR`) on
  every run, success or failure, preserving `last_success` across a failed run. Metrics:
  `vaidya_backup_last_run_timestamp_seconds`, `vaidya_backup_last_success_timestamp_seconds`,
  `vaidya_backup_last_run_success` (1/0), `vaidya_backup_last_run_duration_seconds`. The
  `node-exporter` service mounts the host backups directory
  (`data/hospital/backups`) read-only as its textfile collector directory, and Prometheus scrapes
  it as job `vaidya-backup`. A host-cron deployment must set `BACKUP_METRICS_DIR` to that same
  host directory (see Deployment-Guide §8).

### Verification

Static checks (use the same pinned Prometheus image as prod):

```bash
cd backend/code
docker run --rm --entrypoint promtool \
  -v "$PWD/deploy/prometheus.yml:/etc/prometheus/prometheus.yml:ro" \
  -v "$PWD/deploy/prometheus/rules:/etc/prometheus/rules:ro" \
  prom/prometheus:v2.55.1 check config /etc/prometheus/prometheus.yml
docker run --rm --entrypoint promtool -v "$PWD/deploy/prometheus:/prom:ro" \
  prom/prometheus:v2.55.1 check rules /prom/rules/vaidya.yml
docker run --rm --entrypoint promtool -v "$PWD/deploy/prometheus:/prom:ro" \
  prom/prometheus:v2.55.1 test rules /prom/tests/vaidya.test.yml
```

Live firing/resolution drill (isolated compose project `vaidya-alert-drill`, scratch Postgres,
its own containers/volume, localhost-only high ports `19090`/`19093`/`19095`/`18080`; it never
touches the shared dev containers or shared DB and cleans up what it created):

```bash
cd backend/code
./scripts/alerting-drill.sh
```

The drill runs the real `scripts/backup-db.sh` against its scratch Postgres once successfully
and once against a nonexistent database (real failure heartbeat), backdates
`vaidya_backup_last_success_timestamp_seconds` by 30h to simulate a stale backup, drives the
drill target into failing liveness/readiness/database/outbox state, waits for firing webhook
notifications for all 8 expected alerts, then restores healthy state and a real successful backup
and waits for resolved notifications for all 8. The four rules with longer windows/scrape-failure
conditions (`VaidyaApiMetricsScrapeDown`, `VaidyaOutboxCollectionFailing`,
`VaidyaBackupHeartbeatMissing`, `VaidyaBackupMetricsUnavailable`) are covered by the `promtool`
unit tests rather than the live drill.

**Drill log:**

| Date | Environment | Result | Evidence |
|---|---|---|---|
| 2027-01-01 | Isolated `vaidya-alert-drill` compose (local Docker, scratch Postgres) | **PASS** | `scripts/alerting-drill.sh` (run 2027-01-01 15:13–15:15 UTC): real `backup-db.sh` success run wrote heartbeat `last_run_success=1`, `last_success=1798816339`, and Prometheus observed it; failure run against `missing_db` exited non-zero and wrote `last_run_success=0` with `last_success` preserved; after 30h backdating of `last_success` and failing target state, Alertmanager delivered firing notifications to the local webhook receiver for all 8 expected alerts (`VaidyaApiLivenessFailing`, `VaidyaApiReadinessFailing`, `VaidyaDatabaseUnavailable`, `VaidyaOutboxPendingBacklog`, `VaidyaOutboxAttemptBacklog`, `VaidyaOutboxFailed`, `VaidyaBackupFailed`, `VaidyaBackupStale`; first firing at 15:13:10, last at 15:14:42); after a real successful backup and healthy target state it delivered resolved notifications for all 8 (15:15:09–15:15:44). Scratch containers/volume/backups were removed by the script. The four longer-window/scrape-failure rules passed the `promtool` unit tests. |

### Known limits

- One receiver: the shared ops channel webhook. There is no severity-based routing, paging
  escalation, email/SMS, or inhibition configured; the owner/escalation contact for incidents is
  still the placeholder in §6 unless the shared ops channel itself defines an on-call rota.
- Backup heartbeat only covers the Postgres nightly dump job. Object storage has no backup script
  yet (§7), so there is no object-backup alert; continuous WAL/PITR is opt-in and not alerting.
- `VaidyaBackupHeartbeatMissing` (`absent` + 26h `for`) relies on Prometheus staying up for the
  `for` window; a Prometheus restart resets that pending timer. `VaidyaBackupFailed` /
  `VaidyaBackupStale` still cover a heartbeat that exists but is failing/old.
- The upstream API metrics endpoint is unauthenticated by design (aggregate counters only); the
  existing Prometheus `:9090` exposure caveat in Deployment-Guide §10 still applies.
