# India Compliance Roadmap

**Status:** product-scoping document, not an engineering commitment. Written 2026-08-22 per
`pending-tasks.md` Phase 5 item 13 (`new-features.md` #14) — "product-scoping work, not blocking
engineering." Nothing here is a build order; it exists so a real requirement (a tenant's
accreditation audit, a regulator notice, a specific hospital's compliance officer asking "do you
support X") can be triaged against a pre-thought-through list instead of from scratch.

**How to use this doc:** when a compliance requirement becomes real (a tenant asks, a deal
requires it, a regulator changes something), pull the relevant row below into
`pending-tasks.md` as a normal engineering item with its own spec/plan. This doc stays the
one-time landscape survey; it isn't re-litigated per tenant.

## Scope

Covers regulatory/compliance surface area for operating a hospital EMR SaaS in India, scoped to
what `PRD.md` §1/§9.4/§10 already commits to (India-only market, self-owned India-hosted
infrastructure, 10-20 hospital tenants). Excludes Nepal/Bangladesh-specific compliance (the old
system's `DanpheEMR.Sync` IRD/SSF logic) — out of scope per `PRD.md` §1/§10, not carried forward.

## What's already in place (don't re-derive these)

| Requirement area | Current state | Where |
|---|---|---|
| Data residency | All tenant data on self-owned, India-hosted infrastructure; no cross-border transfer | `PRD.md` §9.1, §10 — architectural commitment, not a toggle |
| Audit trail | Every domain's create/update/delete is captured as an audit event, written to the tenant's own schema, survives even a tenant purge (recorded on the platform trail) | `@hospital/audit-emitter`, `audit_records` per tenant schema |
| PII-aware log redaction | Structured (pino) logs redact `password`, `token`, `refreshToken`, `authorization`, `ssn`, `dob`, `diagnosis` (and nested variants) before they hit disk | `libs/observability/src/lib/observability-logger.module.ts` `REDACT_PATHS` |
| Tenant data lifecycle / right-to-erasure primitive | archive (soft, reversible, login blocked) → purge (hard, irreversible, typed confirmation, drops schema+role+registry row, purge event itself survives in the platform audit trail) | `TenantsService.archiveTenant/restoreTenant/purgeTenant`, `Development-Standards.md` §47 |
| Tenant isolation at the DB layer | Per-tenant Postgres schema + `NOLOGIN` role, `SET LOCAL ROLE` inside every tenant query — proven by an integration test asserting cross-schema access fails at the Postgres permission layer, not just app logic | `TenantConnectionService`, `Development-Standards.md` §8 |
| GST-compliant invoicing (India tax) | `billing_settings` (GSTIN, state code, hospital legal name) + per-invoice `taxableAmount`/`taxAmount`/`hsnSacCode` | `apps/api/src/billing/` — see the architecture note below |

## Architecture note: GST landed inside Billing, not as a separate adapter module

`PRD.md` G5 and §5.7 called for a pluggable **India Compliance Adapter** module, isolated from
core clinical/billing modules so it "stays replaceable if [the India-only assumption] ever
changes." What actually shipped: `gstin`/`stateCode`/`hospitalLegalName` live on
`BillingSettings`, and `taxableAmount`/`taxAmount`/`hsnSacCode` live directly on `Invoice`/
`InvoiceItem` inside the `billing` module — no separate `india-compliance` module exists.

This is a real, if minor, divergence from the PRD's stated architecture goal, not a bug — GST math
is intrinsically an invoice-line concern, and Billing has no non-Indian tenant today to keep it
isolated from. Documented here rather than silently left implicit: if a future feature needs the
adapter boundary literally (e.g. a second country, or ABHA/PM-JAY logic that genuinely shouldn't
touch Billing's tables), that's the trigger to actually extract one — not before. No action needed
today.

## Gap checklist

Each row: what the regulation/requirement actually asks for, current state, which existing
modules it would touch if built, and a rough priority signal (not a schedule).

| # | Requirement | Regulatory basis | Current state | Modules touched | Priority signal |
|---|---|---|---|---|---|
| 1 | Consent capture & tracking (treatment consent, data-sharing consent, marketing consent) | DPDP Act 2023 (consent as the primary lawful basis for processing personal data); Clinical Establishments Act (treatment consent, separately from data-protection consent) | **Implemented for staff-mediated consent (2027-01-01); portal self-service deferred.** Tenant-scoped `patient_consents` (migration `0107`; `DataSharing` purpose + notice capture `0110`) with one never-deleted current-state row per patient+purpose, `granted`/`grantedAt`/`withdrawnAt`, audit columns, and DB constraints. `Registration`, `Treatment`, `Marketing`, and `DataSharing` are explicit opt-in (nothing pre-granted) and editable through `GET`/`PUT /patients/:id/consents`. Platform `consent_notice_versions` (migration `0111`, seeded v1, read-only to tenants) supplies the current notice; each consent decision records `noticeVersion` + `noticeContentHash` (legacy rows stay NULL, never backfilled). `MarketingConsentGuardService` fails closed unless a current granted `Marketing` consent exists (no outbound sender exists yet; proven by tests). A granted Marketing consent remains valid across notice versions (Tech Lead decision). **Deferred:** patient-portal self-service and withdrawal. | Patients (registration), Marketing & Referral, Privacy | **High** — staff-mediated DPDP consent capture is shipped; portal self-service/withdrawal remains a scoped follow-up |
| 2 | Data principal rights: access, correction, erasure, grievance redressal | DPDP Act 2023 §§11-13 (right to access/correction/erasure), §13 (grievance redressal) | **Partially implemented (2027-01-01), staff-mediated.** New `privacy` module (migration `0113`) with never-deleted, patient-linked `data_subject_requests` (Access/Correction; Open → InProgress → Completed/Rejected) and `grievances` (Open → InProgress → Resolved/Rejected): lifecycle validation, terminal-state lock, requester/actor/timestamps, tenant isolation, `privacy.read`/`privacy.manage` permissions (Hospital Admin + Super Admin manage; Auditor/Compliance read; `privacy` always-on in packages), and audit trail. Completing a Correction request writes an audit-visible `dpdpRequestId`/`dpdpRequestType` marker on the patient without changing ordinary patient CRUD. **Not done:** per-patient erasure/anonymisation (deferred; the shape must respect medical-records retention and needs product scoping) and patient-portal self-service. UI is 8.8. | Patients, Audit, Privacy | **Medium** — access/correction and grievance intake are shipped staff-mediated; EMR-appropriate erasure/anonymisation ("anonymize PII, keep clinical/billing records for statutory retention") still needs product scoping |
| 3 | Data retention & medical records retention period | Clinical Establishments (Registration & Regulation) Act 2010 + state rules (retention periods for medical records vary by state/record type, commonly 3-10 years); DPDP Act's storage-limitation principle | **Configuration + dry-run flagging implemented (2027-01-01); no automatic deletion or statutory durations.** Tenant-scoped `retention_policies` (migration `0114`) per technical data category (Patients, Clinical, Billing, Lab, Radiology) — disabled by default, no seeded rows, no hard-coded durations; an admin sets `enabled`/`retentionDays` (1–36500 sanity bound)/`notes` via `PUT /privacy/retention-policies/:category` (requires `retentionDays` to enable). `POST /privacy/retention-policies/evaluate` is a dry-run: per enabled category it reports the exact candidate count older than `evaluatedAt - retentionDays`, bounded flagged candidate `{ table, id }` samples (up to 50), and writes an audit flag (`audit_records`, `action = 'read'`, `retentionEvaluation`) — it never modifies or deletes records. No execution/enforcement job, automatic deletion, or per-patient erasure exists; the category→table mapping and API are in Development-Standards §156. **Not done:** actual retention enforcement/deletion workflow and per-record erasure. | Privacy, Patients, Clinical (notes/diagnoses/prescriptions/vitals/triage), Billing (invoices), Lab, Radiology, Audit | **Low-Medium** — safe admin configuration and dry-run visibility are shipped; any real retention action/deletion policy still needs tenant/legal scoping and product approval |
| 4 | Government disease-reporting mapping (notifiable diseases, IDSP, TB via Nikshay) | Epidemic Diseases Act 1897 + Integrated Disease Surveillance Programme (IDSP) notifiable-disease reporting; National TB Elimination Programme mandatory Nikshay reporting | **Not implemented.** Already named as a distinct future item in `pending-tasks.md` Phase 6's Lab entry — no notifiable-disease flagging or external reporting integration exists. | Lab/LIS, Clinical (diagnoses) | **Low** — no confirmed tenant is a TB-reporting or IDSP-mandated facility type; revisit only when one is |
| 5 | PM-JAY (Ayushman Bharat) claim formats | National Health Authority PM-JAY claim/transaction specification | **Not implemented.** `insurance` module's claims lifecycle (Draft→Submitted→Approved→Paid/Rejected) is a generic reimbursement model, not PM-JAY's specific transaction/claim schema. Already named as deferred in the Insurance & Claims module notes (`pending-tasks.md` Phase 3). | Insurance & Claims | **Low** — deferred by product decision until a PM-JAY-empanelled tenant is confirmed; per `PRD.md` §3/§5.7, explicitly out of scope until then |
| 6 | ABHA/ABDM (national health ID linkage) | Ayushman Bharat Digital Mission — ABHA-based patient identification, interoperable health records | **Not implemented.** No ABHA ID field on `Patient`, no ABDM integration. Explicitly deferred per `PRD.md` §3/§5.7/§12 open question #2 — "not yet scheduled against any specific tenant's needs." | Patients | **Low** — same status as #5; PRD already treats this as speculative until a tenant needs it |
| 7 | ESI/PF (employee statutory payroll deductions) | Employees' State Insurance Act 1948, Employees' Provident Fund Act 1952 | **Not implemented.** `payroll` module computes gross/net from `monthlyBasicSalary` with allowance/deduction percentages — no ESI/PF-specific statutory calculation or filing format. Explicitly deferred per `PRD.md` §3/§5.7. | Payroll | **Low** — same as #5/#6; every current tenant's payroll need is met by the generic percentage-based model |
| 8 | Breach notification | DPDP Act 2023 §8(6) (notify the Data Protection Board and affected data principals on a personal-data breach) | **Partially implemented (2027-01-01): runbook + named tenant contacts.** `Runbook.md` §8 documents detection/triage, evidence preservation, DPBI/data-principal notification, containment, and post-mortem steps. Tenant-scoped `breach_contacts` (migration `0114`) store one validated named contact per role — Incident Commander, DPO, Legal — with name plus email and/or phone, set via `PUT /privacy/breach-contacts/:role` and read via `GET /privacy/breach-contacts` (`privacy.manage`/`privacy.read`); updates are audit-visible and rows are never deleted. The audit trail supplies forensic evidence. **Not done:** breach-detection/alerting tooling, an automated notification workflow to the DPBI/affected data principals, and platform-level fallback contacts. | Privacy, Audit, Runbook §8, Observability (alerting) | **Medium** — runbook and named owners are now in place; detection/notification automation remains an operational/tooling gap |
| 9 | Significant Data Fiduciary obligations (DPIA, data protection officer, periodic audits) | DPDP Act 2023 §10 — applies above a data-volume/sensitivity threshold the Act leaves to government notification | **Not applicable yet** at 10-20 tenant scale, but the threshold is set by rules, not by this product — worth a periodic re-check, not a build item. | — | **Watch only** |

## Recommended sequencing (not a schedule)

> Status note (2027-01-01): items #1, #2 (staff-mediated access/correction/grievance), #3
> (configuration + dry-run flagging only), and #8 (runbook + named tenant contacts) were delivered
> in Phase 8. The sequencing below is retained as the original scoping rationale; per-patient
> erasure, retention enforcement/deletion, portal self-service/withdrawal, and breach
> detection/notification automation remain open.

Ordered by "cheapest to do independent of any specific tenant asking" first:

1. **#8 (breach notification runbook)** — a `Runbook.md` addition, no code. Cheapest, and the kind
   of gap that's embarrassing to discover reactively during an actual incident.
2. **#1 (consent capture)** — the most likely to become a real blocker unprompted (a hospital's
   own DPDP review), and the smallest actual build (a consent table + a registration-flow field),
   but needs a short product-scoping pass first (what consent types, opt-in vs. opt-out defaults,
   whether consent withdrawal needs its own audit trail).
3. **#2 and #3 (data-subject rights / retention)** — needs real design work (per-patient
   anonymization that respects medical-records retention law is genuinely non-trivial, not a
   CRUD feature) before it's an engineering item. Worth a scoping conversation once #1 lands, not
   before.
4. **#4, #5, #6, #7** — stay exactly where `PRD.md` already puts them: deferred until a specific
   tenant's need makes them real. Building any of these speculatively risks the same mistake
   `PRD.md` §11 already flags for the India Compliance Adapter generally — real regulatory
   research is expensive, and building against a guessed spec is worse than not building at all.

## Non-goals (explicitly, so this doesn't get re-asked)

- Nepal/Bangladesh compliance (old system's `DanpheEMR.Sync`) — this product is India-only
  (`PRD.md` §1, §10).
- Multi-region data residency / cross-border transfer support — `PRD.md` §3 rules out
  multi-region entirely.
- Building #4-#7 speculatively ahead of a confirmed tenant need — matches `PRD.md`'s own
  deferral decision for ABHA/PM-JAY/ESI-PF (§3), extended here to disease-reporting/PM-JAY claim
  formats for the same reason.
