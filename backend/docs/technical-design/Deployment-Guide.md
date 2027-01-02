# Deployment Guide

This document outlines the standard deployment procedures for the Hospital Management System Backend.

## 1. Prerequisites
- **Node.js**: v23.10.0 or higher.
- **Package Manager**: pnpm (`npm i -g pnpm`).
- **Database**: PostgreSQL 16.
- **Docker**: For local development and staging environments.

## 2. Infrastructure
The system uses a **Modular Monolith** architecture. This means the entire backend is deployed as a single Node.js process (NestJS) scaling horizontally behind a load balancer, connected to a single shared PostgreSQL instance.

### Postgres Configuration
The application relies heavily on multi-tenancy via Postgres schemas. Ensure the `hospital_db_user` user (or equivalent production user) has permissions to execute DDL (Data Definition Language) commands like `CREATE SCHEMA` because tenant provisioning happens dynamically at runtime.

## 3. Environment Variables
Before starting the application, ensure the `.env` file is populated.

```env
# Server
PORT=3000
NODE_ENV=production

# Database
DB_HOST=localhost
DB_PORT=5435
DB_USERNAME=hospital_db_user
DB_PASSWORD=hospital_db_password
DB_DATABASE=hospital_db

# Security
JWT_SECRET=your_super_secret_production_key_here

# Object storage (MinIO) — also drives MinIO's own bootstrap creds in docker-compose.prod.yml,
# one source of truth (see §9 below)
OBJECT_STORAGE_ACCESS_KEY=your_object_storage_access_key
OBJECT_STORAGE_SECRET_KEY=your_object_storage_secret_key

# Alerting — shared ops channel webhook URL (generic Alertmanager webhook receiver, required by
# the `alertmanager` service). Supply the real URL from .env/secret store; never commit it.
OPS_ALERT_WEBHOOK_URL=https://ops-channel.example.invalid/webhook
```

