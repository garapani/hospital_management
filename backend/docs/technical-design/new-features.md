# Pending Additions and New Features

This list is based on the current technical design review plus the PRD open questions. It separates implementation gaps from future product modules.

> **Status note:** Items marked `[Resolved]` below have already shipped; their original
> descriptions are kept intact for history. Cross-check `mvp-status.md`, `review-comments.md`, and
> `claude-code-tasks.md` for current implementation details.

## Must Add Before Production

### 1. [Resolved] JWT-backed request authentication and authorization

> **Resolved:** `AuthContextMiddleware` verifies `Authorization: Bearer <token>` on protected
> routes; see `review-comments.md`.

Current protected routes still trust headers such as `x-tenant-id` and `x-permissions`. Add a real JWT guard that:

- Validates `Authorization: Bearer <token>` on protected routes.
- Derives `accountId`, `hospitalId`, `roles`, `permissions`, and `patientId` from verified JWT claims.
- Replaces client-controlled permission and tenant headers for application security decisions.
- Keeps temporary header-based behavior only for tests/dev if explicitly documented.

Related review comments: `review-comments.md` authorization finding.

### 2. [Resolved] Database-enforced tenant isolation

> **Resolved:** Per-tenant `NOLOGIN` Postgres roles + schema grants with `SET LOCAL ROLE` are
> implemented; see `review-comments.md`.

The docs promise Postgres-level tenant isolation, but the current code uses one DB user and `SET search_path`. Add one of these enforcement models:

- Per-tenant DB roles with schema grants and controlled role switching.
- Or a consciously documented alternative, such as a single role plus stricter application checks, if DB grants are deferred.

Required additions:

- Tenant provisioning must create/apply schema permissions.
- Migrations must preserve grants for each tenant schema.
- Integration tests must prove one tenant cannot read another tenant's schema even if the application sets the wrong tenant context.

### 3. [Resolved] Nx module-boundary enforcement

> **Resolved:** `@nx/enforce-module-boundaries` and `eslint-plugin-boundaries` are configured in
> `backend/code/eslint.config.mjs` and run in CI (`pnpm exec nx run-many -t test typecheck lint`);
> see `review-comments.md`.

The architecture depends on logical bounded contexts, but lint enforcement is not wired yet. Add:

- ESLint flat config.
- Nx project tags per domain or layer.
- `@nx/enforce-module-boundaries` rules.
- CI `lint` target.
- At least one negative test or documented example showing forbidden cross-domain imports.

### 4. [Resolved] Production deployment path

> **Resolved:** `backend/code/Dockerfile`, `backend/code/docker-compose.prod.yml`, and
> `Deployment-Guide.md` now match the repo's env vars and build output; see `review-comments.md`.

The deployment guide is ahead of the implementation. Add or fix:

- Correct environment variable names: `DB_USERNAME`, `DB_DATABASE`, `DB_HOST`, `DB_PORT`, `DB_PASSWORD`, `JWT_SECRET`.
- A clear migration command or startup migration strategy.
- Correct build output path and production start command.
- Production Dockerfile and production `docker-compose.yml`.
- A secret handling pattern for production.

### 5. [Resolved] Shared integration-test tenant helper

> **Resolved:** Shared `inTenant()` helper exists at
> `backend/code/apps/api/src/testing/tenant-test-context.ts`; see `review-comments.md`.

The docs describe a shared `inTenant()` helper, but tests currently define local helpers. Add a real test utility that:

- Creates or reuses a test tenant schema.
- Runs code inside `TenantContextService.run(...)`.
- Offers predictable cleanup.
- Defines whether tests are transaction-rollback based or schema-drop based.
- Documents how audit/reporting subscribers behave in tests.

## Operational Additions

### 6. Backup and restore runbooks

Add concrete runbooks for:

- Full Postgres backup and restore.
- Per-tenant schema restore.
- WAL/archive configuration, if used.
- Offsite backup sync.
- Restore verification drills.

### 7. Hardware failure recovery plan

The PRD requires offsite backups but does not define recovery mechanics. Add:

