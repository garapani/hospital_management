# Pending Tasks — Recommended Order

Source material: `new-features.md` (gap list) and `review-comments.md` (evidence, file:line
references). This document sequences those items by priority and dependency, not by the order
they were discovered.

**Ordering principle:** security gaps in a multi-tenant hospital EMR outrank everything else —
every day live with header-trusted auth/tenant resolution is real exposure. After that: cheap
guardrails that prevent the remaining backlog from making things worse, then ops-readiness, then
feature completion, then net-new platform work, then the multi-quarter product backlog last (it
follows the PRD's own phase order — no reason to re-litigate that). **Exception, as of
2026-08-09:** the "MVP hardening (fast track)" section below jumps this queue — see
`new/docs/technical-design/mvp-status.md` for how it was scoped and `CLAUDE.md`'s "The MVP Fast
Track" for the lighter process it's worked under. **Exception, as of 2026-12-31:** **Phase 7 —
Stabilization** (bottom of this file) jumps ahead of all remaining feature work. Its Step 1
(green baseline) is a hard gate: no new features until backend and frontend tests, typecheck,
lint, formatting, and the OpenAPI contract check are all green. **Exception, as of 2027-01-01:**
**Phase 8 — GST and DPDP** is the Tech Lead-directed active scope; its ordered tasks are in the
Phase 8 section below. Phase 7 follow-ups 7.6–7.10 remain open.

## MVP hardening (fast track)

Identified by the `mvp-status.md` audit (2026-08-09): what's actually missing between the
already-built Phase 0/1 modules (Patient, Appointments, Admissions, Billing, Clinical basics —
built before this file's tracking regime existed, see `mvp-status.md`) and a genuinely usable
single-hospital registration → visit → bill → lab/pharmacy workflow. Deliberately excludes all
Phase 3+ backlog (Insurance/Claims, Accounting, Fixed Asset, etc., below) — those are out of MVP
scope, not merely lower priority.

- [x] **Billing: Return/credit-note concept.** Done: `InvoicesService.createReturn` +
      `POST /billing/invoices/:id/returns` let billing staff issue a return against a
      Paid/PartiallyPaid invoice (amount up to `paidAmount`), reducing `totalAmount`/`paidAmount`
      and recomputing `status` with the same rule `recordPayment` uses; rejects returns against
      invoices with no recorded payments (use `cancel` instead). See
      `new/docs/superpowers/specs/2026-08-09-billing-return-credit-note-design.md`. **Correction
      (2026-08-09):** the original Billing spec
      (`new/docs/superpowers/specs/2026-08-01-billing-design.md:9,145`) already deliberately
      deferred "Settlement" (credit-organization settlement — a corporate/insurance payer
      periodically reconciling a batch of credit-billed invoices) to Phase 3's Insurance & Claims
      module, since it depends on machinery that doesn't exist yet. `mvp-status.md`'s audit missed
      this — Settlement is correctly out of MVP scope, not a gap; dropped from this item.
- [x] **Billing: automatic charge-capture from Lab/Radiology/Pharmacy.**
      **Resolved (2026-08-20):** a real pricing data model + a working capture path now exist.
      Pricing: `lab_tests.price`, `radiology_imaging_items.price`, and `inventory_items.salePrice`
      (single currency ₹, nullable = not priced) added by migration `0031`; catalog create accepts
      the price and new `PATCH .../price` endpoints (lab.catalog.manage / radiology.catalog.manage /
      inventory.catalog.manage) set/update it. Capture: `ChargeCaptureSubscriber`
      (`billing/charge-capture.subscriber.ts`, wired like the audit/reporting/notification
      subscribers — tableName-filtered, no cross-module entity imports) fires when an `order_items`
      row transitions to `Completed` — the single choke point every clinical completion flows
      through (`OrdersService.completeItemInTransaction` → Lab verify / Radiology verify / Pharmacy
      dispense) — resolves the catalog price for the item's type, and appends a line (with
      `sourceOrderItemId`) to the patient's open invoice, creating one if none exists. Best-effort
      per the human partner's ruling: unpriced/unsupported items are skipped before any SQL write,
      so they never roll back the completing workflow. 8 new integration tests (charge capture +
      catalog pricing) — full suite 389 passed. See `Development-Standards.md` §27. **Both known
      follow-ups closed (2026-08-21):** `captureChargeForOrderItem` now takes a per-patient
      Postgres advisory lock (`pg_advisory_xact_lock(hashtext('charge_capture:<patientId>'))`)
      before the open-invoice find, so concurrent first captures cannot create two invoices, and a
      unique partial index (`invoice_items.sourceOrderItemId` where not null, migration `0049`)
      makes "one charge per order item" a database invariant; a recovery path exists at
      `POST /billing/invoices/charge-capture` (re-runs capture for a completed order item, safe to
      repeat — already-charged is a no-op).
- [x] **Appointments: doctor-schedule/availability endpoints.** Create/list/get/update/cancel
      exist; PRD's module description implies "doctor schedules" as in-scope. **Resolved
      (2026-08-20):** `GET /appointments/doctors/:doctorId/schedule` and
      `GET /appointments/departments/:departmentId/schedule` already exist (shipped with the
      appointment-scheduling work, commits `d64cebf`/`176ee45`), returning available/booked slots
      and department capacity, and `create` already enforces doctor-conflict and
      department-capacity checks. Verified live against the running API.
- [x] **Admissions: discharge-summary artifact.** Create/list/get/transfer/discharge exist as a
      status-machine action; PRD names discharge summaries explicitly (old system:
      `DischargeSummaryController`). **Resolved (2026-08-20):** the routes and a `DischargeSummary`
      entity existed, but the entity was never registered in `data-source.ts` and no migration
      created the table — every endpoint threw `EntityMetadataNotFoundError` (the initial
      "verified live" check only confirmed the routes mapped; corrected 2026-08-20). Now fully
      wired: entity registered + migration `0030` adds `discharge_summaries`; endpoints
      `POST /admissions/discharge-summaries`, `GET /admissions/discharge-summaries` (filterable by
      patient), `GET /admissions/discharge-summaries/by-admission/:admissionId`,
      `GET /admissions/discharge-summaries/:id`, `PATCH .../:id`, and `PATCH .../:id/review`
      (a review/sign-off flow); creation gated on the admission being discharged; covered by
      integration tests including the preparedBy/reviewedBy actor derivation.
- [x] **MVP end-to-end acceptance walk + demo data** (2026-08-21) — `src/app/mvp-workflow.integration-spec.ts`
      boots the real AppModule and walks the whole Basic-package flow over HTTP: patient →
      appointment → vitals/encounter → ward/bed → admission → order (Lab+Pharmacy+Radiology) →
      inventory stock (category→item→vendor→PO→goods receipt) → lab collect/results/verify →
      radiology scan/report/verify → pharmacy dispense → one auto-charged invoice with 3 lines →
      payment → employees → payroll run → notifications → reporting. Two real contract fixes fell
      out (sub-category create lives at `POST /inventory/sub-categories`, not under the category
      route; `recordPayment` returns the Payment, not the invoice) plus the charge-capture
      hardening above. **Demo seeder** `nx run api:seed-demo-data` (`database/seed-demo-data.ts`)
      fills the demo tenant with a ward/beds, 3 patients, appointments, a visit record, an
      admission, completed lab/radiology/pharmacy on one order (real charge-capture → an unpaid
      invoice for staff to demo payment on), 2 employees and a payroll run; idempotent (skips when
      the demo tenant already has patients). **Demo staff accounts extended (2026-09-02):** added
      `demo.helpdesk` (Helpdesk Agent), `demo.hr` (HR/Payroll Admin), `demo.audit`
      (Auditor/Compliance) — the three PRD roles the seeder had no working login for at all, found
      while manually QA-ing the 2026-09-02 role-based review's fixes (Helpdesk Agent needed a real
      account to exercise the new Assign/detail-view work). Staff-account creation is idempotent
      per username regardless of business-data state, so `nx run api:seed-rbac` +
      `nx run api:seed-demo-data` are both safe to rerun on an already-seeded tenant whenever new
      RBAC grants or demo accounts land — confirmed live against the local dev DB.
- [x] **Staff account creation: no hardcoded passwords, no Super Admin minting, working
      must-change flow** (2026-08-21) — `POST /accounts` validates the role at creation (unknown /
      cross-tenant Super Admin / not-enabled-for-tenant all 400; the HTTP controller forces the
      internal seed-only `allowPlatformRole` escape hatch to `false`), generates a random 12-char
      initial password when none is supplied (returned once) and forces a change on first login.
      Login with a flagged account returns 403 `{mustChangePassword:true}` with no tokens; refresh
      rejects flagged accounts; the unauthenticated `POST /auth/change-password` (excluded from
      `AuthContextMiddleware` like login) verifies username + current password and only accepts
      still-flagged accounts. Frontend: create-user modal shows the generated password once and
      toasts errors; login routes to a new unguarded `/change-password` screen (username prefilled,
      interceptor treats the endpoint like `/auth/login` so a wrong current password can't trigger
      the session-clear redirect). Live-verified end to end; full suites green (backend 614,
      frontend 287). See `Development-Standards.md` §43. **Follow-up (2026-08-21):** the platform
      tenant is tenant-agnostic — platform operators get the cross-tenant roles (Super Admin);
      a platform admin can create/assign Super Admin operators (hospital tenants still 400);
      `assignRole` gained the same cross-tenant + enabled-for-tenant guards as
      `createStaffAccount`. **Correction (2026-08-21):** the platform picker is platform-only,
      not the whole catalog — `GET /accounts/roles` in the platform tenant returns just Super
      Admin (never Doctor/Nurse, which would leak hospital permissions into platform JWTs since
      `filterPermissions` is platform-exempt), and hospital-role creation/assignment in the
      platform tenant → 400. Live-verified (platform picker [Super Admin], Doctor 400, Super
      Admin 201; demo picker 13 roles, Super Admin 400). Backend suite 624 passed.

## Phase 0 — Housekeeping

- [x] Commit `new-features.md`, `review-comments.md`, the `PRD.md` move, and the new ADR
      (`276d5ac`)
