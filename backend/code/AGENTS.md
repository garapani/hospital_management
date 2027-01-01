<!-- nx configuration start-->
<!-- Leave the start & end comments to automatically receive updates. -->

# General Guidelines for working with Nx

- For navigating/exploring the workspace, invoke the `nx-workspace` skill first - it has patterns for querying projects, targets, and dependencies
- When running tasks (for example build, lint, test, e2e, etc.), always prefer running the task through `nx` (i.e. `nx run`, `nx run-many`, `nx affected`) instead of using the underlying tooling directly
- Prefix nx commands with the workspace's package manager (e.g., `pnpm nx build`, `npm exec nx test`) - avoids using globally installed CLI
- You have access to the Nx MCP server and its tools, use them to help the user
- For Nx plugin best practices, check `node_modules/@nx/<plugin>/PLUGIN.md`. Not all plugins have this file - proceed without it if unavailable.
- NEVER guess CLI flags - always check nx_docs or `--help` first when unsure

## Scaffolding & Generators

- For scaffolding tasks (creating apps, libs, project structure, setup), ALWAYS invoke the `nx-generate` skill FIRST before exploring or calling MCP tools

## When to use nx_docs

- USE for: advanced config options, unfamiliar flags, migration guides, plugin configuration, edge cases
- DON'T USE for: basic generator syntax (`nx g @nx/react:app`), standard commands, things you already know
- The `nx-generate` skill handles generator discovery internally - don't call nx_docs just to look up generator syntax

<!-- nx configuration end-->

## Scope and read order

This workspace is the NestJS/TypeORM API inside the root repository. The root repo also holds
`backend/docs`; `frontend/` is a separate repository. Read `../../AGENTS.md` for roles, decision
rights, and shared agent rules, and `CLAUDE.md` for backend code and workspace conventions. Before
changing a module, read `../docs/technical-design/Technical-Design.md` and `Module-Reference.md`.
Architecture, rollout, and module docs live in `../docs/`; keep them in sync.

The Nx block above is generated guidance. If your harness does not expose the named Nx skills or the
Nx MCP server, use the CLI instead: `pnpm exec nx ...` and `pnpm exec nx --help` from this directory.

## Agent rules

- High-risk surfaces — auth, RBAC, tenant isolation, PHI, money — belong to the Principal Engineer;
  Senior Developers escalate before coding. Never weaken permission checks, tenant filters, audit,
  or validation to make a test pass.
- Use `TenantTestContext` for integration tests touching tenancy, money, or clinical sign-off, and
  assert cross-tenant denial. Tenant connections and migrations use a schema-only `search_path`;
  never add a `public` fallback or `uuid_generate_v4()`.
- Migrations: use the next free tenant/platform number and sort key, register the migration and
  entities, and include `down()`/rollback plus backfill, provisioning, and public-schema purity where
  relevant. State rollout commands (`api:migrate-tenants`; `api:seed-rbac` for RBAC changes).
- API changes need explicit DTOs/validation, `PermissionGuard`, OpenAPI request/response metadata,
  and service + controller tests. New permissions also need RBAC seed and package-catalog/always-on
  checks. `api:openapi-contract` is not proof of full coverage while `this.api` services or missing
  response schemas remain; confirm new frontend calls use `this.apiClient`.
- Test DB hygiene: use unique scratch DB/schema names; clean up only what you created. Never drop or
  reset shared databases, schemas, roles, or another agent's fixtures. Report shared-DB contention
  flakes honestly, rerun focused, and treat CI as the final gate.
- Run `pnpm exec nx ...` from `backend/code/`. For code or config changes, run affected tests plus
  typecheck/lint (for broad changes: `nx run-many -t test typecheck lint`); typecheck is mandatory
  because Jest does not enforce the ESM `.js` import rule. Run `api:openapi-contract` when API/DTOs
  change. Docs-only edits need no CI run or wait. Report exact commands and results.
- Protected config files and destructive commands need Tech Lead sign-off; never route around a
  guard. Do not stage or commit another agent's files; use explicit pathspecs, conventional messages,
  no AI attribution, no amend, on `main`.
- Docs: the Architect owns `Development-Standards.md`, the Orchestrator owns `pending-tasks.md`;
  update Runbook/Deployment-Guide and module references with behavior/rollout changes. Do not edit
  root-owned docs unless your assignment says so.