- Target recovery time.
- Spare hardware or hosting fallback plan.
- Step-by-step rebuild procedure.
- DNS/reverse-proxy cutover steps.
- Owner and escalation path.

### 8. Reference server sizing and load test

Before hosted onboarding, add:

- Reference CPU/RAM/disk profile.
- Load-test scenarios for 10-20 tenants.
- Baseline API latency, DB CPU, DB connections, and storage growth.
- Noisy-neighbor test cases for reporting/import-heavy tenants.

### 9. Connection pooling and tenant limits

Add PgBouncer or equivalent pool configuration:

- Global and per-tenant connection caps.
- Statement timeouts for expensive queries.
- Query metrics tagged by tenant.
- Alerts for noisy-neighbor behavior.

### 10. Observability stack

The PRD names OpenTelemetry, Prometheus, Grafana, and Loki. Add:

- Application metrics endpoint.
- Structured logs with correlation ID and tenant ID.
- Trace instrumentation for API, DB calls, and key domain operations.
- Dashboards and alert rules.

## Platform Features Still Needed

### 11. [Resolved] Redis integration

> **Resolved:** Redis is integrated (`ioredis` + `@nest-lab/throttler-storage-redis` in
> `backend/code/package.json`, `redis:7` service in CI).

The PRD lists Redis for sessions, rate limiting, master-data cache, and permission cache invalidation. Add:

- Redis container/config.
- Rate limiting.
- Permission cache with invalidation on role/permission changes.
- Master-data read-through cache, if still desired.

### 12. [Resolved] MinIO/object storage integration

> **Resolved:** `@hospital/object-storage` exists at `backend/code/libs/object-storage/`.

The PRD lists MinIO for DICOM, PDF reports, Excel exports, and documents. Add:

- Object storage client module.
- Per-tenant object namespace policy.
- Upload/download APIs.
- Backup policy for object data.

### 13. [Resolved] Reporting dashboard read APIs

> **Resolved:** Read APIs and CSV/PDF/Excel exports exist in
> `backend/code/apps/api/src/reporting/` (`reporting-query.service.ts`, `reporting.controller.ts`).
> The Phase 6 aggregation/UI follow-through is complete (2026-12-31):
> `GET /reporting/dashboard/overview` supplies one date-filtered aggregate read model, and the
> staff-console overview renders KPIs, net-revenue/event-mix charts, breakdowns, and date-range-
> filtered event/export flows. See `pending-tasks.md` Phase 6 and `Development-Standards.md` §143.

The event archiver exists as capture-only. Add later:

- Reporting query endpoints.
- Dashboard aggregation models.
- RBAC for reporting/audit readers.
- Export endpoints for government or operational reports.

### 14. India compliance roadmap

> **Progress (2026-12-31):** the roadmap's #1 gap is partially implemented — DPDP consent
> capture for Registration/Treatment/Marketing via `patient_consents` and the patient UI.
> Remaining: data-sharing consent, notice-version storage, marketing-send enforcement, and
> patient self-service. See `india-compliance-roadmap.md` #1.

Billing has GST-oriented behavior, but the broader adapter roadmap is still open. Add product specs for:

- GST invoice compliance finalization.
- ABHA/ABDM integration trigger and scope.
- PM-JAY integration trigger and scope.
- ESI/PF integration trigger and scope.

### 18. Real doctor availability/scheduling model