**`docker-compose.prod.yml` has no hardcoded secret fallbacks** — every secret-bearing field
(`DB_PASSWORD`/`POSTGRES_PASSWORD`, `JWT_SECRET`, `OBJECT_STORAGE_ACCESS_KEY`/`SECRET_KEY`, which
also drive MinIO's `MINIO_ROOT_USER`/`MINIO_ROOT_PASSWORD`) uses `${VAR:?Error: ...}` mandatory
interpolation, sourced from the `.env` file in the same directory as the compose file (Docker
Compose's own default `.env` loading — no extra flag needed). `GRAFANA_ADMIN_PASSWORD` and
`OPS_ALERT_WEBHOOK_URL` are required the same way — the webhook URL is rendered into the
Alertmanager config inside the container at startup, never committed (see §11 and Runbook §10).
Running any `docker compose -f docker-compose.prod.yml ...` command without that `.env` populated
fails immediately with a clear "environment variable is required" error rather than silently
starting with a dev-grade default.

## 4. Building the Application
The project is managed via Nx. To build the production bundle:

```bash
# Install dependencies
pnpm install

# Build the API application
npx nx build api --prod
```
The compiled output will be located in `apps/api/dist` (the webpack `output.path` is relative to
`apps/api/webpack.config.cjs`, not the workspace root).

## 5. Running the Application
### Local Development
To run the application with live-reload:
```bash
# Start the local database
docker-compose -f docker-compose.dev.yml up -d

# Start the NestJS app
npx nx serve api
```

### Production
Two supported paths:

**1. Containerized (recommended)** — the repo ships a production `Dockerfile` and
`docker-compose.prod.yml` (Postgres + Redis + MinIO + API, with a one-shot `migrate` service):

```bash
# Build the API image (devDependencies are kept on purpose: the migrate service runs the
# migration runners via the swc-node loader).
docker compose -f docker-compose.prod.yml build api

# Apply platform + tenant migrations (idempotent; run once per deployment, and again whenever
# a new migration is added).
docker compose -f docker-compose.prod.yml run --rm migrate

# Re-seed RBAC after upgrades that add permissions (seed rows are not migrations; idempotent).
docker compose -f docker-compose.prod.yml run --rm seed-rbac

# Start the stack.
docker compose -f docker-compose.prod.yml up -d
```

**2. Bare `node`** — after `pnpm exec nx build api`, run the compiled bundle directly:
```bash
node apps/api/dist/main.js
```

Either way, run migrations explicitly first (see §6) — they never run automatically on startup.

## 6. Database Migrations
Migrations are **not** run automatically on startup — `main.ts` only calls `NestFactory.create()`
and `app.listen()`; it never calls `dataSource.runMigrations()`.

- **Platform schema** (the `tenants` registry, RBAC catalog tables — see
  `apps/api/src/database/migrations/index.ts`'s `PLATFORM_MIGRATIONS`): must be applied explicitly
  before first boot.
- **Tenant schemas** (`TENANT_MIGRATIONS`): applied automatically as part of provisioning a new
  tenant, via `TenantProvisioningService.provisionTenantSchema()` (called from
  `TenantsService.provisionTenant()`, `POST /tenants`). To re-run tenant migrations in bulk against
  already-provisioned tenants (e.g. after adding a new tenant-schema migration), use the
  `migrate-tenants` Nx target (`pnpm exec nx run api:migrate-tenants`), which loops the `tenants`
  registry table.

**Resolved (2026-08-20):** both standalone runners work outside Jest via the SWC-based nx targets or
directly through the swc-node loader:

```bash
# Platform migrations (public schema: tenants registry, RBAC catalog)
pnpm exec nx run api:migrate
# Tenant migrations (every already-provisioned tenant schema)
pnpm exec nx run api:migrate-tenants
```

**Seeds are separate from migrations.** Since the 2026-08-27 squash (Development-Standards.md
§108), migrations are schema-only — every fixed catalog row (RBAC roles/permissions, the SaaS
packages, the per-tenant system ledger accounts) is an idempotent seed script. A fresh platform
DB needs `seed-all`; a platform that only ever runs `migrate` has an empty catalog and cannot
provision tenants (`tenants.packageCode` references `packages`):

```bash
# Everything: migrate + seed-rbac + seed-packages + seed-initial-setup + seed-ledger-accounts
pnpm exec nx run api:seed-all
# Or the individual steps
pnpm exec nx run api:seed-rbac
pnpm exec nx run api:seed-packages
pnpm exec nx run api:seed-initial-setup
# Backfill the system ledger accounts into already-provisioned tenant schemas
pnpm exec nx run api:seed-ledger-accounts
```

Tenant provisioning seeds the ledger accounts automatically for NEW tenants (inside
`provisionTenantSchema`), so the `seed-ledger-accounts` target is only needed for schemas that
predate the squash.

The same two scripts are what the containerized `migrate` service runs. See
`Development-Standards.md` §26 for why the runners must exit explicitly (the swc-node loader's IPC
pipes and data-source.ts's pool-monitor `setInterval` keep the event loop alive otherwise).

## 7. Scaling
Since the app is stateless (all state is in Postgres/Redis), you can scale the API horizontally by running multiple instances behind a reverse proxy (e.g., Nginx, AWS ALB). Ensure your Redis instance (Phase 5) is shared across all nodes for rate-limiting.

## 8. Backup Configuration

Nightly backups `pg_dump` the whole database (every tenant schema plus `public`, since it's all one
Postgres database) into one custom-format (`-Fc`) file, validate it, gzip it, and upload it to an
S3-compatible bucket. See `Runbook.md` "Restoring from Backup" for how to use the resulting dump.
**RPO is up to 24 hours** — backups are nightly only; there is no continuous WAL archiving/
point-in-time recovery yet (a known, deliberately deferred gap, not an oversight).

There are two independent ways to run this, covering different deployment shapes — pick one, not
both, to avoid double backups:

- **`backup` compose service (recommended)** — a container defined in `docker-compose.prod.yml`
  (built from `deploy/backup/Dockerfile`, entrypoint `scripts/backup-cron-entrypoint.sh`) that
  connects to the `postgres` service directly over `hospital-network` and runs the schedule
  itself; no access to the host running compose is required. Comes up automatically with
  `docker compose -f docker-compose.prod.yml up -d` — no separate cron entry to configure.
- **Host cron + `scripts/backup-db.sh`** — the original approach: a cron entry on the host running
  the compose stack invokes `docker compose exec` into the `postgres` service. Still useful when
  you don't want an always-on container for this, or need to trigger a one-off backup manually.

### `backup` compose service

| Variable | Default | Purpose |
|---|---|---|
| `DB_PASSWORD` | *(required)* | Same value as the `postgres`/`api` services. |
| `BACKUP_RETENTION_DAYS` | `30` | Local dump files older than this are deleted after each run. |
| `BACKUP_HOUR_UTC` | `2` | Hour of day (UTC) the nightly dump runs. |
| `S3_BUCKET` | *(unset)* | Target bucket. **If unset, runs in dry-run mode** — dumps, validates, and gzips locally, but skips the upload step. |
| `S3_PREFIX` | `postgres-backups` | Key prefix inside the bucket. |
| `BACKUP_METRICS_DIR` | `$BACKUP_DIR` | Directory where `vaidya_backup.prom` (the Prometheus heartbeat textfile) is written. Must be the host directory mounted read-only into `node-exporter`'s textfile collector (`data/hospital/backups`); the compose `backup` service's `/backups` volume already maps there. |
| `AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY` | *(unset)* | Credentials for the S3 upload — passed as env vars here since the container has no host `~/.aws` credential chain to fall back on. Provide via the deployment host's `.env`/secrets manager, not committed to the repo. |
| `AWS_DEFAULT_REGION` | `ap-south-1` | Matches `PRD.md` §10's India data-residency rule. |

Dumps land in `../../../../data/hospital/backups` on the host (same volume-mount convention as
`postgres`/`redis`/`minio`), so `Runbook.md`'s restore steps work unchanged whether the dump was
produced by this service or by `scripts/backup-db.sh`.

Every run (success or failure) also writes `vaidya_backup.prom` into `BACKUP_METRICS_DIR`
(defaults to `BACKUP_DIR`; the compose `backup` service writes `/backups/vaidya_backup.prom`,
which is the same host directory). The `node-exporter` service exposes it through its textfile
collector and Prometheus scrapes it as job `vaidya-backup`; see §11 and Runbook §10 for the
metrics and alerts (`VaidyaBackupFailed`, `VaidyaBackupStale`, `VaidyaBackupHeartbeatMissing`,
`VaidyaBackupMetricsUnavailable`). A failed run exits non-zero on the host cron path and records
`vaidya_backup_last_run_success 0` while preserving the previous `last_success` timestamp.

### Host cron + `scripts/backup-db.sh`

| Variable | Default | Purpose |
|---|---|---|
| `COMPOSE_FILE` | `docker-compose.prod.yml` | Compose file the Postgres service lives in — defaults to prod since the nightly cron entry is the script's real usage; override to `docker-compose.dev.yml` for a local test run. |
| `POSTGRES_SERVICE` | `postgres` | Compose **service name** (not container name) to `docker compose exec` into — `docker-compose.prod.yml`'s Postgres service is `postgres` (its `container_name` is `hospital-postgres`, which `docker compose exec` does not take); override to `api-postgres` for `docker-compose.dev.yml`. |
| `POSTGRES_USER` | `hospital_db_user` | Matches `DB_USERNAME`. |
| `POSTGRES_DB` | `hospital_db` | Matches `DB_DATABASE`. |
| `BACKUP_DIR` | `./backups` | Local working directory for dump files before/after upload. |
| `BACKUP_METRICS_DIR` | `$BACKUP_DIR` | Directory for the `vaidya_backup.prom` heartbeat textfile. For host cron this must be the host directory mounted into `node-exporter` (`data/hospital/backups`) so the backup alerts can see it; e.g. `BACKUP_METRICS_DIR=/path/to/data/hospital/backups`. |
| `RETENTION_DAYS` | `30` | Local dump files older than this are deleted after a successful run. |
| `S3_BUCKET` | *(unset)* | Target bucket. **If unset, the script runs in dry-run mode** — it still dumps, validates, and gzips locally, but skips the upload step and logs a warning instead. |
| `S3_PREFIX` | `postgres-backups` | Key prefix inside the bucket. |

### One-time setup

1. Create an S3-compatible bucket in an India region (e.g. AWS S3 `ap-south-1`) — required by
   `PRD.md` §10's data-residency rule.
2. Configure a bucket lifecycle rule expiring objects under `S3_PREFIX` after 30 days (matches
   `RETENTION_DAYS`) — this is what actually prunes the *offsite* copies; the script only prunes
   its own local working directory. Both use the same 30-day figure but are two independent
   mechanisms — change both if the retention window changes.
3. Provide AWS credentials with write access to that bucket via the standard `aws-cli` credential
   chain (env vars, `~/.aws/credentials`, or an instance role) — not through this repo's `.env`
   file, since that's for the application's own runtime config, not ops tooling credentials.
4. Add a nightly cron entry on the host running the compose stack:
   ```cron
   0 2 * * * cd /path/to/new_hospital/new/code && S3_BUCKET=your-bucket-name ./scripts/backup-db.sh >> /var/log/backup-db.log 2>&1
   ```

### Troubleshooting: "out of shared memory" / `max_locks_per_transaction`

`pg_dump` takes a lock on every table it's about to dump, all in one transaction — at a large
enough schema count (many tenant schemas, or a lot of stray/leftover schemas on a shared dev
instance) this can exceed Postgres's default `max_locks_per_transaction` (64) and fail with
`ERROR: out of shared memory` / `HINT: You might need to increase max_locks_per_transaction.` At
the PRD's target of 10-20 tenant schemas this isn't expected to trigger, but if it does: raise
`max_locks_per_transaction` in `postgresql.conf` (or via `ALTER SYSTEM SET
max_locks_per_transaction = <value>;`) and restart Postgres — this setting only takes effect on
restart, `pg_reload_conf()` is not enough.

## 9. Outbox Dispatcher

Reporting events and audit records are written to `outbox_events` first, on the same transaction
as the business change that triggered them, and only reach `reporting_events`/`audit_records` once
the `outbox-dispatcher` compose service drains them — a separate, always-on process from `api`
(comes up automatically with `docker compose -f docker-compose.prod.yml up -d`, no separate setup
step). See Development-Standards.md's outbox section for why (the atomicity gap this replaced) and
`database/outbox-dispatcher-entrypoint.ts` for the implementation.

**This means the Reporting Dashboard (event counts, revenue) and the audit trail are eventually
consistent, not real-time** — lagging by up to `OUTBOX_POLL_INTERVAL_MS` (default 5s) behind the
business write. This is a deliberate trade for the atomicity guarantee (no more orphan reporting/
audit rows referencing a business change that rolled back) — acceptable for a dashboard and an
audit trail, neither of which gates a clinical or billing workflow.

| Variable | Default | Purpose |
|---|---|---|
| `OUTBOX_POLL_INTERVAL_MS` | `5000` | How often the dispatcher checks for pending rows, across every provisioned tenant, per cycle. |
| `OUTBOX_BATCH_SIZE` | `50` | Max rows drained per tenant per cycle. |
| `OUTBOX_MAX_ATTEMPTS` | `5` | A row that fails to materialize this many times is marked `Failed` and stops retrying (stays queryable in `outbox_events` for manual investigation — nothing auto-deletes it). |

### Troubleshooting: rows stuck `Pending` or `Failed`

```sql
-- Run against a tenant schema (SET search_path first, or qualify the table).
SELECT id, kind, status, attempts, "lastError", "createdAt" FROM outbox_events
WHERE status IN ('Pending', 'Failed') ORDER BY "createdAt" ASC;
```

A `Failed` row's `lastError` is the last materialization exception (e.g. a renamed/missing target
table, a constraint violation from a malformed payload). Once the underlying cause is fixed, reset
it to retry: `UPDATE outbox_events SET status = 'Pending', attempts = 0 WHERE id = '<id>';` — the
next poll cycle picks it up. A row `Pending` for far longer than `OUTBOX_POLL_INTERVAL_MS` with no
`Failed` rows nearby usually means the `outbox-dispatcher` container itself isn't running — check
`docker compose -f docker-compose.prod.yml ps outbox-dispatcher`.

## 10. Production Environment: the newgenworks.in server

**This is a shared VPS, not a dedicated host.** Hostname `srv775724`, Debian 12 (bookworm), 2
vCPU / 8GB RAM. Alongside this project it also runs several unrelated projects for other clients
(`bhakti`, `devtoolshub`, `dots_boxes`, `newgenworks_db`/`newgenworks_mongo_db`, `prompthub`,
`telugu_sticker_proj`) as their own Docker containers on the same box. **Any change here —
restarting containers, reloading nginx, touching shared resources — has blast radius beyond this
project.** Check `docker ps -a` before assuming a port/container name is free.

### Access

- SSH: `ssh newgenworksadmin@<host>` (password auth) for day-to-day work — this user owns
  `~/hospital/` and is in the `docker` group (no `sudo` needed for any command in this section).
  A `root@<host>` login also exists for emergencies.
- **Actual credentials (SSH password, root password, and everything in the app's `.env` — DB
  password, `JWT_SECRET`, `MASTER_ADMIN_PASSWORD`, `PLATFORM_ADMIN_PASSWORD`,
  `OBJECT_STORAGE_ACCESS_KEY`/`SECRET_KEY`) are intentionally not in this doc or anywhere in git
  history** — see this repo's root `.gitignore` (`.env*`, `*secret*`, `*credential*` patterns).
  They're tracked outside the repo (ask the project owner for the current copy); the server's own
  `~/hospital/hospital_management/backend/code/.env` is the authoritative live copy for the app's
  runtime config.

### Layout on the server

```
~/hospital/
├── hospital_management/backend/code/   # backend clone — Nx workspace, docker-compose.prod.yml, .env
├── hospital_management_frontend/       # frontend source clone (builds normally run off-box)
├── frontend_output/browser/            # built staff-console — THIS is what nginx serves at /vaidya/
└── backups_manual/                     # pre-deploy hospital_db dumps
~/nginx-docker/                         # shared nginx stack (one nginx container for the whole box)
~/data/hospital/                        # root-owned Docker bind mounts: postgresql, redis, minio, prometheus, backups, grafana
```

The backend and frontend clones are separate Git repositories. The server has no Node.js/pnpm, so
the Angular production build runs on a dev machine (or a throwaway container) and only its output
is copied to `frontend_output/browser/`.

### Networking: shared nginx path mount, not a new vhost stack

A pre-existing `nginx-docker` stack runs the box's single nginx container (`docker ps` shows it as
`nginx`) and terminates TLS for every domain via Let's Encrypt certs at
`/etc/letsencrypt/live/<domain>/`. The hospital stack joins the `hospital-network` bridge network
(created by this project's `docker-compose.prod.yml`) so nginx can reach `hospital-api` by
container name. `nginx-docker/docker-compose.prod.yml` bind-mounts `~/hospital/frontend_output` at
`/usr/share/nginx/html/vaidya` and `nginx/default_prod.conf` at
`/etc/nginx/conf.d/default.conf`.

Vaidya is served under the path **https://newgenworks.in/vaidya/**:

| Path | Serves |
|---|---|
| `/vaidya/` | Angular staff-console from `~/hospital/frontend_output/browser/` with SPA fallback |
| `/vaidya/api/` | nginx strips `/vaidya` and proxies to `hospital-api:3000/api/` |
| `admin.vaidya.newgenworks.in`, `demo.vaidya.newgenworks.in` | `308` redirect to `https://newgenworks.in/vaidya<path>` |

The production frontend is built with `baseHref: "/vaidya/"` (`apps/staff-console/project.json`)
and `apiBaseUrl: "/vaidya/api"` (`src/environments/environment.production.ts`); changing the mount
path means updating both and rebuilding.

The `/vaidya/api/` upstream uses a variable plus the Docker resolver
(`set $hospital_api ...; proxy_pass $hospital_api;`), so a recreated `hospital-api` container gets
re-resolved without reloading nginx. Only an nginx config change needs
`docker exec nginx nginx -t && docker exec nginx nginx -s reload` — graceful, never restart the
shared nginx container.

### Database isolation

**Vaidya must not share a database with any other project on this box.** It runs its own
`hospital-postgres` container using the `~/data/hospital/postgresql` host directory, database
`hospital_db`, role `hospital_db_user`, on `hospital-network` only. IPO_IQ runs its own
`decodeipo-prod-postgres` (databases `auth_db`, `ipo_db`, `user_db`, `notif_db`, `vector_db`) and
`newgenworks_db` runs a third `database` container. These are separate containers, volumes,
credentials and networks; never point hospital at another project's Postgres or copy its DB URL.
All hospital data stays under `~/data/hospital/`.

### Deploying the backend

```bash
ssh newgenworksadmin@<host>
cd ~/hospital/hospital_management/backend/code
git pull --ff-only origin main

# Validate required env (DB_PASSWORD, JWT_SECRET, OBJECT_STORAGE_*,
# GRAFANA_ADMIN_PASSWORD, OPS_ALERT_WEBHOOK_URL) before touching containers
docker compose -f docker-compose.prod.yml config --quiet

# Back up hospital_db before migrations (runs inside the hospital container only)
docker exec hospital-postgres pg_dump -U hospital_db_user -d hospital_db \
  | gzip > ~/hospital/backups_manual/hospital_db_pre_$(date -u +%Y%m%d-%H%M%S).sql.gz

# Rebuild the API and backup images
docker compose -f docker-compose.prod.yml build api backup

# Dependencies, then migrations (idempotent — safe to rerun)
docker compose -f docker-compose.prod.yml up -d postgres redis minio
docker compose -f docker-compose.prod.yml run --rm migrate

# Re-seed RBAC (idempotent; required for releases that add permissions)
docker compose -f docker-compose.prod.yml run --rm seed-rbac

# Bring up the rest (api, outbox-dispatcher, ops stack, backup)
docker compose -f docker-compose.prod.yml up -d
```

`docker-compose.prod.yml` runs `postgres`, `redis`, `minio`, `api`, `outbox-dispatcher`, `backup`,
`prometheus`, `alertmanager`, `blackbox-exporter`, `node-exporter`, and `grafana`. `minio` and the
API require `OBJECT_STORAGE_ACCESS_KEY`/`OBJECT_STORAGE_SECRET_KEY`; `alertmanager` requires
`OPS_ALERT_WEBHOOK_URL` and `grafana` requires `GRAFANA_ADMIN_PASSWORD` (compose fails fast if any
are missing). The bundled MinIO serves plain HTTP on `hospital-network`, so the API gets
`OBJECT_STORAGE_USE_SSL=false` by default (override in `.env` if MinIO is ever fronted by TLS).
The server `.env` is gitignored and mode `0600`.

Host ports are loopback-only: API `127.0.0.1:3000`, Prometheus `127.0.0.1:9090`, Alertmanager
`127.0.0.1:9093`; none are reachable from the internet directly. `prometheus` and `grafana` run as
root because the shared `~/data/hospital/*` bind mounts are root-owned (Docker creates them) and
the image default users cannot write them. New or changed Prometheus rules are applied by
restarting the `prometheus` service (it mounts `deploy/prometheus/rules/` read-only).

The server `.env` currently uses a loopback placeholder for `OPS_ALERT_WEBHOOK_URL` until a real
shared ops webhook is provided: Alertmanager starts and accepts alerts, but deliveries will fail.

### Deploying the frontend

Build on a machine with Node 22/pnpm (or a throwaway container), then publish only the browser
output. The build must keep `baseHref: "/vaidya/"` and `apiBaseUrl: "/vaidya/api"`:

```bash
cd new_hospital/frontend
pnpm install --frozen-lockfile
pnpm exec nx build staff-console --configuration=production
# verify: grep '<base href' dist/apps/staff-console/browser/index.html  ->  <base href="/vaidya/">

ssh newgenworksadmin@<host> \
  'cp -a ~/hospital/frontend_output ~/hospital/frontend_output.bak-$(date -u +%Y%m%d-%H%M%S)'
tar -C dist/apps/staff-console/browser -cf - . \
  | ssh newgenworksadmin@<host> 'tar -C ~/hospital/frontend_output/browser -xf -'
```

Stale old chunk files in `browser/` are harmless (index.html references the current build's hashed
names), so no `--delete` is needed. The bind mount means static files go live immediately; no
nginx reload is required for a frontend-only deploy. If the nginx config changed, copy
`common/nginx-docker/nginx/default_prod.conf` to `~/nginx-docker/nginx/default_prod.conf`, then run
`docker exec nginx nginx -t && docker exec nginx nginx -s reload`.

The frontend source clone on the server can lag behind; apply and push frontend fixes from the dev
clone and build there.

### Rollback

- **Frontend:** restore `~/hospital/frontend_output.bak-<timestamp>` over
  `~/hospital/frontend_output`.
- **Nginx:** restore `~/nginx-docker/nginx/default_prod.conf.bak-<timestamp>`, run
  `docker exec nginx nginx -t && docker exec nginx nginx -s reload`.
- **Backend:** `git checkout <previous-commit>` in
  `~/hospital/hospital_management/backend/code`, rebuild `api backup`, `up -d` — migrations are
  additive/idempotent so there is no down-migration path; a bad migration needs a manual
  fix-forward. Database dumps from before each deploy are in `~/hospital/backups_manual/`.

### Known one-off issues already fixed upstream

- `frontend` repo's `pnpm-workspace.yaml` needed `'@swc/core': true` added to `allowBuilds` — a
  fresh install on a recent pnpm (no `packageManager` pin in that repo) blocks on pnpm's
  build-script approval policy otherwise. Fixed in commit `d1ec131`; only relevant if a very old
  frontend commit is ever checked out fresh.

## 11. Alerting and Monitoring

The ops stack is provisioned by `docker-compose.prod.yml` and documented operationally in
Runbook §10 (alert catalogue, operator route, drill log). Components:

| Service | Config / mounts | Purpose |
|---|---|---|
| `prometheus` | `deploy/prometheus.yml`, `deploy/prometheus/rules/vaidya.yml` (mounted read-only at `/etc/prometheus/rules/`), data in `data/hospital/prometheus` | Scrapes `/api/metrics` (job `vaidya-api`), blackbox probes (`vaidya-api-probes`), and the backup heartbeat exporter (`vaidya-backup`); evaluates the 12 alert rules and forwards to Alertmanager at `alertmanager:9093`. Host port `127.0.0.1:9090` (loopback only). |
| `alertmanager` | `deploy/alertmanager/alertmanager.yml.tmpl`, `deploy/alertmanager/entrypoint.sh`; data in named volume `alertmanager-data`; host port `127.0.0.1:9093` | Renders the shared ops webhook URL from `OPS_ALERT_WEBHOOK_URL` at start, groups alerts by `alertname`/`severity`, sends firing and resolved notifications (`send_resolved: true`). |
| `blackbox-exporter` | `deploy/blackbox/blackbox.yml` | HTTP `http_2xx` probes of `GET /api/health` (liveness) and `GET /api/health/ready` (readiness), internal only. |
| `node-exporter` | backups directory (`data/hospital/backups`) mounted read-only as textfile collector directory | Exposes `vaidya_backup_*` heartbeat metrics written by the backup scripts; internal only. |
| `grafana` | `deploy/grafana/provisioning`, `deploy/grafana/dashboards` | Existing dashboards/provisioning; `GRAFANA_ADMIN_PASSWORD` required. |

Environment variables:

| Variable | Default | Purpose |
|---|---|---|
| `OPS_ALERT_WEBHOOK_URL` | *(required)* | Shared ops channel generic webhook URL (Alertmanager `webhook_configs` receiver). Stored in the host `.env`/secret store, never committed; rotate as described in Runbook §10. |
| `OPS_METRICS_POLL_INTERVAL_MS` | `15000` | API-side poll interval for `vaidya_database_up` / `vaidya_outbox_*` gauges (passed through on the `api` service in `docker-compose.prod.yml`). |
| `BACKUP_METRICS_DIR` | `$BACKUP_DIR` | Backup scripts' heartbeat directory (§8); host-cron deployments must point it at the directory `node-exporter` mounts. |

Verify after `docker compose -f docker-compose.prod.yml up -d`:

```bash
# Prometheus targets UP and alert rules loaded (expected: 12 rules)
curl -s 'http://localhost:9090/api/v1/targets' | python3 -m json.tool | grep -E '"job"|"health"'
curl -s 'http://localhost:9090/api/v1/rules' | python3 -c 'import json,sys; print(sum(len(g["rules"]) for g in json.load(sys.stdin)["data"]["groups"]))'

# Alertmanager is up and has the ops-webhook receiver configured (host-local)
curl -s http://127.0.0.1:9093/-/ready
curl -s http://127.0.0.1:9093/api/v2/status | grep -c ops-webhook

# Backup gauge is present once at least one backup has run
curl -s --get 'http://localhost:9090/api/v1/query' --data-urlencode 'query=vaidya_backup_last_run_success' | python3 -m json.tool
```

For rule tests, the live firing/resolution drill, and the operator triage table, see Runbook §10.