- [x] Fix moved-path references (new-features.md #16) — bundled into the same commit
      (`276d5ac`)
- [x] **Manual cleanup left over from the reporting-archiver session** (2026-08-21) — stale
      `worktree-feat-reporting-archiver` branch deleted (work had landed on main via the
      reporting-archiver session's own commits); `scratch_rep_check` schema confirmed already
      absent from dev Postgres. **Follow-up (2026-08-21):** orphaned PDF-test schemas
      `tenant_lab_report_pdf_1` / `tenant_radiology_report_pdf_1` (no registry rows) dropped —
      remaining schemas (`__platform`, `demo`, `demo1`) all have registry rows.

## Phase 1 — Close the security gaps

1. [x] **Shared `inTenant()` test helper** (new-features.md #5) — done: `apps/api/src/testing/tenant-test-context.ts`, all ~40 integration specs migrated. Build *before* item 3. Proving
   tenant isolation requires reliable, consistent test infrastructure; building the helper after
   item 3 lands would mean rewriting its isolation tests.
2. [x] **JWT-backed request auth** (new-features.md #1) — done: `AuthContextMiddleware`
   (`libs/auth-guards`), `POST /auth/refresh`, all controller-style integration specs migrated
   onto real tokens via `signTestToken()`.
3. [x] **Database-enforced tenant isolation** (new-features.md #2) — done: per-tenant `NOLOGIN`
   Postgres roles + schema grants, `SET LOCAL ROLE` inside a real transaction in
   `TenantConnectionService`, a real production tenant-provisioning path (didn't exist before this
   item), and the `migrate-tenants` backfill runner that closed the dependency below. Note: the
   dedicated cross-role DB-level isolation test (proving Postgres itself rejects a cross-tenant
   query) was deferred — the human partner is prioritizing a prototype demo and will add test
   coverage for this item afterward. **Done 2026-08-20:** the DB-level proof now lives in the
   `SET LOCAL ROLE` describe of `tenant-connection.service.integration-spec.ts` — a
   schema-qualified read AND a write against another tenant's schema both fail with
   `permission denied for schema` under the tenant's own role, with a same-schema positive control.
- [x] **Role catalog is Super Admin only** (2026-08-21) — `GET/POST /roles` (the shared global
      catalog behind the platform console's Global Catalog screen) previously required
      `master-data.manage`, which is always-on for customers, so any hospital admin could create
      roles via the API even though the screen is platform-only. New `rbac.manage` permission
      mapped to **Super Admin only** (and not in the always-on list) now gates both endpoints;
      hospital admins map (assign) roles to users through the tenant-scoped `/accounts/roles`
      picker instead. Seeded live via `nx run api:seed-rbac` (idempotent); verified live
      (superadmin 200/201, demoadmin 403 `Missing required permission: rbac.manage`). Backend
      suite 626 passed. See `Development-Standards.md` §44.
- [x] **Platform-console gaps: password reset, role revocation, tenant history** (2026-08-21) —
      from the platform-screen review: `POST /accounts/:id/reset-password` (forgotten-password
      recovery — generated one-time password or admin-supplied temp, always forces a change and
      clears lockout); role chips on user detail can now revoke a specific assignment, guarded so
      the **last Super Admin in the platform tenant can never be removed** (platform lockout
      prevention); tenant detail gained a "Platform history" panel (audit events per tenant via a
      new `recordId` audit filter). Building it exposed + fixed an audit bug: the subscriber
      derived recordIds from a hardcoded `entity['id']`, so every `tenants` audit row had an
      empty recordId (Tenant's PK is `hospitalId`) — now resolved from TypeORM PK metadata.
      Live-verified (reset → 403 must-change → login; revoke-to-last → 400; tenant history
      returns the provision event with its hospitalId). Backend suite 636, frontend 304. See
      `Development-Standards.md` §45.
- [x] **Global catalog edit + deactivate; department catalog platform-only** (2026-08-21) — the
      catalog was create-only: `PATCH /roles/:id` (description/priority, name immutable),
      `PATCH /roles/:id/deactivate|reactivate` (soft-remove: pickers + new assignments stop
      offering it, existing assignments keep working; Super Admin can never be deactivated), and
      the same edit/deactivate for `/catalogs/departments`. Also closed the second
      `master-data.manage` hole: department catalog endpoints moved to `rbac.manage`
      (Super Admin only) — a hospital admin with `master-data.manage` gets 403 on every catalog
      endpoint now. Live-verified (role create/edit/deactivate hidden from the demo picker /
      reactivate, Super Admin deactivate 400, dept catalog edit/deactivate, demoadmin 403).
      Backend suite 646, frontend 317. See `Development-Standards.md` §46.
- [x] **Tenant deletion & retention** (2026-08-21) — policy chosen: archive (soft-delete,
      reversible, data kept, login blocked) + purge (irreversible, archived-only, typed
      hospitalId confirmation, drops schema/role/registry row, recorded in the platform audit
      trail) + no auto-purge. Also fixed the **suspend-never-blocked-login bug** found on the
      way: login/refresh now gate on tenant status (suspended/archived → 403 tenantInactive /
      refresh invalidToken). Live-verified: suspend → login blocked, archive → blocked,
      restore → active, purge guards (active refused, wrong confirm refused) + schema/role/row
      gone, audit delete record survives, demo unaffected. Backend suite 653, frontend 320.
      See `Development-Standards.md` §47.
- [x] **Prod compose secrets are hardcoded, not env-required.** **Resolved (2026-09-03):** every
      secret-bearing field across all 6 services (`POSTGRES_PASSWORD`/`DB_PASSWORD`,
      `MINIO_ROOT_USER`/`PASSWORD`, `OBJECT_STORAGE_ACCESS_KEY`/`SECRET_KEY`, `JWT_SECRET`) now
      uses `${VAR:?Error: VAR environment variable is required}` mandatory interpolation instead
      of a literal plaintext default (`hospital_db_pwd`, `hospital_dev_password`,
      `dev-secret-key-at-least-32-chars-long-12345`) — verified with `docker compose config` both
      with the vars set (parses clean) and unset (fails immediately with the required-variable
      error, doesn't silently start). MinIO's bootstrap creds now derive from the same
      `OBJECT_STORAGE_ACCESS_KEY`/`SECRET_KEY` the API already required at boot (one source of
      truth, matching what `Deployment-Guide.md` §10 already claimed but the compose file didn't
      actually do — it had no `${VAR}` interpolation at all, so the documented `.env` file was
      never actually reaching the containers). `Deployment-Guide.md` §3's `.env` template updated
      to list `OBJECT_STORAGE_ACCESS_KEY`/`SECRET_KEY`, which it hadn't before. **Operational
      note, not yet actioned:** because the compose file never read `.env` for these fields before
      this fix, the live `newgenworks.in` deployment (§9) has been running on the literal hardcoded
      values above, not whatever the server's `.env` contains — those values are also in this
      repo's git history. Rotating the live DB/MinIO/JWT secrets on that server is a follow-up the
      human partner needs to do (and is outside what an agent should do unilaterally against a
      shared production box). Found in the 2026-09-03 external review.
- [x] **Public schema over-grant on tenant roles.** **Resolved (2026-09-03):** migration
      `0093-initial-platform-schema.ts:429-430`'s `REVOKE USAGE ON SCHEMA public FROM PUBLIC;
      GRANT ALL ON SCHEMA public TO PUBLIC;` was a raw pg_dump artifact that self-contradicted (the
      second statement undid the first and added `CREATE` on top) — since 0093 is an immutable
      squashed baseline (never hand-edited), fixed via a new appended migration,
      `0099-restrict-public-schema-grants.ts` (`RestrictPublicSchemaGrants4000000000001`, first
      platform migration since the squash — starts a new "4-prefix" sort-key block, distinct from
      the tenant side's "3-prefix" block, per `index.spec.ts`'s global-uniqueness check), which
      revokes `ALL` and re-grants only `USAGE` to `PUBLIC`. `PUBLIC` is a pseudo-role covering
      every role including future ones, so this one statement pair closes the gap for every
      already-provisioned tenant role too — no per-tenant backfill loop needed (confirmed live:
      `\dn+ public` now shows `=U/pg_database_owner`, USAGE only, no CREATE). `USAGE` deliberately
      kept, not fully revoked, so `gen_random_uuid()` (installed into `public` by 0093's
      `CREATE EXTENSION pgcrypto`, and what every tenant table's `id uuid DEFAULT gen_random_uuid()`
      depends on via the `search_path` fallback) still resolves. 2 new pinning tests in
      `tenant-connection.service.integration-spec.ts` (CREATE on public now denied; USAGE-based
      resolution still works); full suite green. Found in the 2026-09-03 external review.

## Phase 2 — Guardrails while the backlog grows

4. [x] **Nx module-boundary lint** (new-features.md #3) — done: `@nx/enforce-module-boundaries`
   tags the 4 real Nx projects, `eslint-plugin-boundaries` tags the domain folders inside
   `apps/api`, both wired into CI via the `lint` target.
5. [x] **Deployment path + runbook fixes** (new-features.md #4 + #17) — done: `Deployment-Guide.md`
   and `Runbook.md` now match the real env var names, build output path, start command, and
   migration behavior (not automatic; platform vs. tenant migrations; `migrate-tenants` target);
   **Update (2026-08-20):** the two formerly-outstanding claims are both closed — the standalone
   migration runners work outside Jest (see the "Dependencies" section; `Development-Standards.md`
   §26) and the repo now ships a production `Dockerfile` + `docker-compose.prod.yml` (Postgres +
   Redis + MinIO + API with a published port, plus a one-shot `migrate` service); `Deployment-Guide.md`
   documents the containerized path. Also fixed the Runbook's `afterTransactionCommit`/rollback-sandbox claims, which
   don't exist anywhere in the codebase.
- [x] **Unpaginated endpoints audit.** **Resolved (2026-09-03):** all 9 flagged list endpoints
      (`GET /vitals/patient/:patientId`, `GET /inventory/sub-categories/:subCategoryId/items`,
      `GET /inventory/categories/:categoryId/sub-categories`, `GET /inventory/vendors`,
      `GET /departments`, `GET /wards`, `GET /wards/:wardId/beds`, `GET /tenants`,
      `GET /platform/billing/subscriptions`) now use `@hospital/pagination`'s
      `PaginationQueryDto`/`paginate()`, returning `PaginatedResponseDto<T>`. Frontend: the two
      with a real unbounded-growth story (vitals-by-patient, inventory items-by-subcategory) and
      the remaining catalog/dropdown-style ones (departments/wards/beds/vendors/sub-categories/
      tenants) all keep their existing `Observable<T[]>` API-service signatures — each service
      requests `limit: 100` and unwraps `.data` internally, so no consuming component changed;
      `GET /platform/billing/subscriptions` has no frontend consumer yet, backend-only fix.
      Every internal backend caller (`seed-demo-data.ts`, 5 service-level + 2 controller-level
      integration specs) updated for the new response shape; 2 specs needed an explicit
      `limit: 100` where the same suite/file provisions enough rows across its own test run to
      push a just-created one past the default page-1 window. See `Development-Standards.md`
      §134. Found in the 2026-09-03 external review.
- [x] **Reporting event outbox pattern.** **Resolved (2026-09-03):** `PersistingReportingEventPublisher`
      and `PersistingAuditEventPublisher` previously wrote `reporting_events`/`audit_records` on a
      dedicated connection deliberately separate from the business transaction that triggered them
      — protecting that transaction from a reporting/audit SQL failure, but at the accepted cost of
      an orphan row if the business transaction later rolled back for an unrelated reason (both
      publishers' own doc comments called this out as a deliberate tradeoff, not an oversight — the
      2026-09-03 external review flagged it as a gap worth closing anyway). Both now write to a new
      tenant-scoped `outbox_events` table (migration `0103`) on the SAME manager as the business
      transaction instead, guaranteeing the two commit or roll back together; a separate
      `outbox-dispatcher` compose service (own container, own connection, polls every
      `OUTBOX_POLL_INTERVAL_MS`) drains `Pending` rows across every provisioned tenant and
      materializes them into `reporting_events`/`audit_records`. Scope covers both publishers (the
      review named only reporting, but audit had the identical tradeoff with an identical fix
      shape). **Product-visible consequence:** the Reporting Dashboard and audit trail are now
      eventually consistent (lag up to the poll interval, default 5s) rather than real-time — see
      `Deployment-Guide.md` §9. See `Development-Standards.md` §140 for the three bugs this fix's
      own full-suite run and tests caught: a platform-admin action (subscribing a tenant to a
      billing package) 500ing because every JWT carries a `hospitalId` claim regardless of whether
      the request is tenant-scoped or platform-admin, making that field an unreliable gate for
      "should this write attempt the tenant-scoped `outbox_events` table" — fixed with a direct
      `current_schema()` check instead — plus a connection-release-ordering leak in the
      dispatcher's failure path and a missing rollback guard on an early return in `processRow`.

## Phase 3 — Production-readiness ops

6. [x] **Observability stack** (new-features.md #10) — **structured logging only**, done: JSON
   logs via `nestjs-pino`, tagged with `tenantId`/`accountId`/`correlationId` automatically via a
   pino `mixin` reading `TenantContextService`, redaction backstop for known-sensitive keys. The
   **Prometheus metrics shipped 2026-08-20** (`@hospital/observability` MetricsService +
   `GET /metrics`, unauthenticated-by-design for scrapers, aggregate counters only): default
   process metrics + an HTTP histogram/counter labeled method/route/status/tenant, wired via an
   in-process middleware; `deploy/prometheus.yml` + a `prometheus` service in
   `docker-compose.prod.yml`; 4 tests. **Still not done:** OpenTelemetry tracing, Grafana/Loki
   dashboards and alert rules — these are what item 9 (load testing) and staging auth/isolation
   work should wait on.
7. [x] **Connection pooling/tenant limits** (new-features.md #9) — **global pool max + statement
   timeout only**, done: `DB_POOL_MAX` (default 20), `DB_STATEMENT_TIMEOUT_MS` (default 30000ms) on
   the main `DataSource`. Per-tenant caps (needs PgBouncer) and tenant-tagged metrics/alerts (needs the
   observability stack deferred out of item 6) are **not done**.
8. [x] **Backup/restore runbooks** (new-features.md #6) **+ hardware failure recovery plan**
   (new-features.md #7) — done: `scripts/backup-db.sh` (nightly `pg_dump -Fc`, S3-compatible
   India-region offsite target, 30-day retention), full + per-tenant restore procedures and a
   monthly restore-drill procedure in `Runbook.md`, and a Hostinger-VPS-path hardware-failure
   recovery runbook (~4h target RTO). Scoped to the VPS hosting path only — `PRD.md` §12 open
   question #1 (self-owned server vs. VPS) is still unresolved. **Continuous WAL/PITR and a
   self-owned-server recovery variant done (2026-08-25):** `Runbook.md` §5 documents
   `archive_mode`/`archive_command`/`archive_timeout` config, base-backup, and
   `recovery.signal`/`restore_command`/`recovery_target_time` restore-to-a-point-in-time
   procedure (opt-in, not yet enabled/drilled in any environment); §6 documents how hardware
   recovery differs on self-owned hardware (no provider snapshot — needs a cold spare or an
   accepted longer RTO; own network/power dependency; own OS/Docker provisioning), pending the
   §12 decision. **Not done:** naming a real owner/escalation contact — asked the human,
   explicitly deferred rather than left as an oversight.
9. **Reference server sizing + load test** (new-features.md #8) — only meaningful once
   observability (item 6) and pooling (item 7) are in place to measure against.
- [x] **Audit-subscriber connection pool contention.** **Resolved (2026-09-03):** unlike
      `ReportingSubscriber` (already isolated on its own `REPORTING_DATA_SOURCE` pool, see item 6),
      `PersistingAuditEventPublisher` called `runInTenantSchema()` with no override, taking a
      second connection from the same main pool (item 7, max 20) while the triggering business
      transaction still held its own. Fixed by mirroring the reporting pattern exactly: a new
      `audit-data-source.ts` (`AUDIT_DATA_SOURCE` token, `max: 3`/`connectionTimeoutMillis: 2000`,
      maps only `AuditRecord`), wired into `AuditModule` via an async factory provider +
      `onModuleDestroy` cleanup, injected into `PersistingAuditEventPublisher` and passed as
      `runInTenantSchema`'s second argument. 3 new pinning tests (dedicated pool config, routing
      through the dedicated pool not the main one, fails-fast-on-exhaustion) added to
      `persisting-audit-event-publisher.integration-spec.ts`; full suite green. See
      `Development-Standards.md` §132. Found in the 2026-09-03 external review.
- [x] **Global exception filter + correlation-id response header.** **Resolved (2026-09-03):**
      `apps/api/src/common/filters/global-exception.filter.ts` (`GlobalExceptionFilter`, registered
      via `app.useGlobalFilters` in `main.ts`) passes any `HttpException` through unchanged — every
      existing per-service `QueryFailedError` handler (role-management, appointments, lab-catalog,
      pharmacy-dispensing, accounting, ...) keeps working exactly as before — and maps two named
      Postgres SQLSTATE codes (`57014` statement timeout → 504, `23505` unique violation → 409) as
      a last-resort safety net for anything that reaches it uncaught; anything else still logs and
      returns a generic 500, just with a consistent `{statusCode, message}` body instead of Nest's
      default. `TenantContextMiddleware` now calls `res.setHeader('x-correlation-id', ...)` right
      after resolving the id (client-supplied or generated), so it lands on both success and error
      responses; `main.ts`'s CORS config gained `exposedHeaders: ['x-correlation-id']` so a browser
      client can actually read it (`allowedHeaders` alone only governs request headers). 11 new
      tests (7 unit on the filter, 4 integration proving real end-to-end wiring) plus 1 new test on
      the middleware's existing spec; all 7 tests in that spec needed a `setHeader`-mocking `res`
      fixture since they'd previously passed a bare `{}`. See `Development-Standards.md` §135.
      Found in the 2026-09-03 external review.
- [x] **Backup script/Runbook point at dev compose, not prod.** **Resolved (2026-09-03):**
      `scripts/backup-db.sh`'s `COMPOSE_FILE`/`POSTGRES_SERVICE` defaults now target production
      (`docker-compose.prod.yml`/`postgres`, the compose **service name** — not the
      `hospital-postgres` container name, which `docker compose exec` doesn't take), overridable
      for a local dev-compose test run; this matches the script's actual primary use (the
      unattended nightly cron entry on the deployed host, which never overrides these vars).
      `Runbook.md`'s full-database restore, per-tenant restore, monthly restore-drill, and PITR
      base-backup sections all updated the same way — the restore-drill intentionally still runs
      against the real production Postgres instance (proving a real prod backup restores on the
      real prod Postgres version/config), just into a throwaway `restore_drill_scratch` database,
      never the live `hospital_db`. Item 8 above already documents the backup/restore *procedure*
      as done; this was a naming-mismatch correction on top of it, not a new capability — a prod
      restore following the Runbook literally before this fix would have targeted the wrong
      compose file/service entirely. `Deployment-Guide.md`'s env-var table corrected to match.
      That "Not done" gap — no automated nightly backup cron container in
      `docker-compose.prod.yml` itself — is **now resolved (2026-09-03)** too: a `backup` service
      (built from `deploy/backup/Dockerfile`, entrypoint `scripts/backup-cron-entrypoint.sh`)
      connects to `postgres` directly over `hospital-network` and runs the same dump/validate/
      gzip/prune/optional-S3-upload sequence as `backup-db.sh` on its own internal schedule
      (`BACKUP_HOUR_UTC`, default 02:00 UTC) — no host cron entry or access to the host running
      compose required. Comes up automatically with the rest of the stack via `restart: always`;
      a failed run logs and retries at the next scheduled time rather than crash-looping the
      container. Host cron + `backup-db.sh` remains documented as the alternative for deployments
      that don't want an always-on container for this. See `Deployment-Guide.md` "Backup
      Configuration" (both paths documented, pick one) and `Runbook.md` §5. Found in the
      2026-09-03 external review.

## Phase 4 — Complete near-finished features

10. [x] **Reporting dashboard read APIs** (new-features.md #13) — done: `GET /reporting/events`
    (filterable/paginated list), `GET /reporting/dashboard/event-counts` and
    `GET /reporting/dashboard/revenue` (daily aggregations), all gated by a new `reporting.read`
    permission wired to `Super Admin`/`Hospital Admin`/`Auditor/Compliance` (the latter's first-ever
    permission grant). **CSV export shipped 2026-08-20** (RFC 4180 serializer +
    `GET /reporting/events/export.csv` whole-set capped at 10000 rows + `GET /reporting/dashboard/revenue/export.csv`,
    both reporting.read-gated with attachment headers; 5 tests). **PDF export shipped
    2026-08-22:** `GET /reporting/events/export.pdf` (same filter shape as the CSV sibling,
    10000-row cap, `reporting.read`-gated, `application/pdf` attachment) reuses the shared
    `@hospital/pdf` lib — a landscape events table via a pure, unit-tested document builder
    (`reporting-events-pdf-document.ts`), matching the Lab/Radiology report builders' brand/style
    vocabulary. 6 new tests (3 pure builder + 3 export). See `Development-Standards.md` §49.
- [x] **Billing: invoice PDF/print.** **Resolved (2026-09-03):** `GET
      /billing/invoices/:id/invoice.pdf` (`billing.read`-gated, `Content-Disposition: inline`)
      renders a patient invoice/receipt PDF via a new `InvoiceExportService` + pure
      `buildInvoicePdfDocument` builder, mirroring the Lab/Radiology report PDF pattern — kept off
      `InvoicesService`'s own constructor (directly `new`'d in 4 integration specs) per
      Development-Standards.md §131's pattern. Frontend: a "Print Invoice" button on the invoice
      detail screen opens it via `openPdfBlobInNewTab` (view/print, not a forced download),
      matching the Lab requisition detail screen's "View Report" button. 6 new tests (4 pure
      builder, 2 integration on the backend; 2 more on the frontend component); full suites green.
      Found in the 2026-09-03 external review.
- [x] **GST IGST / place-of-supply split** (new-features.md #20, partial). **Resolved
      (2026-09-03):** every taxed line used to split 50/50 into CGST+SGST unconditionally —
      inter-state supplies were invoiced incorrectly (should charge IGST alone, no CGST/SGST, same
      total rate). New `patient_addresses.stateCode` (2-digit GST code, mirrors the pre-existing
      `billing_settings.stateCode`) + a pure `splitGstTax()` helper + `InvoicesService
      .isInterStateSupply()` now determine place of supply by comparing the two; both the manual
      invoice path (`create()`) and the shared auto-capture tail (`postChargeCapture`, behind Lab/
      Radiology/Pharmacy completions and the pharmacy walk-in sale) use it. The determination is
      snapshotted onto `Invoice.isInterStateSupply` at invoice-creation time, not recomputed per
      line — a charge-capture invoice can accumulate lines across several separate completions
      while it stays open, and without the snapshot a patient's address changing mid-invoice could
      leave one invoice with a mix of CGST+SGST and IGST lines, which isn't a valid GST document (a
      high-effort review caught this before it shipped — see Development-Standards.md §141). New
      `invoice_items.igstAmount` column; invoice PDF/export gained an IGST column alongside
      CGST/SGST. Migration `0104`; 4 new backend tests plus a pure unit spec for the split helper.
      **Not done — explicitly out of scope for this pass:** no staff-console UI field to enter a
      patient's `stateCode` (API-only for now — the feature has no effect on real traffic until
      addresses actually carry a code; needs a `PatientAddress` frontend model + form field), no
      states-master-catalog/validation beyond the 2-digit format regex (a typo'd code silently
      flips the tax treatment), and — per new-features.md #20's original scope — HSN/SAC-driven
      rate lookup and GSTR-1/3B-ready reporting remain unbuilt (this item covers only the IGST/
      place-of-supply slice). Found in the 2026-09-03 external review.

## Phase 5 — New platform capabilities

11. [x] **Redis integration** (new-features.md #11) — **Redis container + rate limiting only**,
    done: `docker-compose.dev.yml`'s `api-redis` service, `@nestjs/throttler` with a Redis-backed
    storage adapter, global 100/60s default plus a stricter 5/60s override on
    `POST /auth/login`/`POST /auth/refresh`. **Not done:** permission cache (deferred — the
    existing JWT-embedded-permissions mechanism already bounds staleness to 15 minutes without
    Redis; `PRD.md` §6.2 corrected to describe this instead) and master-data read-through cache
    (deferred, no driving need yet).
12. [x] **MinIO/object storage integration** (new-features.md #12) — done: `@hospital/object-storage`
    library (MinIO client + tenant-namespaced key policy, single shared bucket per PRD.md §9.1),
    local dev MinIO container. **Not done:** upload/download REST endpoints (deferred — domain
    modules consume `ObjectStorageService` directly instead) and an actual backup script (deferred —
    `Runbook.md` §7 documents the policy for when one exists). **First real consumer shipped
    2026-08-21:** Lab and Radiology verified-report PDF export mirrors each rendered PDF to
    `reports/lab/<requisitionNumber>.pdf` / `reports/radiology/<requisitionNumber>.pdf`
    (best-effort — the completing workflow never rolls back if the mirror fails).
13. [x] **India compliance roadmap** (new-features.md #14) — product-scoping work, not blocking
    engineering. **Done 2026-08-22:** `india-compliance-roadmap.md` — a 9-item gap checklist
    (DPDP Act consent/data-subject-rights/breach-notification, medical-records retention,
    disease-reporting, PM-JAY, ABHA, ESI/PF) with current-state, modules-touched, and a priority
    signal per row, plus a "what's already in place" inventory (data residency, audit trail,
    log redaction, tenant archive/purge as an erasure primitive, DB-level tenant isolation, GST
    invoicing) and a note that GST landed inline in Billing rather than as the PRD's originally
    envisioned separate India Compliance Adapter module. No code changes — a scoping document, to
    be pulled from when a real requirement (tenant ask, accreditation audit, regulator change)
    makes one of its rows actionable.
14. [x] **Platform (Super Admin) console above tenants.** Super Admin accounts moved out of the
    `demo` hospital into a reserved `__platform` system tenant; `staff-console` split into a platform
    console (`/platform/*`, `PlatformShell`) and the tenant console (`AppShell`), guarded by
    `platformGuard`/`tenantGuard` and reached at `admin.*` vs. the bare host. Platform users have no
    access to tenant data — enforced structurally by JWT-derived schema resolution, not by new
    per-endpoint guards. Spec: `new/docs/superpowers/specs/2026-08-13-platform-superadmin-console-design.md`.
    Plan: `new/docs/superpowers/plans/2026-08-13-platform-superadmin-console.md`.
15. [x] **SaaS packages / edition tiering** (product decision 2026-08-21) — a package is a curated
    set of module permission groups; tenant creation picks one so only those features are
    available. Basic (14 modules — the **MVP launch tier**, incl. radiology, employee, payroll) →
    Standard (+25: ward-supply, nursing, OT, maternity, CSSD, vaccination, fixed-assets, helpdesk,
    marketing, SSU, fraction) → Enterprise (+28: insurance, accounting, Document & Print).
    Implemented as **resolution-time gating**: `packages` catalog table (public schema, seeded by
    migration `0048`, with `tenants.packageCode` FK, default 'basic'; pre-existing tenants
    grandfathered to 'enterprise'), `PackagesService.filterPermissions()` applied at
    login/refresh so a tenant's JWTs only carry in-package permissions — 403 via the existing
    PermissionGuard and permission-driven console menus, no per-request machinery, no data
    partitioning. `POST /tenants` accepts `packageCode` (validated; 400 on unknown), `GET /packages`
    lists the catalog, `PATCH /tenants/:hospitalId/package` upgrades/downgrades (takes effect at
    next login/refresh — in-flight JWTs keep their list until expiry, same staleness as role
    changes). Platform tenant (`__platform`) is never filtered; unknown codes fail open. 12 new
    integration tests incl. end-to-end login JWT assertions. See `Development-Standards.md` §38.
    **Not done:** the platform console's package picker in the tenant-creation form (frontend repo)
    and a self-serve upgrade path (backend is ready; product chose platform-admin-only changes).
    **Package-driven provisioning closed (2026-08-21):** packages now name `defaultRoleNames`
    (Basic = 11 operational roles, Standard + Helpdesk Agent, Enterprise + Patient; Super Admin
    never auto-enabled); provisioning auto-enables them (no role picker) and package changes
    add-only reconcile the new package's roles. The provision form only asks hospital name/id +
    package, and surfaces backend errors instead of failing silently (the reported "didn't create,
    no error" was the modal swallowing the failure). Two real bugs found and fixed on the way: the
    `Tenant.roles` ManyToMany cascade silently no-oped (tenant_roles stayed empty; now inserted
    explicitly), and the audit subscriber wrote global-entity audit rows through the caller's
    transaction with `search_path=public` — which poisoned tenant creation once the legacy
    `public.audit_records` was cleaned up (now always written on a dedicated connection into the
    operator's schema). See `Development-Standards.md` §40.
- [x] **Platform subscription/billing (option 2)** (2026-08-21) — the platform's own SaaS billing
      for hospital tenants: `platform-billing` module (public schema, migration `0051`,
      `system-admin.tenants.manage`-gated) manages per-tenant `subscriptions` (package, billing
      cycle, denormalized price-per-cycle, current period) and `subscription_invoices` (manual
      issue against the current period, one open invoice per period, mark-paid advances the
      period — the renewal mechanism). Prices live on `PACKAGE_CATALOG` (`priceMonthly`/
      `priceAnnual` per edition). Frontend: a Billing panel on the platform console's tenant
      detail page (subscription card + invoices table, Subscribe/Update-cycle/Cancel/Issue
      Invoice/Mark Paid), backed by a dedicated `SubscriptionsApiService`. Live-verified end to
      end against the demo tenant (subscribe → issue ₹4,999 invoice → duplicate 409 → mark paid,
      period advanced → cancel). See `Development-Standards.md` §48. **Not done:** a self-serve
      upgrade/payment path (product chose platform-admin-only, manual invoicing — same ruling as
      package changes), and seeding a demo subscription in `seed-demo-data.ts`.
16. [x] **DPDP Act 2023 consent capture (registration/treatment/marketing)** — **done
    (2026-12-31):** tenant-scoped `patient_consents` table (migration `0107`, one never-deleted
    current-state row per patient + purpose, `granted`/`grantedAt`/`withdrawnAt`, audit columns,
    DB check constraints, unique patient+purpose index). `POST /patients` accepts an optional
    `consents` array stored in the same transaction as the patient; `GET /patients/:id/consents`
    (`patients.read`) and `PUT /patients/:id/consents` (`patients.update`) read/update existing
    decisions. Registration dialog has three explicit opt-in checkboxes (nothing pre-granted);
    patient-list shield action opens a consent-management dialog with recorded timestamps. See
    `Development-Standards.md` §144. **Not done deliberately:** data-sharing consent, exact
    notice-text/version storage, marketing-send enforcement (no outbound sender exists), and
    patient-portal self-service. See `india-compliance-roadmap.md` #1.
17. [x] **OpenAPI contract check between NestJS Swagger and frontend API services** — **done
    (2026-12-31):** shared `openapi-document.ts` now feeds `main.ts`, `api:openapi` (writes
    `swagger.json`), and `api:openapi-contract`; the checker scans all frontend
    `*-api.service.ts` literal `apiClient` calls and fails on missing method/path operations or
    non-literal paths. Pure scanner specs + live AppModule integration spec
    (`api-contract.integration-spec.ts`, local-combined-workspace only). Deliberately
    operation-level, not schema-field-level — Swagger DTO schemas are currently empty without
    `@ApiProperty()` decorators. See `Development-Standards.md` §145.

## Phase 6 — Product module backlog

Follow the PRD's own phase ordering as-is:

- Phase 2:
  - [x] Lab/LIS core pipeline (test catalog, requisition/sample tracking, result entry,
        single-level verification) — done. ~~report/PDF export~~ **closed 2026-08-21:** verified
        reports export as PDF via the `@hospital/pdf` platform lib (pdfmake 0.2.20 UMD + bundled
        Roboto vfs) at `GET /lab/requisitions/:id/report.pdf` (Verified-only, `application/pdf`,
        mirrored to object storage under `reports/lab/<requisitionNumber>.pdf`); unit + endpoint
        integration tests assert `%PDF-` magic bytes and the 409 pre-verification guard. **Not
        done:** machine/instrument (LIS) integration, external lab send-out, government
        disease-reporting mapping, multi-level verification, result amendment history/audit trail
        (corrections currently overwrite in place with no version row — acceptable for now since
        only pre-verification edits are allowed, but named explicitly rather than left silent) —
        each a distinct future item. ~~`OrderItem.status` never advancing when its lab requisition
        is verified~~ **closed 2026-08-20:** verification now routes through
        `OrdersService.completeItemInTransaction`, so the `OrderItem` advances to `Completed` at
        the same time (the ordering doctor gets the signal from the Order module).
  - [x] Radiology core pipeline (imaging catalog, requisition/scan tracking, single-field report
        entry, single-level verification) — done. ~~PDF export~~ **closed 2026-08-21:** verified
        reports export as PDF via the shared `@hospital/pdf` lib at
        `GET /radiology/requisitions/:id/report.pdf` (Verified-only, `application/pdf`, mirrored
        to object storage under `reports/radiology/<requisitionNumber>.pdf`). **Not done:** image
        attachment (`@hospital/object-storage` integration), film type/quantity billing tracking,
        DICOM integration (confirmed a wholly separate old-system domain — its own models, own
        controller), report template HTML rendering, result amendment history/audit trail — each
        a distinct future item. ~~`OrderItem.status` never advancing on verification~~
        **closed 2026-08-20:**
        Radiology verification also routes through `OrdersService.completeItemInTransaction` (same
        fix as Lab's). Request-body validation for the required workflow
        fields (`reportText`, `reportEnteredBy`, `scannedBy`, `verifiedBy`) is now enforced by
        explicit service-layer guard clauses plus database CHECK constraints (added in a final-review
        fix), closing a gap where an empty/malformed request body could previously have produced a
        `Verified` report with NULL text/author.
  - [x] Inventory Item A — procurement pipeline (item category/sub-category/item/vendor catalog,
        purchase order create/read/cancel, goods receipt, stock balance query) — done. **Not
        done:** RFQ/Quotation, two-phase unconfirmed stock staging, store/location dimension,
        vendor accounting fields (TDS/ledger/credit period), donations/returns/write-offs,
        multi-store/currency/fiscal-year masters, formal PO approval workflow — each a
        distinct future item.
  - [x] Inventory Item B — requisition/dispatch pipeline (department-based stock requisition
        create/read/cancel, FEFO-ordered locked fulfillment against `stock_balances`, requisition
        status machine `Pending` → `PartiallyFulfilled`/`Fulfilled`, with `Cancelled` from
        `Pending`) — done; see `Development-Standards.md` §17. **Not done:** store-to-store/
        sub-store routing (no store/location dimension exists yet — same scope cut as Item A),
        multi-level verification/approval chains (fulfillment is single-step, no approval gate
        before a requisition line is dispatched), fixed-asset dispatch tracking (this pipeline
        covers consumable stock only), "direct dispatch" (there is no way to decrement stock
        without first creating a requisition record), manual batch selection (FEFO — nearest
        expiry first — is the only supported fulfillment strategy, with no override to pick a
        specific batch), and a clean close-out path for a stuck requisition (a requisition with
        any line fulfilled can never be cancelled — matches Item A's PO
        cancel-only-from-`Ordered` rule exactly, so this isn't an Item B-specific defect — meaning
        a requisition with one line that can never be fully filled, e.g. an item gets
        discontinued mid-fulfillment, has no path out and sits at `PartiallyFulfilled`
        indefinitely; needs a future "close/write-off a stuck requisition" item) — each a distinct
        future item if ever needed. **With both Item A and
        Item B complete, Inventory as a whole is positioned to unblock Pharmacy** (the next Phase 6
        item, which depends on a working stock pipeline).
  - [x] Pharmacy — prescription dispensing pipeline (order-routed dispensing create/read/cancel
        against `OrderItem`s with `itemType='Pharmacy'`, race-safe duplicate-dispensing prevention,
        FEFO-ordered locked stock decrement against the same `stock_balances`/`stock_batches`
        tables Inventory Item B uses, two-step status machine `Pending` → `Dispensed`, with
        `Cancelled` from `Pending`) — done; see `Development-Standards.md` §18. Walk-in/OTC sales
        are **now resolved (2026-09-03):** `PharmacyDispensingService.createWalkInSale` +
        `POST /pharmacy/dispensings/walk-in-sale` (`pharmacy.dispensing.dispense`-gated, same
        permission `dispenseDrug` uses) — a single atomic call (no separate create-then-dispense
        step, since there's no clinical order to wait on) that creates an already-`Dispensed`
        record with `orderItemId` null, decrements stock via the same FEFO pipeline, and captures
        a billing charge directly (`InvoicesService.captureChargeForWalkInPharmacySale`) — unlike
        order-routed dispensing's best-effort charge capture, an unpriced item here throws and
        rolls back the whole sale, since the sale IS the billing event. `reverseDispensing` also
        voids that charge (`voidWalkInPharmacySaleCharge`) for the walk-in path only, since
        `createReturn` refuses to run against an invoice with no recorded payments — the common
        state seconds after a walk-in sale. Migration `0102`; 7 new dispensing-service tests.
        **Not done, deliberately deferred:** item scoping (any active, priced `InventoryItem` is
        walk-in-sellable — a doctor's order is what implicitly scopes the order-routed path, and
        there's no equivalent "is this catalog item pharmacy-sellable" concept yet; needs a real
        flag/sub-catalog, not solved here), a separate dispensing-verification step (unlike Lab/
        Radiology's three-step create→enter→verify shape, dispensing is only create→dispense, no
        second-actor sign-off), a pharmacy-specific drug catalog (generic name, dosage form,
        strength, controlled-substance flag — a drug is just an `InventoryItem`, same catalog
        Inventory Item A built), rack/bin physical location tracking, credit billing/credit
        notes/supplier ledger, narcotic/controlled-substance regulatory logging, and provisional
        IPD consumption billing — each a distinct future item if ever needed. Found in the
        2026-09-03 external review.
  - DICOM — not started (confirmed a wholly separate PACS-facing domain in the 2026-08-14
    review). **Scoping note done (2026-08-25):** see
    `new/docs/superpowers/specs/2026-08-25-dicom-scoping-design.md` — open questions on
    ingest path, storage (proposed: reuse `@hospital/object-storage`/MinIO, not blob-in-DB
    like the legacy PACS DB), link to Radiology requisitions, and viewer scope. No code yet;
    blocked on human picking scope answers. **Ward Supply is done (2026-08-20):** ward sub-store stock
    ledger — receive/consume transactions, per-department+item balances (atomic upsert),
    consumption optionally tied to patient/admission, actor-derived performedBy. Permissions
    `ward-supply.read`/`ward-supply.manage` → Nurse, Hospital Admin, Super Admin. Migration
    `0036`; 9 tests. Future items: auto-posting fulfilled Inventory requisitions into ward
    balances (needs the store/location dimension), ward-to-ward transfers.
- **Frontend feature pages (2026-08-20, separate repo `frontend/`):** the tenant console's missing
  pages are now built and routed — Lab/LIS (requisitions workflow + test catalog), Radiology
  (requisitions workflow + imaging catalog), Pharmacy (dispensing + dispense), Inventory (items,
  purchase orders, stock requisitions with fulfillment), Admissions/ADT (transfer/discharge +
  discharge summaries), Orders (place + detail), and Reporting (dashboard + events). 249 frontend
  tests pass; production build succeeds (commit `b89ad01` in the frontend repo). **Correction
  (2026-08-22):** a notifications page (list + mark-read/mark-all-read + the shell's notification
  bell wired to `GET /notifications/summary`) and vitals/encounters pages (patient-scoped vitals
  entry; notes/diagnoses/prescriptions tabs) turned out to already be built and routed too — this
  line was stale, found and corrected while picking up `claude-code-tasks.md` 2.6. **Patient-portal
  Phase 1 backend done (2026-08-23):** patient login + read-only self-scoped records (appointments,
  invoices, prescriptions, lab/radiology results) — see `claude-code-tasks.md` 2.6 and
  `Development-Standards.md` §62. **Not built:** the `patient-portal` frontend app scaffold, and
  Phase 2-4 (booking, payment, messaging) — each a distinct follow-up needing its own scope
  confirmation, payment additionally blocked on a gateway-vendor decision.
- Phase 3: Verification — not started (its payer/eligibility checks substantially overlap the
  insurance module's `checkCoverage`). **Fixed Asset**, **Insurance & Claims**, and **Accounting**
  are done for their MVP scopes.
  done for their MVP scopes.
  - **Insurance & Claims (2026-08-20):** `insurance` module — payer master (Government/Private),
    patient insurance policies (coverage window, sum insured, copay, eligibility check
    `GET /insurance/policies/:id/coverage`), and a claims lifecycle linked to invoices
    (Draft -> Submitted -> Approved -> Paid / Rejected, auto `CLM-…` numbers, actor-derived
    submitter/processor per §25, row-locked transitions). Permissions `insurance.read`/
    `insurance.manage` wired to Billing/Accounts Staff, Hospital Admin, Super Admin. Migration
    `0034`; 8 integration tests. Not done (future items): external referrals
    (`ExtReferralModels`), PM-JAY/Medicare-specific claim formats (deferred to the compliance
    adapter per PRD §5.7), payer-side settlement reconciliation. **Frontend page shipped
    2026-08-22** (separate repo `frontend/`): a Payers/Policies/Claims tabbed page
    (`apps/staff-console/src/app/insurance/`) — payer master list/create/edit/deactivate,
    patient policy list/create/deactivate with a Check Coverage action, and the claims list with
    the full status-machine actions (Submit/Approve/Reject/Mark Paid), gated by
    `insurance.read`/`insurance.manage` and a permission-driven nav entry. 15 new frontend tests;
    full claims lifecycle (payer → policy → coverage check → claim → submit → approve → pay)
    live-verified end to end against the dev API. See `Development-Standards.md` §50.
  - **Accounting (2026-08-20):** `accounting` module — hierarchical chart of accounts
    (Asset/Liability/Equity/Income/Expense + soft-delete), double-entry journal entries (balanced
    lines, `Draft -> Posted` immutable, auto `JRN-…` numbers, actor-derived createdBy/postedBy per
    §25), and read-only financial reports: trial balance (per-account debit/credit totals), income
    statement (revenue − expenses = net income), and balance sheet (assets = liabilities + equity
    + retained earnings). Permissions `accounting.read`/`accounting.manage` wired to Billing/
    Accounts Staff, Hospital Admin, Super Admin. Migration `0035`; 7 integration tests (reports
    tested hermetically in a dedicated tenant). **Frontend page found already shipped, and its
    reports given CSV/PDF/Excel export (2026-09-02):** the "no frontend page" note below was stale
    by the time this landed — `accounting-console.ts` (Chart of Accounts / Journal Entries /
    Reports tabs) already existed. Added the missing piece: export buttons on the Reports tab,
    routed to nine new `accounting.read`-gated endpoints (`reports/{trial-balance,income-statement,
    balance-sheet}/export.{csv,pdf,xlsx}`), all passing the same from/to/asOf filters the on-screen
    report already uses. `AccountingExportService` is deliberately a separate service from
    `AccountingService` — see `Development-Standards.md`. Not done (future items): automatic
    journal posting from Billing/charge-capture (ledger mapping — the old system's
    `DanpheEMR.AccTransfer`), reversing/correcting posted journals, fiscal-year closing, account
    reconciliation.
  done for its MVP register scope (2026-08-20):** `fixed-assets` module with asset categories +
  asset register (auto asset codes, purchase date/cost, supplier, department assignment,
  condition In Service/Under Repair/Retired), paginated list, update, soft-delete
  (deactivate/reactivate, §28 convention), and read-time straight-line depreciation
  (`GET /fixed-assets/:id/valuation` — accumulated + book value; stateless, no accrual job).
  Permissions `fixed-asset.read`/`fixed-asset.manage` wired to Super Admin / Hospital Admin /
  Inventory & Store Manager. Migration `0033`. **Depreciation accrual done (2026-08-25):** see
  `claude-code-tasks.md` 2.9 / `Development-Standards.md` §65. Not done (future items):
  disposal/write-off, asset transfers between departments, maintenance/AMC tracking, and a
  frontend page (including one for the new accrual endpoints).
- Phase 4: Clinical/EMR long tail — remaining slice is medical-records extras; **Vaccination is
  done (2026-08-20)** (patient vaccination records: vaccine, dose number, date, batch,
  actor-derived administeredBy; permissions `vaccination.read`/`vaccination.manage` → Doctor,
  Nurse, Hospital Admin, Super Admin; migration `0047`; 5 tests). **Nursing**, **OT**,
  **Maternity**, and **CSSD** are done for their MVP scopes; **Emergency is covered by the
  existing triage module** (ER intake/triage per PRD).
  (2026-08-20); Emergency is covered by the existing triage module** (ER intake/triage per PRD).
  - **Nursing:** nursing tasks (Pending -> InProgress -> Completed / Cancelled, row-locked,
    actor-derived createdBy/completedBy) + MAR medication-administration records
    (Scheduled -> Administered / Skipped, actor-derived administeredBy). Permissions
    `nursing.read`/`nursing.manage` → Nurse, Doctor (read), Hospital Admin, Super Admin. Migration
    `0037`; 12 tests.
  - **OT:** surgery scheduling (auto `SUR-…` numbers, patient + admission-ownership validation,
    Scheduled -> InProgress -> Completed / Cancelled, actor-derived scheduledBy). Permissions
    `ot.read`/`ot.manage` → Doctor, Nurse, Hospital Admin, Super Admin. Migration `0038`; 7 tests.
  - **Maternity (2026-08-20):** labor/delivery records per admission — antenatal info
    (gravida/para/LMP/EDD) + delivery outcome (date, type Normal/C-Section/Instrumental, baby
    count, complications) with a record-once guard (a recorded delivery cannot be re-edited) and
    actor-derived deliveredBy. Permissions `maternity.read`/`maternity.manage` → Doctor, Nurse,
    Hospital Admin, Super Admin. Migration `0039`; 10 tests.
  - **CSSD (2026-08-20):** sterile supply tracking — instrument catalog (soft-delete) +
    sterilization cycles (Steam/ETO/Chemical; InProgress -> Completed/Failed, sterile-expiry =
    completion + sterileHours, actor-derived operatedBy); deactivated instruments reject new
    cycles. Permissions `cssd.read`/`cssd.manage` → Nurse, Hospital Admin, Super Admin. Migration
    `0040`; 11 tests.
- Phase 5: done (2026-08-20) — **Employee**, **Payroll**, and **Fraction & Incentive** all shipped.
  - **Payroll:** monthly payslips computed from the employee master's `monthlyBasicSalary`
    (allowance%/deduction% config, gross/net, 2dp rounding), unique per employee+period
    (idempotent re-runs skip existing), Draft -> Paid (row-locked), actor-derived processedBy.
    Permissions `payroll.read`/`payroll.manage` → HR/Payroll Admin, Hospital Admin, Super Admin.
    Migration `0042`; 10 tests.
  - **Fraction & Incentive:** doctor revenue-share rules (percent 0-100, optional department,
    soft-delete) + fraction entries computed against real invoices (explicit rule or the doctor's
    default rule, snapshot of percent+base, actor-derived recordedBy). Permissions
    `fraction.read`/`fraction.manage` → Billing/Accounts Staff, Hospital Admin, Super Admin.
    Migration `0043`; 9 tests.
  - (Employee shipped earlier this session — see the Phase 5 note above this one.)
  **Employee was done (2026-08-20):** HR
  employee master — auto `EMP-…` numbers, department reference, employment type, monthly basic
  salary (the payroll base), searchable/paginated list, soft-delete. Permissions
  `employee.read`/`employee.manage` → HR/Payroll Admin, Hospital Admin, Super Admin. Migration
  `0041`; 8 tests.
- [x] Phase 6: Document and Print, full Reporting/Dashboard — **first slice done (2026-09-02):**
  patient ID label printing — `GET /patients/:id/id-label.pdf` (a 4in x 2in wristband/file-folder
  label: name, patient number, gender/DOB, blood group, QR-encoded patientId), `patients.read`-
  gated, via the existing `@hospital/pdf` lib (no new dependency — pdfmake's built-in QR support,
  no separate barcode library needed). Frontend: a "Print ID Label" button on Patient Detail opens
  it in a new tab for the browser's native print dialog. This is also the first binary (non-JSON)
  download anywhere in this frontend — `ApiClientService` gained `getBlob()` for it, additive, every
  existing `get<T>()` caller unaffected. **Second slice done (2026-09-02):** Lab specimen label
  (`GET /lab/requisitions/:id/specimen-label.pdf`) and Radiology requisition label
  (`GET /radiology/requisitions/:id/requisition-label.pdf`) — same small-label pattern, QR-encoded
  requisitionId, available before collection/scan (that's when the label actually gets attached to
  the tube/envelope). `openPdfBlobInNewTab()` extracted to `shared/pdf-blob.util.ts` now that three
  screens (Patient Detail, Lab/Radiology Requisition Detail) share it. **Third slice done
  (2026-09-02):** Pharmacy dispensing label (`GET /pharmacy/dispensings/:id/dispensing-label.pdf`)
  — same pattern, QR-encoded dispensingId, available before dispensing. All four label types
  named in the 2026-09-02 role-based review are now shipped. **Reporting fully closed out
  (2026-09-02):** the Lab/Radiology `report.pdf` and Reporting CSV/PDF export endpoints (flagged
  above as having no frontend button anywhere calling them) now have one — "View Report" on both
  requisition detail screens (Verified-status only, matching the backend's own gate), and
  CSV/PDF/Excel export buttons on the Reporting Dashboard's Events/Revenue panels. Excel export
  shipped as a new `@hospital/excel` platform lib (exceljs-backed, mirrors `@hospital/pdf`'s
  thin-wrapper shape) — also used for a third export format on the accounting reports below.
  **Full Reporting/Dashboard aggregation UI done (2026-12-31):** new
  `GET /reporting/dashboard/overview` returns one date-filtered archive read model (event totals
  by type/day, net-revenue summary, daily net revenue); the frontend Overview now has a date-range
  filter applied to the list and exports too, KPI cards, net-revenue and event-mix charts, and
  breakdown tables. The event list now consumes the shared `{ data, meta }` pagination contract;
  `InvoiceReturned` is filterable; date-only `to` filters include the whole day. See
  `Development-Standards.md` §143. **Helpdesk**, **Marketing
  & Referral**, and **Social Service Unit are done (2026-08-20)**.
  - **Marketing & Referral:** referral-source catalog (typed, soft-delete) + patient referral
    records (source must be active, optional referring doctor, actor-derived recordedBy).
    Permissions `marketing.read`/`marketing.manage` → Hospital Admin, Super Admin. Migration
    `0045`; 7 tests.
  - **Social Service Unit:** charity/subsidized-care cases (auto `SSU-…` numbers, subsidy percent
    0-100, Open -> Approved/Rejected -> Closed row-locked, actor-derived appliedBy/approvedBy).
    Permissions `ssu.read`/`ssu.manage` → Hospital Admin, Super Admin. Migration `0046`; 5 tests.
  - (Helpdesk shipped earlier this session — see the Phase 6 note above this one.) **Helpdesk is done (2026-08-20):** internal ticketing — auto
  `HLP-…` numbers, priority, Open -> InProgress -> Resolved -> Closed (row-locked, actor-derived
  requester/resolver), assignable, q-search. Permissions `helpdesk.read`/`helpdesk.manage` →
  Helpdesk Agent, Hospital Admin, Super Admin. Migration `0044`; 5 tests. **Notification** is now started/done as a slice ahead of its
  phase slot: the module (CRUD + summary + mark-read/mark-all-read endpoints, in-app
  `notifications` table migration `0028`, and in-process subscribers wired for admission and
  appointment creation) shipped in `a203100` + `93df331`; no email/SMS/push channel exists yet,
  and the frontend has a notifications feature folder but no routed page yet.
- [x] **Cashier shift open/close + day-end reconciliation.** **Resolved (2026-09-03):**
  `CashierShift` (tenant-scoped, migration `0100`) + `CashierShiftService` +
  `CashierShiftController` (`POST /billing/cashier-shifts`, `GET .../current`, `GET .../:id`,
  `GET .../:id/reconciliation`, `POST .../:id/close`, both `billing.manage`/`billing.read`-gated
  like the rest of Billing — no new permission added). Open with a float amount; a new
  `PaymentShiftTagSubscriber` auto-tags `payments.shiftId` (nullable, additive — untagged when no
  shift is open, never blocks recording a payment) with the recording account's open shift, if it
  has one. Close takes a standard-INR denomination count (cash) + a declared total per non-cash
  mode (Card/UPI/Cheque), computes each mode's *expected* total from the shift's actual tagged
  payments, and returns expected/declared/variance per mode — only the account that opened a shift
  can close it. Frontend: a Cashier Shift screen (open/close modals, a live denomination-count
  total, the reconciliation table, recent-shift history), sidebar-gated on `billing.manage`. 15
  new backend tests (10 service-level incl. the subscriber wiring end-to-end, 5 controller-level),
  8 new frontend tests; full suites green. See `Development-Standards.md` §136. Found in the
  2026-09-03 external review.
- [x] **Payment transaction reference fields.** **Resolved (2026-09-03):** `payments` gained two
  nullable columns (migration `0101`) — `transactionReference` (one generic field covering UPI ref
  number/cheque number/card auth code; only one is ever populated per payment since `paymentMode`
  already says which kind, so separate per-mode columns would just be redundant nulls) and
  `bankName`. `RecordPaymentDto`/`InvoicesService.recordPayment` accept both. Frontend: the Record
  Payment modal gained optional reference/bank inputs (shown for non-Cash modes), and the invoice
  detail screen gained a Payments display section — payments were already fetched by the backend
  but never surfaced on screen at all before this, so the new fields would otherwise be write-only
  with no way to actually use them for reconciliation. Found in the 2026-09-03 external review.
- [x] **Global patient search (Ctrl+K).** **Resolved (2026-09-03):** `GlobalSearchComponent`,
  mounted once in `ShellChrome` (shared by both consoles), opens on Ctrl+K/Cmd+K or a visible
  header button, and searches `GET /patients?q=` — that endpoint already matches name/phone/UHID
  in one query (`patients.service.ts`'s `findAll`), so no new backend endpoint was needed;
  `/directory/resolve` (a batch id→name *resolver*, not a search endpoint — re-checked against the
  actual controller before assuming otherwise) turned out not to be the right fit the original
  review implied. Debounced (250ms), arrow-key navigable, gated on `patients.read`. 8 new frontend
  tests. Found in the 2026-09-03 external review.
- [x] **Unified doctor consultation pad.** **Resolved (2026-09-03) — scope corrected before
  building anything:** the "4 separate routes" premise was stale. `patient-detail.ts` already
  unifies an allergies banner, vitals (with an inline "Record Vitals" modal), SOAP-shaped clinical
  notes, an ICD-10 diagnosis picker, prescriptions, admissions, and appointments — all in one
  tabbed page with inline create actions, from earlier work this doc's tracking regime predates.
  Verified against the actual current code (not the review's claim) before scoping any work — the
  one real gap was the Orders tab being view-only. Closed that: a "Create Order" modal (Lab/
  Radiology/Pharmacy/Other, multi-item, priority) using the existing `OrdersApiService.create`, no
  backend change needed. Stock-aware e-prescribing (the original review's "real-time stock lookup
  and auto-order generation") explicitly deferred as a separate, larger follow-on — prescriptions
  stay plain-text for now. 5 new frontend tests. Found in the 2026-09-03 external review.

## Phase 7 — Stabilization (active gate, defined 2026-12-31)

Proposed after the 2026-12-31 review of existing functionality: make what is already built
trustworthy before adding scope. **Step 1 is a hard gate — no new features until it is green.**
Work the steps in order; each entry's acceptance criteria are the handoff contract. If an item
turns out to need a product decision, stop and escalate to the Tech Lead rather than deciding it
inside the task.

- [x] **7.1 Green baseline (gate).** **Resolved (2026-12-31):** every check below passes; the
  local/fresh-install equivalents were critic-audited, then the first remote runs were observed
  green after pushing — backend run `53003380750` (`fa85973`) and frontend run `53000658656`
  (`02c502b`). No new features until this gate is green.
  Known red signals at definition time: the backend `platform-branding` suite is MinIO-dependent
  while backend CI has no MinIO service; frontend Nx typecheck is blocked by stale project
  references (`nx sync`); existing lint failures; and the recent frontend patient-detail markup
  change (`chore: update patient detail template markup`, frontend commit `9699d0d`) removed
  accessibility attributes and label associations. **Discovered 2026-12-31 by the critic:** the
  backend workflow sat at `backend/code/.github/workflows/ci.yml`, which GitHub never discovers
  from the repo root, so backend CI has not been running at all; and frontend CI failed at
  `actions/setup-node` because it used `npm ci` against a pnpm-only repo, so no frontend check
  had run in CI since at least 2026-09-03. Both workflows are part of this gate.
  - [x] **Backend CI MinIO service + workflow discovery.** **Done (2026-12-31).** Put the backend workflow at the
        repository root (`.github/workflows/backend-ci.yml`, this repo's root) with
        `working-directory: backend/code` and the correct `package_json_file` /
        `cache-dependency-path` inputs, and start MinIO with the matching `OBJECT_STORAGE_*` env
        so `platform-branding.integration-spec.ts` passes in CI, not only on a dev machine with
        MinIO running. Acceptance: the workflow is discoverable at the repo root; its equivalent
        commands pass locally; the branding suite passes in an environment provisioned from the
        workflow definition; full backend suite green. **Image decision (2026-12-31):** the upstream
        `minio/minio` image is no longer publicly pullable, so CI uses the digest-pinned
        `dappros/minio` mirror of the same release (`RELEASE.2025-09-07T16-13-09Z`) started via a
        plain `docker run` step (`server /data --console-address :9001`, port 9000) rather than
        `services.*.command`, whose runner support is flag-gated. Dev/prod image replacement is
        tracked separately in 7.6. Commits: `3c08d2f` (root workflow + MinIO) and `ec40926`
        (corrected flag-gating comment). Local evidence: `platform-branding` 17/17 with the
        CI-equivalent MinIO env (2 tests fail when storage is unreachable, so the dependency is
        real); full `api:test` 145 passed/1 skipped suites, 1249 passed/1 skipped tests;
        typecheck/lint/format/`api:openapi-contract` green. **Caveat:** remote Actions run not
        yet observed (unpushed).
  - [x] **Frontend CI workflow repair.** **Done (`b17a1ef`).** Replace the broken `npm ci`/Nx Cloud workflow with a
        pnpm workflow (`pnpm/action-setup`, pnpm cache/lockfile, `pnpm install --frozen-lockfile`,
        `pnpm exec nx`) that runs sync check, format check, lint, tests, typecheck, and
        `staff-console:build`; drop Nx Cloud `start-ci-run`/`record`/`fix-ci` (not connected) and
        document why e2e and the deferred patient-portal build are not in the gate. Acceptance:
        workflow YAML is valid and the equivalent local commands pass.
        Fresh-clone real `pnpm install --frozen-lockfile` reproduction of every CI step passed
        (sync check, format, lint, 115 suites/984 tests, typecheck, staff-console build).
  - [x] **Frontend Nx sync + typecheck.** **Done (`cd0319a`, `220e3c8`).** Remove the stale `libs/auth` / `libs/api-client`
        references from both `apps/patient-portal/tsconfig.app.json` and
        `apps/staff-console/tsconfig.app.json`, commit the resulting tsconfig changes, and get
        `staff-console:typecheck` (and the workspace `typecheck`) green. The root `tsconfig.json`
        does not add references to the non-composite app projects. Acceptance: `nx sync --check`
        and `typecheck` both exit 0 **from a fresh clone** (a warmed `.nx` workspace can hide a
        stale tsconfig). `apps/staff-console/tsconfig.app.json` additionally uses Nx's
        `nx.sync.ignoredDependencies: ["auth", "api-client"]` so generated references stay empty
        while the project graph edges remain; the libs are compiled via direct `include`.
        Fresh-clone (real pnpm install) `nx sync --check`/`nx sync` are idempotent and typecheck
        is green; the symlink-node_modules setup also passes with `220e3c8`.
  - [x] **Existing lint failures.** **Done (`168c6a6`, `c5fb887`, `1bcc910`; frontend `118ae1b`).** Fix the lint failures currently present in both repos
        (backend `api:lint`, frontend `staff-console:lint`/workspace `lint`) without suppressions
        that hide new violations. Acceptance: lint green in both repos.
        Evidence: 12 boundary edges adjudicated (the `accounts ↔ tenants` cycle broken by moving
        the platform-tenant helper to `database/platform-tenant.ts`; genuine edges allow-listed;
        test-fixture wiring migrated to `ctx.accountsService`; two file-scoped test-only edges);
        redundant pdf triple-slash removed; backend 0 errors/160 pre-existing warnings + pdf 0
        errors/1 warning; frontend 0 errors; no new suppressions. Residual untagged-domain
        coverage gap tracked as 7.7.
  - [x] **Restore patient-detail accessibility.** **Done (`42d7cfd`, `92385c4`, `71b9f17`).** In
        `frontend/apps/staff-console/src/app/patients/patient-detail.html`, restore
        `aria-hidden="true"` on decorative icons, `role="status"` + `aria-label` on loading
        indicators, and the `[for]`/`[inputId]`/`[id]` associations for the order-item Type,
        Priority, and Description fields removed in `9699d0d`, plus the portal-invite warning's
        `role="alert"`. `9699d0d` was a pure accessibility-attribute removal (no other intent),
        so the correct restore is a full revert of that commit. Cover the regression with a test
        (real rendered-DOM assertions) so it cannot silently recur. Acceptance: diff restores the
        attributes (including `role="alert"`), and the new/updated frontend test fails if an
        attribute is removed. Evidence: full revert of `9699d0d` (byte-identical to pre-`9699d0d`
        incl. `role="alert"`), 8 real DOM tests mutation-tested, Prettier formatting of touched
        files in a separate commit, staff-console 115 suites/984 tests green.
  - [x] **Full baseline verification.** **Done (2026-12-31).** Record the actual commands and results in this item when
        done: backend `api:test`, `api:typecheck`, `api:lint`, format check, `api:openapi-contract`;
        frontend `staff-console:test`, `staff-console:typecheck`, `staff-console:lint`,
        `staff-console:build`, format check. Acceptance: all pass on `main`, with no known red
        signal left. Any new failure is fixed here, not deferred. A remote GitHub Actions run can
        only be claimed after the commits are pushed; until then record the workflow-correct
        local equivalents and state that caveat explicitly. Evidence: backend full suite 145
        passed/1 skipped suites (1249 passed/1 skipped tests), typecheck, lint, format, and
        `api:openapi-contract` ("200 frontend API calls across 39 API services match 396 Swagger
        operations"); frontend fresh-install sync/format/lint/test/typecheck/build all green.
        **Caveat:** remote GitHub Actions run pending push; on push to main, the
        `--base=remotes/origin/main` format check is vacuous when HEAD==origin/main (it gates PRs).
- [x] **7.2 Migration and seed safety.** **Resolved (2026-12-31):** `0105`–`0107` are tenant migrations only (the platform
  `api:migrate` path does not apply them); apply them to every existing tenant schema via
  `api:migrate-tenants`. They are create-table-only — there is no row backfill, so record that
  explicitly rather than inventing one. The runner skips purged/missing schemas: record the
  processed and skipped schema lists, SQL-verify the migration rows and all four tables
  (`doctor_schedules`, `doctor_leaves`, `hsn_sac_tax_rates`, `patient_consents`) in each
  processed schema, and confirm a second run is a no-op. Extend the fresh-provisioning test
  beyond its current `accounts`-only assertion to assert the four new tables, key constraints/
  FKs, and that the tenant role can read/write them. Exercise each migration's `down()` in a
  scratch schema, confirm the migration rows are removed, and re-apply successfully; document
  the procedure and data-loss limits in the Runbook. Extend demo/seed data to cover doctor
  schedules/leaves, HSN/SAC rates, and patient consents; the business-data block is gated behind
  "no patients yet", so new coverage must be idempotent per area and apply to an already-seeded
  demo tenant — run the seeder twice and SQL-verify counts. Acceptance: processed/skipped schema
  evidence with migration rows and tables verified, new fresh-provisioning assertions, rollback
  evidence, and seeder coverage verified after two runs. **Done:** `api:migrate-tenants` processed
  the two live schemas (`tenant___platform`, `tenant_demo`) and skipped 92 purged test tombstones
  at the recorded run (the count grew with later test runs), with the three migration rows, all
  four tables, and tenant-role grants SQL-verified; the second run was a no-op. No row backfill
  (create-table-only; pinned by the 0104→head backfill test). Fresh provisioning now asserts all
  four tables, 11 named constraints/FK/indexes, and tenant-role insert/select (6/6 tests). The new
  rollback spec drives real `undoLastMigration()` 0107→0106→0105, verifies table and
  migration-row removal, patient-row survival, re-apply, and the data-loss limit; Runbook §1
  documents the procedure. Demo seed covers HSN/SAC rates, doctor schedules/leaves, and consents
  independently of the "patients exist" gate; run twice against demo (final 26/6/2/4/9, no-op) and
  covered by 4/4 seed tests. Full suite 147 passed/1 skipped suites (1257 passed/1 skipped tests).
  Commits `5be110c`, `6255647`, `2db3ab1`; critic-audited PASS, minor Runbook wording/compliance
  nits fixed afterwards.
- [x] **7.3 Core workflow regression pass.** **Resolved (2026-12-31):** Exercise the real product path end to end:
  registration → appointment → admission → billing → lab/radiology/pharmacy → reporting. Build
  the reusable smoke/E2E suite on `mvp-workflow.integration-spec.ts` (real AppModule, no
  `overrideProvider`/mocks, no `.skip`) and strengthen per-stage state assertions, not just
  200s and defined ids: appointment state, bed occupied after admission, stock decremented by
  the dispensed quantity, invoice lines/totals plus payment and ledger rows, and reporting event
  counts. Reporting events are outbox-asynchronous — flush the dispatcher deterministically
  rather than sleeping. Acceptance: one documented command boots the real AppModule and asserts
  each stage's state, failing loudly on regressions; the exact command and when it runs (CI via
  the test suite and/or the named pre-release smoke gate) are recorded in the docs; run it and
  record results. **Done:** `mvp-workflow.integration-spec.ts` strengthened with per-stage state
  assertions (appointment Scheduled→CheckedIn→Completed, bed Available→Occupied, stock 100→90 for
  the dispensed quantity, invoice line/total assertions, payment/Paid + paidAmount, ledger
  journals, notifications, and deterministic outbox flush for exact reporting-event counts); no
  mocks/overrideProvider/skip. A non-cached `api:smoke` target was added
  (`apps/api/package.json`) and passes 2/2 tests in ~6s. Documented in README, Runbook §9, and
  Development-Standards §147; the spec runs in CI via `api:test` and is the named pre-release
  smoke gate. Commit `ff1f7c8`.
- [x] **7.4 Operational confidence.** **Resolved (2026-12-31):** Run a backup/restore and migration-recovery drill and record
  the result in the Runbook; check health endpoints, worker/outbox processing, logging, and
  alerts; produce production builds for both apps (`api:build`, `staff-console:build`).
  Acceptance: drill results, health/worker/logging/alert checks, and both build results recorded
  in this item and the Runbook, with P0/P1 defects fixed (only P2+ may be filed as follow-ups,
  with Tech Lead awareness). There is currently **no API health endpoint and no alert rules**
  (only postgres/redis/minio container healthchecks, Prometheus scrape, and Grafana dashboards):
  explicitly add the minimal liveness/readiness endpoint and alerting you judge necessary, or
  file dated follow-ups and say so in 7.4. Fill in the Runbook restore-drill placeholder
  (`Runbook.md` §5) with a dated, filled record: backup checksum, restore into a scratch
  database (never the live DB), row/integrity counts, and a migration-recovery case (restore
  dump → run pending migrations → start API → health/smoke query). "Production builds" also
  means smoke-booting the built API artifact and serving the built frontend, not only `build`
  exit 0. Verify the outbox dispatcher processes events. **Dev-only interim (allowed):** repoint
  `docker-compose.dev.yml`'s MinIO image at the digest-pinned `dappros` mirror used by CI so
  fresh dev onboarding works; do not touch `docker-compose.prod.yml` (production image
  replacement is 7.6, Tech Lead decision).
  **Done:** backup `hospital_db_20261231_153932.dump.gz` (sha256 `2a20e461…d30422`) restored
  into scratch `restore_drill_20261231_2109` with matching counts (96 tenants; demo 26/6/2/4/9;
  13 migration rows each) and dropped again; 0107 was removed and re-applied in scratch via
  `api:migrate-tenants` (table + migration row recreated). `api:build` and
  `staff-console:build` pass; the built API was booted against the scratch DB and returned 200
  on `/api/health`, `/api/health/ready`, and a tenant query, and the built frontend served 200.
  The outbox dispatcher processed a first batch of 50 pending rows across 96 tenants and shut
  down gracefully; structured Pino JSON logs were observed. New public health probes are covered
  by `health.integration-spec.ts` and the public-route spec (Development-Standards §148).
  Dev compose MinIO repointed; prod compose unchanged. **No alert rules exist** in
  `deploy/` (only scrape config + dashboards) — filed as 7.9. Evidence recorded in Runbook §5.
  Commits `ee11dc3`, `0979593` plus the Runbook/drill commit. **Caveat:** drills ran on the local
  dev stack, not production Postgres; the monthly production restore drill remains due.
- [x] **7.5 Contract hardening.** **Resolved (2026-12-31):** The current `swagger.json` has 145 schemas, all with empty
  `properties`, and `api:openapi`/`api:openapi-contract` run via swc-node without the Nest
  Swagger CLI plugin (the webpack build does apply it) — a field-level check over that artifact
  would pass vacuously. First make the exported document authoritative: align the export path
  with the plugin or add explicit `@ApiProperty` metadata with a schema-coverage guard so empty
  schemas cannot pass. Then add field-level request/response checks comparing the frontend TS
  models/API-service payloads against OpenAPI schemas, with committed negative tests (missing
  backend field, renamed field, both directions, nested/array/optional) and a guard that fails
  on any empty schema. The existing contract spec is backend
  `apps/api/src/openapi/api-contract.integration-spec.ts` (there is no separate frontend spec)
  and it currently skips when the frontend directory is absent — make it fail loudly instead of
  skipping and name it accurately. Acceptance: checker fails on a missing/renamed frontend field
  and on empty schemas; negative tests committed; DTO metadata coverage reported; backend tests,
  typecheck, and lint green. **Done:** explicit `@ApiProperty` metadata added across the request
  DTOs, so the swc-node export emits 160 non-empty component schemas; the field checker
  (`api-contract-fields.ts`) compares request/response fields recursively against live schemas
  and rejects any empty component schema; 6 committed negative tests cover missing/renamed,
  required, nested/array, and empty-schema cases. Live check: 346 request fields across 72
  requests, 191 response fields across 8 responses (patients response-DTO slice), 171 typed
  responses still without a Swagger response schema (tracked as 7.8). **Scanner coverage
  caveat:** both scanners recognize only `this.apiClient.*`; 15 of 39 frontend API services
  inject the same client as `this.api` (124 calls) and are not scanned — tracked as 7.10. The
  200-call/39-service operation count and the 72-request/346-field numbers describe the 24
  services the scanner actually recognizes. The contract integration
  spec now fails loudly without the sibling frontend, the root backend CI checks the public
  frontend repo out, and five real request-field mismatches were fixed on the frontend
  (`02c502b`: unsupported appointment `status`, patient `consents`, fraction `baseAmount`, and
  ward receive/consume type split). Docs in Development-Standards §145 and README. Commits
  `6eaccc6`, `996dcef`, `cc1bfc8`, `b2f7c4e`; backend typecheck/lint and 10 contract/patients
  suites (59 tests) green. **Coverage caveat:** response-field checking is real but only covers
  endpoints that have response schemas; 7.8 completes the remaining response metadata.
- [ ] **7.6 Object-storage image replacement and upgrade drill (Tech Lead decision).** Added
  2026-12-31 after 7.1 found the pinned `minio/minio:RELEASE.2025-09-07T16-13-09Z` image is no
  longer publicly pullable (Docker Hub/Quay/GHCR deny it), while `docker-compose.dev.yml:33` and
  `docker-compose.prod.yml:69` still reference it — fresh dev/prod pulls fail (existing hosts
  with a cached image keep running). That pinned release is EOL and affected by CVE-2025-62506
  (service-account/STS privilege escalation; fixed in a release upstream did not publish as a
  community image); the app uses root credentials only, which limits exposure but does not fix
  the component. CI (7.1) uses the digest-pinned `dappros` mirror of the same release. **Tech
  Lead must choose the dev/prod target** — a short-term mirror of the same release, a maintained
  fork (Chainguard MinIO: nonroot, no curl, newer version; or pgsty/silo), or vendor-supported /
  other S3-compatible storage — and set a remediation timeline for the CVE. Then: pin the chosen
  image by digest; in scratch, start it against a copy of a prod-like `/data` volume and verify
  existing objects stay readable, upload/presign/delete work, and rollback works; update dev/prod
  compose, any healthcheck change, Deployment-Guide/Runbook (image ref, upgrade/rollback, CVE
  note), and align CI with the chosen image. Acceptance: fresh `docker compose pull` succeeds,
  existing-data upgrade verified, branding/logo smoke passes, and no production switch happens
  without Tech Lead sign-off. Also record the Tech Lead's risk acceptance and a remediation date
  for running the EOL/CVE-affected image as a time-boxed interim, and note the dappros mirror's
  provenance trust.
- [x] **7.7 Module-boundary coverage for untagged domains.** **Resolved (2027-01-02):** Added 2026-12-31 from the 7.1 lint
  adjudication: `eslint.config.mjs` tags only 11 domains, so lab, radiology, pharmacy, inventory
  and 23 other top-level `apps/api/src` folders are outside `boundaries/*` enforcement despite
  Development-Standards §23 saying the four were tagged. Measuring the four missing tags plus
  §23's sanctioned edges yields 53 errors across 20 unique edges, including three production
  dependencies that need a design decision — pharmacy→billing (walk-in pharmacy-sale charge
  capture via `InvoicesService`), inventory→master-data (department lookup), and lab→patients
  (report-patient lookup) — plus 17 spec/fixture edges. Add the missing domain tags (or document
  exclusions), adjudicate the three production edges (allow-list with rationale or refactor),
  route fixtures through `scope:platform` helpers where appropriate, and keep new code covered.
  Acceptance: every top-level domain folder has a boundary tag or documented exclusion, lint has
  no boundary errors or hidden suppressions, and the standards table matches the config. This is
  a follow-up, not part of the 7.1 gate.
  **Implementation:** commits `bab2df2` (fixtures through
  platform helpers), `d2e8d2d` (pharmacy→billing), `e6973d1` (inventory→master-data), `f9552d3`
  (lab→patients), `64dda2d` (all-domain boundary lint, Tech Lead approval recorded) and
  `2423818` (DS §7/§23 + §160); CI run `53184303646` green (163 passed/1 skipped suites, 1397
  passed/1 skipped tests; typecheck/lint 9 projects, format). The three production edges were
  refactored with **no allow-list**: pharmacy walk-in charge capture is now a billing-owned
  subscriber on `pharmacy_dispensings` (insert→capture, update→Reversed→void, caller
  transaction/fail-loud, no `BillingModule` import from pharmacy); inventory's department check
  is a tenant-scoped `departments` read with the same 404; lab's report-patient read is a
  tenant-scoped projection with the same `isActive`/`deletedAt` filters and 404 message.
  All 26 remaining domain folders are tagged (37 domain element types covering all 35 folders),
  `common`/`openapi`/`outbox` are `scope:platform`; the five top-level `src/*.ts` files are
  classified through `boundaries/files` (`scope:platform-root`, plus
  `scope:cross-module-spec-root` for `catalog-pricing.integration-spec.ts`), and `src/assets/`
  is the only documented non-code exclusion. The allow-list plus 10 path-scoped cross-module
  integration specs match the standards table; no new suppressions (181 pre-existing warnings).
  Enforcement probes confirmed the removed edges now fail. Targeted tests: 5 suites/55 tests
  and 33 suites/292 tests in refactored fixture domains green; local full suite had 3
  shared-DB/parallel-load failures that passed focused and in CI. Follow-ups: inventory/lab
  direct reads must be revisited if departments/patients change shape; the
  clinical-vitals→patients spec-only allow-list entry remains; no migration/RBAC/permission/DTO/
  OpenAPI/frontend changes. **Re-audit remediation:** the first independent audit found the
  three clinical tags mapped to non-existent `src/clinical-*/**` patterns; commits `9d596d3`
  (explicit `src/clinical/<subdomain>/**` mapping + 7-test config-coverage spec), `eacb90f`
  (FEFO stock locks before the walk-in insert), `0af73d5` (paid-conflict rollback, department
  404 and patient 404 tests), and `659afbc` (DS §7/§23/§160 corrections) fixed it. CI run
  `53194285754` green (164 passed/1 skipped suites, 1409 passed/1 skipped tests). Re-audit
  verified 770 TS files, 0 unclassified (clinical 14/11/9 = 34), a non-vacuous config spec
  (reverting the mapping fails 4/7 tests), top-level file enforcement, and the plugin warning
  gone. **Critic audit PASS** (no blockers). One non-blocking stale count (36 vs 34 clinical
  files, from two temporary probe files) was corrected in DS and the spec comment after the
  audit.
- [x] **7.8 Response DTO metadata coverage for the rest of the API.** **Resolved (2027-01-02):** Added 2026-12-31 from the
  7.5 coverage report. As of the 7.10 implementation (2027-01-01) the checker scans all 41
  frontend API services (362 literal calls; 634 request fields across 137 requests) and checks 34
  responses / 548 response fields; 305 typed frontend responses had no Swagger response schema
  (all resolved by the implementation below). Add explicit response DTOs and
  `@ApiOkResponse`/`@ApiCreatedResponse` metadata domain by domain, re-running
  `api:openapi-contract` and tracking the checked/missing counts here. Acceptance: every typed
  frontend response either has a non-empty response schema checked by the field contract or is
  documented as an exception, and the checker stays field-level and green.
  **Implementation:** commits `de70f6a` (47 new response DTO files, 278 classes, metadata on
  47 controllers covering all 304 unique operations / 305 typed calls), `16d784a` (checker fails
  on missing or empty typed response schemas, with unit tests and integration pins), `ecd0683`
  (DS §159 and Module-Reference), and `59efd83` (nullable flags + §159 correction). Coverage:
  305 → 0 typed responses without a schema; checked responses 34 → 336; response fields
  548 → 4194; schemas 203 → 481; requests 634/137 and calls 362/41 unchanged; 0 exceptions and
  0 missing/empty schemas. All 4194 frontend fields are present in the schemas, 0 schema-only
  fields, and no sensitive server-only columns were exposed. Metadata-only: no runtime
  serialization, validation, permission, tenant or controller behavior changes. After an
  initial critic FAIL on nullability (B1), `59efd83` added `nullable: true` to 444 unique fields
  across 41 new DTO files (6 had no nullable frontend fields); required flags/types/field names
  unchanged; strict-null re-audit found 0 mismatches in the new DTO schemas (the 1052 vs 1050
  field count is the duplicate `GET /audit` call; 444 annotations expand through class reuse).
  CI runs `53173852166` and `53179571572` green; full CI 163 passed/1 skipped suites, 1397
  passed/1 skipped tests. **Critic audit PASS** on re-audit (no blockers). Documented
  limitations/follow-ups: the checker compares field names only (not primitive types,
  nullability, or frontend-optional → schema-required); 3 `void`-typed calls
  (`PATCH /notifications/:id/read`, `POST /notifications/mark-all-read`,
  `DELETE /accounts/:id/roles/:accountRoleId`) have real non-empty route schemas but contribute
  0 field-checked fields; pre-existing DTO gaps remain (4 required mismatches in
  `PatientConsentResponseDto`; 57 schema-nullable/frontend-non-null fields in patient/GST-history
  DTOs); adding a nullability guard is a future hardening option.
- [x] **7.9 Alerting rules for API health, database, outbox, and backups.** **Resolved (2027-01-01):** Added 2026-12-31 from
  7.4: `deploy/` has Prometheus scrape configuration plus Grafana dashboards/provisioning but no
  alert rules. Add and verify alert rules (API liveness/readiness failure, database unavailable,
  outbox pending/attempt backlog, failed backups) routed to an on-call channel, and record a
  firing/resolution drill. Acceptance: rules are provisioned, fire in a drill, and the route to
  the operator is documented in the Runbook.
  **Implementation:** root commits `2f7935b` (alert rules,
  Alertmanager, operational metrics, backup heartbeat, drill harness) and `f5e2948` (Runbook §10
  and Deployment-Guide §11); CI run `53157511217` green (163 passed/1 skipped suites, 1395
  passed/1 skipped tests; typecheck/lint for 9 projects). `/api/metrics` now exposes
  `vaidya_database_up` and outbox gauges across live tenant schemas; blackbox probes cover
  `/api/health` and `/api/health/ready`; the backup scripts write an atomic textfile heartbeat
  for success and failure (preserving last success) and no longer mask failures behind `|| echo`.
  12 rules cover API liveness/readiness, metrics scrape, database, outbox pending/attempt/failure/
  collection, and backup failed/stale/heartbeat-missing/metrics-unavailable; Alertmanager routes
  to the shared ops webhook via the mandatory `OPS_ALERT_WEBHOOK_URL` env value rendered from a
  committed template (secret never committed), with `send_resolved: true`. promtool validated the
  config and all 12 rules; the isolated drill fired and resolved the 8 required-category alerts
  through a local webhook receiver. Out of scope: paging/escalation/inhibition, object-storage
  and WAL/PITR alerts, and the Runbook §6 on-call owner placeholder. Operator actions:
  `OPS_ALERT_WEBHOOK_URL` must be set before bringing up the alerting services, and host-cron
  backups must set `BACKUP_METRICS_DIR` to the host directory mounted into node-exporter. Local
  full suite/CI green; shared dev containers and DB untouched. **Critic audit PASS** (no blockers;
  independent audit at `88cb9a5`). Non-blocking follow-ups from that audit: the drill cleanup can
  leave a `$TMPDIR/vaidya-alert-drill.*` directory after the intentional `missing_db` run and
  `DRILL_PROJECT` overrides break the nested backup call; outbox gauges do a full
  `outbox_events` scan per tenant every 15s (index/retention work needed as volumes grow);
  Deployment-Guide §8's cron example omits `BACKUP_METRICS_DIR` and still shows a stale
  `new/code` path; timer lifecycle and promtool tests are not yet in CI; the
  operational-metrics integration spec can observe `vaidya_outbox_collection_up=0` under
  full-suite parallel DB load (CI run `53196349924` failed once on it and passed on rerun
  attempt 2), so the collection/test race needs hardening. None block 7.9's acceptance.
- [x] **7.10 Contract scanner coverage for `this.api` services.** **Resolved (2027-01-01):** Added 2026-12-31 from the final
  7.5 critic audit: both scanners only match `this.apiClient.*`, but 15 of the 39 frontend
  `*-api.service.ts` files at that time injected ApiClientService as `api` and called `this.api.*` (124 calls:
  41 GET, 40 POST, 37 PATCH, 1 PUT, 5 DELETE; 78 with bodies). Those calls are outside the
  operation and field checks. A temporary-copy probe that generalized the matcher added 124
  calls / 47 requests / 212 request fields and surfaced **31 real request-field mismatches**:
  master-data 22 (saving full Department/Ward/Bed/Role/PlatformDepartment entities through
  Create/Update DTOs), users 8 (POST `/accounts` staff-account payload vs the CreateAccountDto
  schema, which requires accountCode/name/type — a possible route/DTO conflict needing an
  architect decision), and vitals 1 (PATCH `/vitals/:id` `appointmentId`). Extend both scanners
  to recognize any property initialized from `inject(ApiClientService)` (at least `apiClient`
  and `api`), triage/fix the 31 mismatches, and update the coverage counts and guards. **8.7
  update (2027-01-01):** the frontend now has 41 API services; 16 of them (136 calls, including
  all new platform-gst, billing-settings, and inventory calls) use `this.api`, so the blind spot
  has grown. The 8.7 critic manually verified the new 8.7 routes/DTO fields against Swagger and
  found no current mismatch, but they are not protected by CI. Acceptance: all frontend API
  services (currently 41) are scanned for operations and fields, every literal call
  has a matched operation, every declared body is field-checked, mismatches are fixed or
  documented with rationale, and the coverage guard pins the expanded counts. Until this lands,
  do not read 7.5's coverage guarantee as covering the unscanned 15 services.
  **Implementation:** root commits `85dd24f` (scanner and
  DTO/payload fixes) and `763123a` (docs §145/§155/§157 and Module-Reference), frontend `f9c9433`;
  backend CI run `53156768539` and frontend CI run `53156772239` are green. Both scanners now
  discover any property holding an `ApiClientService` via inject/constructor/field (41 services,
  362 calls: 218 `apiClient` + 144 `api`), handle `getBlob` and line-broken calls, and fail on
  untracked calls, unrecognised ApiClientService usage, services with no literal calls, or a
  non-literal path; the contract check fails loudly when the frontend is absent. Coverage before
  → after: 218 calls / 25 services, 390 request fields / 82 requests, 385 response fields / 22
  responses, 200 schemas → 362 calls / 41 services, 634 request fields / 137 requests, 548
  response fields / 34 responses, 203 schemas. 43 field-level mismatches across 36 root causes
  were triaged with no blanket exceptions: 22 master-data/role/catalog request fields, 8
  `/accounts` fields from one schema collision, 1 vitals request field, and 12 billing-settings
  response fields. `/accounts` was a Swagger component-name collision (the accounting
  `CreateAccountDto` overwrote the staff-account DTO), so ledger DTOs were renamed
  `CreateLedgerAccountDto`/`UpdateLedgerAccountDto`/`AccountingDateRangeQueryDto`; price DTOs
  were split per domain (`UpdateLabTestPriceDto`, `UpdateRadiologyItemPriceDto`,
  `UpdateInventoryItemPriceDto`); master-data got explicit create/update DTOs; vitals PATCH drops
  `appointmentId`; billing-settings now includes server-managed response fields and uses
  `UpdateBillingSettingsDto`. 305 typed responses remain without schemas (up from 175 now that
  newly visible services are scanned) — tracked in 7.8. One local full-suite
  tenants.controller test hit a Postgres statement timeout under shared-DB load; focused rerun
  and CI full suite are green. **Critic audit PASS** (no blockers; independent audit at
  `88cb9a5`, 7.10 code `85dd24f`, docs `763123a`, frontend `f9c9433`). Non-blocking follow-ups:
  the integration guard pins total calls but not the 218/144 split separately; field-scanner
  untracked/non-literal enforcement relies on the operation scanner plus the `skippedCalls` pin;
  exotic `this['api']` aliasing is not matched if a recognised direct call also exists (none in
  the current 41 services); bare field declarations without a visibility modifier fail loudly
  through the guards rather than being scanned.

**Final Phase 7 verification (2026-12-31):** backend `nx run-many -t test typecheck lint` =
149 passed / 1 skipped suites, 1266 passed / 1 skipped tests across 9 projects;
`nx format:check --base=remotes/origin/main` green; `api:smoke` 2/2;
`api:openapi-contract` OK (200 **detected** frontend calls across the 24 of 39 scanned services,
398 Swagger operations, 346 request fields across 72 requests, 191 response fields across 8
responses, 160 non-empty schemas; 171 typed responses still lack response schemas → 7.8; 15
`this.api` services / 124 calls are outside the scanner → 7.10). Frontend: `nx sync --check`, format,
lint/test/typecheck (121 suites / 1042 tests) and `staff-console:build` green. Two shared-DB/
pagination test-robustness fixes landed during the final run (`0027481`, `72706d1`). Remote GitHub
Actions: backend run `53003380750` (`fa85973`) and frontend run `53000658656` (`02c502b`) both
passed. Those first real CI runs surfaced and fixed three environment gaps: pnpm 11 needs Node
≥22.13 (workflow uses Node 24), a fresh CI database needs `api:migrate` before tests, and the
smoke spec now seeds the RBAC catalog for its tenant-provisioning case. 7.6, 7.7, 7.8, 7.9, and
7.10 are the open follow-ups.

## Phase 8 — GST and DPDP (active, confirmed 2027-01-01)

**Tech Lead product decisions (2027-01-01):**

- HSN/SAC rates (revised 2027-01-02): each **tenant owns its own HSN/SAC catalog**, which is the
  **only source used when invoicing** — the tenant is the GST taxpayer, and turnover-driven
  obligations (HSN digit depth, e-invoicing, exemption/composition applicability) sit at tenant
  level. The platform-global catalog is an **optional Super Admin-curated template library**:
  tenants browse it and explicitly import codes (with every effective-dated version) into their
  own catalog. There is **no implicit global fallback**; a template applies only after import,
  and an existing tenant code is never overwritten on import. Original 2027-01-01 decision
  (global catalog + tenant overrides as precedence layers) is superseded by this bullet.
- Rate changes are **effective-dated versions with history**; invoice lines keep their tax
  snapshots.
- Auto-captured Lab/Radiology/Pharmacy lines use a **per-item HSN/SAC code resolved against the
  effective tenant catalog**; `billing_settings.defaultTaxPercent` is the fallback only when an
  item has no code or no matching tenant rate, and that default is exposed in settings.
- GST reporting is an **internal HSN/SAC-wise summary plus CSV/XLSX exports**; official
  GSTR-1/3B filing formats are deferred.
- DPDP this round: **consent completeness** (data-sharing purpose, notice text/version,
  marketing-send guard), **access/correction request + grievance intake**, **retention
  configuration**, and **named breach contacts**. Per-patient erasure/anonymisation and
  patient-portal self-service/withdrawal are deferred; the portal remains staff-mediated.
- **ABHA/ABDM, PM-JAY, ESI/PF, and notifiable-disease reporting remain deferred.**
- **Billing/Accounts Staff stay read-only for tenant GST rates** (least privilege): only Hospital
  Admin and Super Admin hold `billing.gst-override.manage`; 8.7 must hide Add/Edit/deactivate
  controls when the user lacks it.
- **Super Admin's lever is the platform-global template library only** (curate templates; no
  cross-tenant catalog endpoint and no implicit application to any tenant); each tenant's own
  catalog stays with Hospital Admin (`billing.gst-override.manage`, kept for backward
  compatibility; labels read "HSN/SAC catalog").
- **The template library starts empty**; Super Admin populates it via the 8.7 UI. Existing tenant
  rates remain preserved in tenant catalogs (they already are tenant-schema rows).
- **A granted Marketing consent remains valid across consent notice versions**; no
  re-consent-on-notice-change is required (Tech Lead decision, 2027-01-01).
- **Manual invoice lines with a supplied HSN/SAC code use `defaultTaxPercent` when no catalog rate
  matches**, consistent with auto-capture; a manual line with no code still uses 0 unless
  `taxPercent` is supplied (Tech Lead decision, 2027-01-01).
- **`GET /billing/settings` is readable with `billing.read`** while edits remain
  `master-data.manage`; Billing/Accounts Staff can open the billing-settings screen read-only
  (Tech Lead decision, 2027-01-01).

- [x] **8.1 GST rate governance (backend).** **Resolved (2027-01-01):** Build a platform-global HSN/SAC catalog editable by
  Super Admin, with effective-dated rate versions and history, plus optional per-tenant overrides.
  Define and enforce precedence by date: tenant override effective for the date → global effective
  rate → no catalog match; global rates are not editable by hospital admins and do not leak across
  tenants. Preserve/migrate existing tenant-scoped `hsn_sac_tax_rates` data, define the migration/
  rollback path, audit rate changes, and add the permission(s) needed (update the RBAC seed and
  tests). Acceptance: effective-date boundaries and override precedence covered by tests; Super
  Admin can create/edit future-dated versions and view history with an audit trail; hospital
  admins cannot edit global rates; migration/backfill/rollback documented and tested; OpenAPI
  metadata on new DTOs. UI is 8.7. **Implementation:** public `hsn_sac_catalog` +
  `hsn_sac_rate_versions` + `hsn_sac_rate_audit_log` (migration 0108) and tenant
  `hsn_sac_rate_overrides`/`hsn_sac_rate_override_versions` (0109); the legacy table was renamed
  `hsn_sac_tax_rates_legacy` and non-deleted rows were backfilled as overrides effective
  `1970-01-01`; resolver uses tenant override then global by IST business date; passed versions are
  immutable; audit is written in the same transaction. Permissions: Super Admin-only
  `billing.gst-catalog.manage`; Hospital Admin + Super Admin `billing.gst-override.manage`;
  billing staff stay read-only (Tech Lead decision) and the platform-only GST permission is
  stripped from customer JWTs. Rollout requires `api:seed-rbac` (docs updated); isolated critic
  audit PASS (153 suites / 1288 tests green in isolation). Commits `5750121`, `1eea435`,
  `89011a2`. **Historical note:** precedence was revised by 8.9 (2027-01-02) — the tenant catalog
  is the only resolution source and the global catalog is a template library with explicit
  import; the tenant→global fallback above no longer applies.
- [x] **8.2 HSN/SAC-driven auto-capture and billing settings (backend).** **Resolved (2027-01-01):** Depends on 8.1. Add a
  nullable HSN/SAC code to billable lab tests, radiology imaging items, and inventory/pharmacy
  items with API support to set it; at charge-capture resolve the per-item code against the
  effective catalog for the invoice date (tenant override → global → `defaultTaxPercent` fallback
  when no code/matching rate); use the same catalog for manual invoice HSN/SAC lookup. Ensure
  `defaultTaxPercent` is exposed by billing-settings API, and keep historical invoice line
  snapshots immutable. Acceptance: mapped items get the effective rate; effective-date boundary,
  override precedence, and fallback tests; auto-captured invoice lines carry the resolved
  taxPercent; manual lookup and auto-capture agree; existing invoice snapshots unchanged; catalog-
  item tests/OpenAPI metadata updated. **Implementation:** migration 0112 adds nullable
  `hsnSacCode` to lab tests, radiology items, and inventory/pharmacy items (create/update DTOs,
  trim/uppercase, clear, max 20; no backfill); auto-capture resolves the per-item code at the
  invoice's IST date (override → global) and falls back to `defaultTaxPercent` only when no
  code/rate matches; manual lookup uses the same resolver and now the same default fallback for
  an unmatched code (no-code manual lines stay 0 unless explicit); invoice-line snapshots are
  immutable; billing-settings API exposes `defaultTaxPercent` and GET is readable with
  `billing.read` (PATCH remains `master-data.manage`). Critic audit PASS; full local suite 157
  passed/1 skipped suites, 1334 tests; CI green on `aac8bd8` after the public-schema migration
  race was fixed (`b8a5740`/`aac8bd8`). Commits `702edd3`, `b8a5740`, `aac8bd8`, `5bddb8e`,
  `0952b5f`. Notes: existing catalog items stay uncoded and therefore use defaultTaxPercent until
  an admin assigns codes; the 8.7 route-guard follow-up lets billing.read users view the page
  read-only. Docs §152/§153. **Historical note:** revised by 8.9 (2027-01-02) — auto-capture
  resolves the tenant catalog only (no implicit global fallback); the per-item code and
  `defaultTaxPercent` fallback behavior is unchanged.
- [x] **8.3 GST outward-supply reporting exports (backend).** **Resolved (2027-01-01):** Extend the internal GST summary
  (`/billing/reports/gst-summary` and the UI in 8.7) to produce HSN/SAC-wise outward-supply totals
  by tax rate with CGST/SGST/IGST split, taxable value, total tax, and invoice totals for a date
  range, using invoice-line snapshots; add permission-gated CSV and XLSX exports. No official
  GSTR-1/3B filing formats in this round. Acceptance: totals reconcile to invoice data; both
  export formats return correct, parseable content; date-range, permission, and snapshot tests;
  endpoints documented with OpenAPI metadata. **Implementation:** the summary now returns
  HSN/SAC × tax-rate rows, totals, and invoice-header totals from invoice-line snapshots; CSV and
  XLSX exports include reconcilable `TOTAL` / `INVOICE_TOTALS` rows; bounds are date-only
  `YYYY-MM-DD` matching the IST business-date rule; tests cover reconciliation, snapshot
  immutability, date boundaries, permission gating, and tenant isolation. Critic audit PASS
  (isolated full suite 155 suites / 1298 tests). Commits `362625a`, `dbb9a24`, `cbc2e33`,
  `62d63fc`. Caveats: amount-based returns are not allocated to HSN/SAC buckets (documented);
  CSV formula-injection hardening is an optional repo-wide follow-up; official GSTR formats are
  deferred and UI is 8.7.
- [x] **8.4 DPDP consent completeness (backend).** **Resolved (2027-01-01):** Add `DataSharing` as a consent purpose (explicit
  opt-in, nothing pre-granted) across entity/DB constraint/API; store versioned consent notice
  text and record the notice version (and safe snapshot/reference) on each consent decision;
  expose current notice/version via API. Add a marketing-send guard hook that denies sends unless
  a current granted `Marketing` consent exists (no outbound sender exists yet; prove with tests).
  Preserve existing consent rows safely; portal self-service/withdrawal remains deferred and no
  erasure is added. Acceptance: migration/backfill safe; DataSharing and notice-version capture
  tested through registration and update paths; guard tested for granted/withdrawn/missing
  consent; API/OpenAPI metadata; authorization/audit unchanged or stronger. **Implementation:**
  DataSharing appended to the purpose enum with explicit opt-in; platform
  `consent_notice_versions` (0111) seeds v1 and is read-only to tenants; consent rows store
  noticeVersion + noticeContentHash (legacy rows keep NULL, never backfilled); migration 0110
  widens the purpose check and adds the all-or-nothing notice reference; marketing guard
  (`MarketingConsentGuardService`) fails closed on missing/declined/withdrawn/deactivated/
  cross-tenant consent. Critic audit PASS after the frontend `PatientConsent` notice-field fix;
  isolated targeted tests 9 suites/53 tests green; CI green on backend `a004834` + frontend
  `b8e12d9`. Commits `88a49ce`, `7c09c5b`, frontend `b8e12d9`. Notes: notice authoring/publishing
  API and UI are not built (8.8/operator versions); re-consent-on-notice-change is deliberately
  not required (Tech Lead decision; guard checks current granted state only); unit test for the
  404 no-notice path is desirable but not a blocker.
- [x] **8.5 DPDP data-subject rights and grievance intake (backend).** **Resolved (2027-01-01):** Add tenant-scoped records
  linked to a patient for access/correction requests and grievances, with status/resolution,
  requester/actor and timestamps, audit trail, and permission-gated create/list/get/update APIs
  (staff-mediated). Include a DPDP-request marker/link for correction requests without changing
  ordinary patient CRUD semantics; no per-patient erasure/anonymisation or portal surface this
  round. Acceptance: lifecycle and validation tests, patient linkage, tenant isolation,
  permission checks and RBAC seed updates, audit trail; no deletion of clinical/billing records.
  **Implementation:** new `privacy` module, migration 0113 with never-deleted
  `data_subject_requests` (Access|Correction; Open → InProgress → Completed|Rejected) and
  `grievances` (Open → InProgress → Resolved|Rejected), patient FK RESTRICT, validated lifecycle,
  terminal-state immutability, same-transaction correction marker audit on the patient (Completed
  only), `privacy.read`/`privacy.manage` (Hospital Admin + Super Admin manage; Auditor read) and
  the `privacy` prefix always-on in package filtering. Commits `12bb758`, `c9fccc5`, `8fbb342`,
  `6639e13`; CI green on `d66cb0f`; full privacy targeted suites green; critic audit PASS
  (no blockers).
  UI is 8.8; erasure/portal remain out of scope.
- [x] **8.6 DPDP retention configuration and named breach contacts (backend).** **Resolved (2027-01-01):** Add tenant-level
  retention-policy configuration by data category with a safe evaluation/dry-run/flagging path;
  do not enable automatic irreversible deletion of PHI, clinical, or billing records this round,
  and do not hard-code statutory durations (defaults disabled until an admin configures them).
  Add validated storage for named Incident Commander / DPO / Legal breach contacts with API/audit.
  Update Runbook §8 and the India-compliance roadmap rows #1/#2/#3/#8 to match shipped state.
  Acceptance: configuration APIs and validation, dry-run candidate evaluation without deletions,
  contact storage/audit tests, docs accurate; any category/duration policy left to a documented
  admin setting rather than invented. **Implementation:** tenant migration 0114 adds never-deleted
  `retention_policies` and `breach_contacts`; retention categories Patients/Clinical/Billing/Lab/
  Radiology with enabled flag, retentionDays 1–36500 and notes (no statutory defaults), GET/PUT,
  dry-run `evaluate` returning candidate counts + a bounded flagged sample and a same-transaction
  audit flag, with **no deletion** of domain tables; breach contacts for IncidentCommander/DPO/
  Legal with name plus at least one of email/phone, GET/PUT, audit and no delete. Runbook §8 and
  roadmap rows #1/#2/#3/#8 updated; DS §156. Commits `10c2c1a`, `28558e7`; full local suite 161
  passed/1 skipped suites / 1382 tests; CI green on `28558e7`; critic audit PASS (no blockers). UI is
  8.8b (in progress); automatic deletion/enforcement, statutory durations, per-patient erasure
  and portal self-service remain out of scope.
- [x] **8.7 GST frontend.** **Resolved (2027-01-01):** Build the Super Admin UI for the global HSN/SAC catalog (list,
  effective-dated add/edit, history) and optional tenant overrides; expose `defaultTaxPercent` in
  billing settings; add HSN/SAC fields to the lab, radiology, and inventory/pharmacy item forms;
  add CSV/XLSX export controls to the GST summary UI. Honor the permission model (hospital admins
  cannot edit global rates). Acceptance: routes/menus permission-gated, component/API tests, and
  frontend lint/typecheck/test/build green. Billing/Accounts Staff without
  `billing.gst-override.manage` must not see Add/Edit/deactivate controls; Super Admin gets the
  global-catalog UI only, and that UI must let Super Admin populate the initially empty catalog.
  Depends on 8.1–8.3. **Implementation:** commits `189eb00` (Super Admin catalog route under
  PlatformShell + `billing.gst-catalog.manage`, effective-dated versions/history, empty-catalog
  prompt; tenant override version/history UI gated on `billing.gst-override.manage`;
  `defaultTaxPercent` in settings; HSN/SAC fields and add/edit dialogs on lab, radiology, and
  inventory/pharmacy item forms; GST summary invoice totals + CSV/XLSX exports) and `fe9c399`
  (billing.read can open `/admin/billing-settings` read-only; writes stay permission-gated).
  Critic audit PASS; frontend CI green on `189eb00` and `fe9c399`; staff-console 120 suites /
  1027 tests green. The contract checker still passes (204 calls / 40 services, 368 request
  fields / 76 requests, 195 response fields / 8 responses), but the new `this.api` calls are
  outside it — see 7.10; 175 typed responses still lack response schemas — see 7.8.
- [x] **8.8 DPDP frontend.** **Resolved (2027-01-01):** UI for DataSharing consent and versioned notice on registration and
  the consent-management dialog; staff UI for access/correction requests and grievance intake;
  retention-policy and breach-contact configuration screens. Keep the portal staff-mediated (no
  portal self-service this round). Acceptance: permission-gated UI, component/API tests, and
  frontend lint/typecheck/test/build green. Depends on 8.4–8.6.
  **Implementation:** first slice under task-18 — `94c7bba` (DataSharing purpose/options and
  versioned notice UI, noticeVersion/hash display, submit disabled when no notice is available)
  and `d9d582c` (privacy.read/manage permissions, data-subject request + grievance list/create/
  update screens, routes/menu/titles). Second slice `76e7a92` (retention-policy configuration for
  the five categories with edit modal and dry-run evaluation/no deletion; breach-contact
  configuration for three roles with trimmed/validated input and at-least-one-channel rule;
  full-replacement PUT payload handling; privacy.read/manage gating; routes/menu/titles).
  Frontend staff-console 126 suites / 1095 tests green; lint/typecheck/build/format green;
  frontend CI green on `76e7a92`. Local OpenAPI contract check: 218 calls / 41 services, 390
  request fields / 82 requests, 385 response fields / 22 responses, 200 non-empty schemas, 0
  violations (175 typed responses still lack response schemas → 7.8). Critic audit PASS (no
  blockers; the full 8.8 audit verified 8.8a and 8.8b together and confirmed all five 8.6
  retention/breach operations are contract-covered);
  portal self-service and per-patient erasure remain out of scope.

**Phase 8 final verification (2027-01-01):** all confirmed GST + DPDP scope (8.1–8.8) is
implemented, pushed, CI-green, and critic-audited PASS with no blocking findings. Backend CI run
`53138997444` on `742d6f1` succeeded (all suites, typecheck, lint, and the OpenAPI contract check
against frontend `76e7a92`); frontend CI run `53138601286` on `76e7a92` succeeded (staff-console
126 suites / 1095 tests plus lint, typecheck, format and build). OpenAPI contract: 218 frontend
calls across 41 services, 390 request fields across 82 requests, 385 response fields across 22
responses, 200 non-empty schemas, 0 violations. Known gaps carried forward: 16 `this.api`
services / 136 calls remain outside the contract scanner (7.10); 175 typed frontend responses
still lack Swagger response schemas (7.8); 7.6, 7.7 and 7.9 remain open. Deferred by confirmed
product decision: official GSTR-1/3B formats, per-patient erasure/anonymisation, patient-portal
self-service/withdrawal, and ABHA/ABDM, PM-JAY, ESI/PF and notifiable-disease reporting.

- [x] **8.9 Tenant-owned HSN/SAC catalog with explicit template import.** **Resolved (2027-01-02,
  Tech Lead revisit):** The tenant is the GST taxpayer, so its own HSN/SAC catalog is the only
  source used when invoicing; the platform-global catalog is demoted to an optional Super Admin
  template library with **explicit** import and no implicit fallback. Acceptance: resolution reads
  only the tenant schema (global templates never resolve); a tenant can browse active templates
  (`billing.read`) and copy selected codes plus all effective-dated versions into its own catalog
  (`billing.gst-override.manage`), with existing tenant codes skipped and reported rather than
  overwritten; tenant isolation and audit trail covered by tests; UI relabeled "HSN/SAC Catalog"
  (tenant) and "HSN/SAC Template Library" (Super Admin) with an import dialog; docs updated.
  **Implementation:** `gst-rate-resolver.util.ts` drops the global query (`source` is always
  `tenant`); `hsn-sac-tax-rates.service.ts` adds `listTemplates`/`importTemplates` exposed as
  `GET /billing/hsn-sac-rates/templates` and `POST /billing/hsn-sac-rates/templates/import`
  (new DTOs; copies all template versions, writes tenant `audit_records`, skip reasons
  `already-exists` / `not-found` / `inactive` / `no-rate`); permission keys unchanged
  (`billing.gst-catalog.manage` = template writes, `billing.gst-override.manage` = tenant catalog
  writes, including import); `PlatformGstCatalog` UI and tenant Billing Settings UI relabeled with
  the import dialog. No schema migration and no RBAC reseed required (tables and keys unchanged;
  the template library already starts empty). Verified: backend `api:typecheck`, `api:lint`,
  `api:openapi-contract` (364 frontend calls / 41 services matching 426 Swagger operations),
  focused billing suites (governance integration + HTTP governance + invoices + charge-capture +
  GST unit), and the full backend suite (163 suites / 1411 tests passed, 1 skipped; the only
  failing suite was `platform-branding`, which needs MinIO and is unrelated to GST — local
  ObjectStorageService bootstrap fails with the dev MinIO down, and it passes/fails the same way
  on this machine independent of this change); frontend `nx sync --check`, `format:check`,
  `run-many -t lint test typecheck` (128 suites / 1113 tests) and `staff-console:build` green.
  Docs updated: Development-Standards §149/§152/§155, Module-Reference, Runbook, new-features
  #20. Independent critic audit PASS (no blocking findings; non-blocking notes: concurrent-import
  unique-constraint race is safe (transaction rolls back, UI blocks double-submit), stale doc/UI
  wording cleaned in a follow-up docs commit, historical migration comments left as history).

## Dependencies worth calling out explicitly

- **Phase 3, item 9** (load test) should follow items 6–7, not precede them.
- [x] **Resolved (2026-08-20):** `migrate.ts`/`migrate-tenants.ts` (and the `seed-rbac`/
      `seed-initial-setup` runners) can't be invoked outside Jest — the nx targets hung with no
      output. Root cause: the swc-node ESM loader (`--import @swc-node/register/esm-register`)
      keeps two worker IPC pipes open, and `data-source.ts` registers a never-cleared
      pool-monitor `setInterval` when `NODE_ENV !== 'test'` — so the work completed fine but the
      process never exited. Fixed with explicit `process.exit(0)` on success in all four runner
      scripts (they already exited 1 on error). Verified: `nx run api:migrate` and
      `api:migrate-tenants` exit 0, and `migrate-tenants` now backfills the new
      `discharge_summaries` migration (0030) onto existing dev tenant schemas. **Also fixed the
      migration-tracking drift it surfaced:** the 0008 patients migration was renamed in the
      `3741e67`/2026-08-14 fix, so any schema provisioned before that records the old name and
      TypeORM tries to re-apply it (`relation "patients" already exists`); the three pre-fix dev
      schemas' `migrations` rows were renamed to match the current
      `CreatePatientTables0008_2000000000005`. See `Development-Standards.md` §26.
- [x] **Resolved (2026-08-20):** the codebase-wide "actor fields are client-supplied" gap — every
  domain module's actor fields (`enteredBy`, `verifiedBy`, `sampleCollectedBy`, `scannedBy`,
  `reportEnteredBy`, `createdBy`, `receivedBy`, `returnedBy`, `refundedBy`, `dispensedBy`,
  `fulfilledBy`, `recordedBy`, `requestedBy`, `orderedBy`, `completedBy`, `transferredBy`,
  `dischargedBy`, `preparedBy`, `reviewedBy`, `triagedBy`, tenant `createdBy`) are now derived
  from the authenticated principal: each service resolves the actor via
  `TenantContextService.getAccountId()` (set by `TenantContextMiddleware` from the verified JWT)
  with the caller-supplied value only as a fallback for non-HTTP callers, and the DTO fields are
  optional-but-ignored. **Deliberate exception:** triage's `broughtBy` (who accompanied the
  patient — a companion, not the logged-in user) stays client-suppliable. 26 new integration
  tests pin the override across all 10 modules. See `Development-Standards.md` §25. Along the way
  this pass **found and fixed a real defect**: the `DischargeSummary` entity was never registered
  in `data-source.ts` and no migration created `discharge_summaries`, so every discharge-summary
  endpoint threw `EntityMetadataNotFoundError` — the earlier "verified live" check-off was wrong
  (it only confirmed the routes mapped). Fixed with entity registration + migration `0030`
  (`CreateDischargeSummaryTable0030`); `admissions.service.integration-spec.ts` now covers
  preparedBy/reviewedBy too.
- [x] **Resolved (2026-08-20):** `InvoicesService.recordPayment`/`.cancel` missing locks — both
  methods already take `pessimistic_write` on their initial invoice lookup in HEAD (added in
  `c416f0a`, 2026-08-14, the same commit that introduced the billing adapters); the review that
  flagged this predates that commit, so the item was stale. Verified in code (`cancel`,
  `recordPayment`, and `createReturn` all lock).
- [x] **Resolved (2026-08-20):** the flaky
  `persisting-reporting-event-publisher.integration-spec.ts` "SQL-level failure" test. Root cause:
  `runInTenantSchema` sets `search_path` to `("tenant_X", public)`; when the test renames the
  tenant's `reporting_events` table away, the unqualified INSERT falls through to a stale
  `public.reporting_events` leftover from the pre-tenant-schema era, so the failure surfaces as
  42501 `permission denied for table reporting_events` (the tenant role has no grants on public
  tables) instead of the expected 42P01 `relation ... does not exist` — and the old assertion only
  accepted 42P01. The assertion now accepts both SQL-level failure modes; the
  business-transaction-commits invariant is unchanged. Related gotcha also found: the global RBAC
  catalog tables (`roles`/`permissions`/`role_permissions`) live in `public`, not per tenant, so
  removing a mapping from `seed-rbac-catalog.ts` never propagates to an existing dev DB — four
  leftover `Super Admin → patients.*` rows from an older seed made
  `seed-rbac-catalog.integration-spec.ts` fail until deleted by hand.
- [x] **Resolved**: `database/migrations/0008-create-patient-tables.ts`'s migration `name` had a
  malformed timestamp suffix (`CreatePatientTables0008200000000008`, parsing to `8200000000008`),
  sorting it dead-last among all 28 migrations instead of 8th and breaking every migration with an
  FK on `patients` on any freshly-provisioned schema. Found and fixed during the 2026-08-14
  architecture-review pass; see `Development-Standards.md` §23 for the full analysis.
- [x] **Resolved (2026-08-17, commit `56c5ae6`):** `encounters.controller.integration-spec.ts`
  hanging in isolation — root cause was `ThrottlerStorageRedisService` defaulting to port 6379
  while the dev compose maps Redis to 6380; every authenticated HTTP request hung retrying
  (ioredis `maxRetriesPerRequest`) and blew past Jest's timeout. Documented in `app.module.ts`'s
  throttler comment block.
- [x] **Resolved (2026-08-20):** the `DepositsService.list`/`InvoicesService.list` positional-arg
  signature mismatch — the tests were stale (pre-pagination). All four call sites now use the
  query-object signature and assert the `{ data, meta }` shape (`meta.total`/`meta.page`/
  `meta.limit`); `appointments.service.integration-spec.ts` had the same two stale patterns and
  was fixed alongside.
- **New infra note (2026-08-20):** full-AppModule integration suites need more than Jest's
  default 5000ms per hook/test when many suites run in parallel workers;
  `apps/api/jest.config.cts` now sets `testTimeout: 60000`. Separately, the ThrottlerGuard
  previously shared ONE Redis-backed counter across every parallel test app instance, so a
  full-suite run could aggregate past the guest/authenticated limits and 429 unrelated suites; in
  test mode (`NODE_ENV=test`) the throttler now uses its default per-app in-memory storage (the
  real guard path still runs; see `app.module.ts`). Both verified with the full suite green
  (2026-08-20).
- [x] **Resolved**: `eslint.config.mjs`'s `boundaries/elements` never tagged `lab`/`radiology`/
  `pharmacy`/`inventory` — the module-boundary lint had zero coverage of the four newest, most
  cross-coupled domains, and (exploiting that blind spot) Lab/Radiology/Pharmacy were bypassing
  `OrdersService` to mutate `OrderItem` directly and calling `InvoicesService` directly (an
  unsanctioned, wrong-direction `→ billing` edge). Fixed during the 2026-08-14 architecture-review
  pass; see `Development-Standards.md` §23.
- [x] **Cross-cutting gap, resolved**: `InventoryProcurementService.listByVendor`,
  `InventoryRequisitionService.listByDepartment`, `LabWorkflowService.listByOrderItem`, and
  `OrdersService.list` used to silently return ALL tenant rows when their filter query param was
  omitted (TypeORM's `find({ where: { x: undefined } })` drops the WHERE clause entirely). Done: a
  shared `requireParam()` helper in `@hospital/pagination` now throws `BadRequestException` when
  any of the four is omitted; see
  `new/docs/superpowers/plans/2026-08-09-pagination-required-filters.md`. Along the way, also
  fixed a real pagination-clamp regression discovered during this item's review (an in-flight,
  previously-uncommitted `@hospital/pagination` library had deleted `OrdersService.list`'s
  `Math.min(limit, 100)` clamp without replacing it — `limit` was effectively unbounded for a
  window). **Deliberately excluded, staying optional:**
  `InventoryProcurementService.listStockBalances` (`itemId`) and `PatientsService.findAll`
  (`q`/`phoneNumber`/`patientNo`) — both are legitimate whole-tenant browse/search views, not "list
  one parent's children."