`AppointmentsService.getDoctorSchedule()` assumes a fixed 16-slot day ("8-hour workday with
30-minute slots") — there's no doctor working-hours/shift model anywhere in the codebase; `doctorId`
is just a raw UUID with no profile or schedule entity behind it. The appointment-conflict checks in
`create()`/`update()` inherit the same blind spot: they only check for an exact double-booked slot,
never whether a doctor is even scheduled to work that day/time. Add:

- A doctor availability/schedule entity: working days, shift hours, per-doctor or per-department
  slot duration.
- Exception handling: leave, one-off unavailability, holiday overrides.
- `getDoctorSchedule()` computing real bookable slots from that model instead of the hardcoded
  constant.
- `create()`/`update()` conflict checks validating the requested slot falls within the doctor's
  actual availability, not just checking for an exact double-booking.

Related review comments: code-review-findings-2026-08-25.md, appointments module, P2
(`appointments.service.ts:165-187`).

### 19. Apply an approved SSU subsidy to Billing

`SsuService` validates `subsidyPercent` (0-100) on `openCase` and records it on the case, but
nothing applies it: an Approved case's write-off never reaches any invoice, so Billing has no
idea the case exists. Applying it means touching the invoice money math and the revenue journal:

- A subsidy amount derived from the patient's Approved (not yet Closed) SSU case at invoice
  total-computation time — `InvoicesService.create()` (manual invoices), and the open-invoice
  recompute in `captureChargeForOrderItem()` — plus the return path (`createReturn()`) so a
  subsidized invoice reverses correctly.
- A contra/discount journal for the write-off portion (the current charge-capture journal books
  the full line amount), and the invoice-status recompute (`paidAmount >= totalAmount`) staying
  correct when a subsidy is later closed.
- A decision on interaction with manual line `discountAmount`, the still-open 0% tax capture
  gap, and whether a closed subsidy retroactively re-prices outstanding invoices.

Related review comments: code-review-findings-2026-08-25.md, ssu module, P2
(`ssu.service.ts:72`).

### 20. [Partially Resolved — IGST/place-of-supply, HSN/SAC-driven tax and internal GST reporting resolved; official GSTR-1/3B formats deferred] Full India GST model: IGST, place of supply, HSN/SAC-driven tax

**Place-of-supply/IGST slice resolved (2026-09-03)** — see pending-tasks.md Phase 4's "GST
IGST / place-of-supply split" entry for what shipped and what's still explicitly out of scope
(no frontend UI to enter a patient's stateCode, no states-master-catalog validation). The
HSN/SAC-driven tax and internal GST reporting bullets below shipped in Phase 8
(pending-tasks.md 8.1–8.3, revised 8.9); official GSTR-1/3B filing formats remain deferred.

Invoicing was CGST/SGST-only before that fix: every taxed line split 50/50 into cgst/sgst
(`invoices.service.ts:156-157`), `billing_settings` carries a single `stateCode`, and the
recently-added `defaultTaxPercent` applies one flat rate to auto-captured lines. Inter-state
supply could not be invoiced correctly (the finding's own "live Phase-1 gap"):

- ~~Place-of-supply rules: a line whose supply crosses state lines must attract IGST, not
  CGST/SGST — needs the patient/customer state vs. the hospital's `stateCode`, and per-line
  tax-type selection or derivation.~~ Done — see above.
- ~~HSN/SAC-driven tax: lines already carry a free-text `hsnSacCode`; a catalog of HSN/SAC → GST
  rate would let tax derive from the code instead of a single default.~~ Done — Phase 8.1/8.2
  shipped effective-dated rate catalogs and per-item HSN/SAC auto-capture; revised Phase 8.9
  (2027-01-02) makes each tenant's own catalog the only invoicing source and the platform-global
  catalog an optional template library with explicit import (no implicit fallback).
- GST reporting: internal HSN/SAC-wise summary plus CSV/XLSX exports shipped in Phase 8.3;
  official GSTR-1/3B filing formats remain deferred. (The GST-liability ledger account this bullet
  references exists — see Dev Standards §86 — and capture/payment journals post output tax to it.)

Related review comments: code-review-findings-2026-08-25.md, billing module, P3
(`invoices.service.ts:156-157`).

### 21. Prorated mid-period subscription changes

A mid-period package upgrade (or downgrade) on a platform subscription re-prices the next full
period at the new rate with no proration — `subscribe()` updates `pricePerCycle` in place and
`issueInvoice` snapshots it at issue time, so the current period is never partially re-priced
(code-review-findings-2026-08-25 platform-billing P3). Add:

- A proration model: partial-period amounts when the package or cycle changes mid-period (e.g.
  days-remaining-based credit on the old rate plus the new rate from the change date).
- A decision on the interaction with already-issued invoices (the current invoice snapshots the
  old price; does the change credit/adjust it, or apply from the next period?).
- The same treatment for mid-period billing-cycle switches (monthly → annual), which today reset
  the period start.

Related review comments: code-review-findings-2026-08-25.md, platform-billing module, P3
(`subscription-billing.service.ts:91-98`).

### 22. Logout and refresh-token revocation

There is no logout endpoint and no way to revoke a refresh token: refresh uses stateless JWT
rotation (each refresh issues a new token, so an *old* token can't be replayed after use), but a
token that was stolen outright stays cryptographically valid until its 7-day expiry
(code-review-findings-2026-08-25 auth P3). Add:

- A revocation store — the natural home is the Redis integration (`new-features.md` #11): a
  blacklist keyed by token id (jti) with the token's remaining TTL, checked on every
  refresh/access validation, or a server-side session/allowlist the token points into.
- `POST /auth/logout` (authenticated) that revokes the presented refresh token, and revocation on
  password change / account deactivation / lockout.
- A decision on whether access tokens stay short-lived-stateless (revoked only on refresh) or
  become checkable per request.

Related review comments: code-review-findings-2026-08-25.md, auth module, P3
(`auth/auth.service.ts`).

### 23. Notification retention / cleanup job

`notifications` rows accumulate forever — there's no retention path (code-review-findings-2026-08-25
notifications P3, index half fixed in migration 0087). Add:

- A cleanup job (this codebase has no scheduler yet — a cron/worker or an admin-gated endpoint)
  that deletes read notifications older than a retention window (e.g. 90 days), and a decision on
  whether unread notifications age out too.
- Index/query review once the cleanup runs at volume: the two new query-shape indexes (0087) are
  the read side; a delete-heavy job may want a `(isRead, createdAt)`-shaped index for the scan.

Related review comments: code-review-findings-2026-08-25.md, notifications module, P3
(`migrations/0028-create-notifications-table.ts:22`).

### 24. Audit read-access to PHI

The audit trail records inserts/updates/deletes of auditable entities, but reads are never
tracked — there's no read-event infrastructure at all (code-review-findings-2026-08-25 audit P3).
For a hospital EMR, knowing who *viewed* a patient record is as compliance-relevant as who
changed it. Add:

- A read-tracking mechanism: either audit events on PHI read endpoints (patient master, clinical
  notes, results, prescriptions, billing) or a lighter access-log that records (accountId, record
  type, recordId, timestamp) without the full diff.
- A decision on volume: read events vastly outnumber writes, so an unbounded per-read audit row
  is a storage and index-design question (the 0090 indexes are the write-side shapes; reads would
  want their own).
- Tie-in with the India-compliance roadmap's audit requirements.

Related review comments: code-review-findings-2026-08-25.md, audit module, P3.

## Product Module Backlog

The PRD phases still leave these major domains to add:

- Phase 2: Lab/LIS, Radiology, DICOM, Pharmacy, Inventory, Ward Supply.
- Phase 3: Insurance/Claims, Accounting, Verification, Fixed Asset.
- Phase 4: Clinical/EMR long tail, Nursing, Emergency, OT, Maternity, CSSD.
- Phase 5: Employee, Payroll, Fraction and Incentive.
- Phase 6: Helpdesk, Marketing and Referral, Social Service Unit, Notification, Document and Print, full Reporting/Dashboard.

## Documentation Cleanup

### 15. Separate current-state docs from target-state docs

Some docs describe intended architecture while the implementation is still catching up. Add clear labels:

- Current implementation state.
- Target architecture.
- Known temporary shortcuts.
- Production blockers.

### 16. [Resolved] Fix moved-path references

> **Resolved:** Already resolved in `review-comments.md` (note: some older docs still use
> `new/docs/...` historical paths).

After moving docs into `new/docs/technical-design/`, update internal references such as:

- `docs/superpowers/specs/...`
- `docs/architecture-decision-records/...`

Use either repo-root-relative paths consistently or correct relative links such as `../superpowers/specs/...`.

### 17. Update runbook and deployment guide

Keep operator docs literal and current:

- Remove claims that migrations run automatically unless implemented.
- Use the actual build output path.
- Use correct Docker Compose command format for the repo layout.
- Document audit/reporting failure behavior based on current subscriber implementation.
