# New Nx Repository

<a alt="Nx logo" href="https://nx.dev" target="_blank" rel="noreferrer"><img src="https://raw.githubusercontent.com/nrwl/nx/master/images/nx-logo.png" width="45"></a>

✨ Your new, shiny [Nx workspace](https://nx.dev) is ready ✨.

[Learn more about this workspace setup and its capabilities](https://nx.dev/docs/technologies/typescript/introduction?utm_source=nx_project&utm_medium=readme&utm_campaign=nx_projects) or run `npx nx graph` to visually explore what was created. Now, let's get you up to speed!
🚀 If you haven't connected to Nx Cloud yet, [complete your setup here](https://cloud.nx.app/get-started). Get faster builds with remote caching, distributed task execution, and self-healing CI. [See how your workspace can benefit](#nx-cloud).

## Generate a library

```sh
npx nx g @nx/js:lib packages/pkg1 --publishable --importPath=@my-org/pkg1
```

## Run tasks

To build the library use:

```sh
npx nx run pkg1:build
```

To run any task with Nx use:

```sh
npx nx run <project-name>:<target>
```

These targets are either [inferred automatically](https://nx.dev/docs/concepts/inferred-tasks?utm_source=nx_project&utm_medium=readme&utm_campaign=nx_projects) or defined in the `project.json` or `package.json` files.

[More about running tasks in the docs &raquo;](https://nx.dev/docs/features/run-tasks?utm_source=nx_project&utm_medium=readme&utm_campaign=nx_projects)

## Versioning and releasing

To version and release the library use

```
npx nx release
```

Pass `--dry-run` to see what would happen without actually releasing the library.

[Learn more about Nx release &raquo;](https://nx.dev/docs/features/manage-releases?utm_source=nx_project&utm_medium=readme&utm_campaign=nx_projects)

## Keep TypeScript project references up to date

Nx automatically updates TypeScript [project references](https://www.typescriptlang.org/docs/handbook/project-references.html) in `tsconfig.json` files to ensure they remain accurate based on your project dependencies (`import` or `require` statements). This sync is automatically done when running tasks such as `build` or `typecheck`, which require updated references to function correctly.

To manually trigger the process to sync the project graph dependencies information to the TypeScript project references, run the following command:

```sh
npx nx sync
```

You can enforce that the TypeScript project references are always in the correct state when running in CI by adding a step to your CI job configuration that runs the following command:

```sh
npx nx sync:check
```

[Learn more about nx sync](https://nx.dev/reference/nx-commands#sync)

## Nx Cloud

Nx Cloud ensures a [fast and scalable CI](https://nx.dev/nx-cloud?utm_source=nx_project&utm_medium=readme&utm_campaign=nx_projects) pipeline. It includes features such as:

- [Remote caching](https://nx.dev/docs/features/ci-features/remote-cache?utm_source=nx_project&utm_medium=readme&utm_campaign=nx_projects)
- [Task distribution across multiple machines](https://nx.dev/docs/features/ci-features/distribute-task-execution?utm_source=nx_project&utm_medium=readme&utm_campaign=nx_projects)
- [Automated e2e test splitting](https://nx.dev/docs/features/ci-features/split-e2e-tasks?utm_source=nx_project&utm_medium=readme&utm_campaign=nx_projects)
- [Task flakiness detection and rerunning](https://nx.dev/docs/features/ci-features/flaky-tasks?utm_source=nx_project&utm_medium=readme&utm_campaign=nx_projects)

### Set up CI (non-Github Actions CI)

**Note:** This is only required if your CI provider is not GitHub Actions.

Use the following command to configure a CI workflow for your workspace:

```sh
npx nx g ci-workflow
```

[Learn more about Nx on CI](https://nx.dev/docs/features/ci-features?utm_source=nx_project&utm_medium=readme&utm_campaign=nx_projects)

## Install Nx Console

Nx Console is an editor extension that enriches your developer experience. It lets you run tasks, generate code, and improves code autocompletion in your IDE. It is available for VSCode and IntelliJ.

[Install Nx Console &raquo;](https://nx.dev/docs/getting-started/editor-setup?utm_source=nx_project&utm_medium=readme&utm_campaign=nx_projects)

## 🔗 Learn More

- [Nx Documentation](https://nx.dev/docs)
- [Crafting Your Workspace Tutorial](https://nx.dev/docs/getting-started/tutorials/crafting-your-workspace)
- [Module Boundaries](https://nx.dev/docs/features/enforce-module-boundaries)
- [Releasing Packages](https://nx.dev/docs/features/manage-releases)
- [Nx Plugins](https://nx.dev/docs/concepts/nx-plugins)
- [Nx Cloud](https://nx.dev/nx-cloud)

## 💬 Community

Join the Nx community:

- [Discord](https://go.nx.dev/community)
- [X (Twitter)](https://twitter.com/nxdevtools)
- [LinkedIn](https://www.linkedin.com/company/nrwl)
- [YouTube](https://www.youtube.com/@nxdevtools)
- [Blog](https://nx.dev/blog)

---

## 🏥 Vaidya — Hospital Management Solution: Initial Setup

### Quick Start

After setting up your database and running migrations, seed the initial data:

```bash
# Run migrations
npx nx migrate-tenants api

# Seed RBAC catalog and create master admin account
npx nx seed-all api

# Populate the demo hospital with staff accounts and realistic sample data
npx nx seed-demo-data api
```

### OpenAPI contract check

`api:openapi` generates `swagger.json` from the live NestJS Swagger document, and
`api:openapi-contract` also checks every literal `apiClient` call in the sibling `frontend/`
`*-api.service.ts` files against that document (run with the same DB environment as the API):

```bash
npx nx run api:openapi-contract
```

The check compares operations and, for typed calls, frontend request/response fields against the
live Swagger schemas; see `backend/docs/technical-design/Development-Standards.md` §145. Response
field coverage is still partial — the command reports how many typed frontend responses have no
Swagger response schema yet. The scanner currently recognizes `this.apiClient.*`; services using
`this.api` are a tracked coverage gap (pending-tasks 7.10).

### Core workflow smoke gate (`api:smoke`)

`api:smoke` boots the real `AppModule` (no mocks, no `overrideProvider`) and walks the core
hospital workflow end to end over HTTP — registration → appointment → admission → order →
inventory/stock → lab/radiology/pharmacy → invoice & payment → ledger → HR/payroll →
notifications → reporting — asserting the persisted state at each stage (appointment status
transitions, bed occupied, stock decremented by the dispensed quantity, invoice lines/totals,
payment and auto-posted ledger rows, and exact reporting-event counts after a deterministic
outbox flush). The suite is `apps/api/src/app/mvp-workflow.integration-spec.ts`; the Nx target is
non-cached so every run actually executes the walk:

```bash
DB_HOST=localhost DB_PORT=5435 DB_USERNAME=hospital_db_user DB_PASSWORD=hospital_db_password \
DB_DATABASE=hospital_db REDIS_HOST=localhost REDIS_PORT=6380 \
OBJECT_STORAGE_ENDPOINT=localhost OBJECT_STORAGE_PORT=9002 \
OBJECT_STORAGE_ACCESS_KEY=hospital_dev OBJECT_STORAGE_SECRET_KEY=hospital_dev_password \
pnpm exec nx run api:smoke
```

(The MinIO/object-storage variables are not used by this walk; keep them for consistency with the
other API targets. Against another environment use that environment's `DB_*`/`REDIS_*` values.)

**When it runs:** on every CI run via `api:test` — the spec is part of the normal Jest suite, so
the root `.github/workflows/backend-ci.yml` (`pnpm exec nx run-many -t test typecheck lint`) already
executes it with the CI DB/Redis/MinIO env. Run the targeted `api:smoke` command as the named
pre-release smoke gate before a release cut or deploy, and after any restore/migration-recovery
drill. See `backend/docs/technical-design/Runbook.md` §9 for the smoke-gate procedure and
`Development-Standards.md` §147 for the assertion pattern.

### Default Credentials

The seed script creates **two** accounts:

**Platform administrator** — reserved `__platform` tenant, role `Super Admin`, can reach the
platform console:

- **Username:** `superadmin`
- **Password:** `SuperAdmin@123!`
- **Email:** `superadmin@hospital.local`
- **Display Name:** `System Administrator`

**Demo hospital administrator** — `demo` tenant, role `Hospital Admin`, scoped to that tenant's
data only:

- **Username:** `demoadmin`
- **Password:** `DemoAdmin@123!`
- **Email:** `demoadmin@hospital.local`
- **Display Name:** `Demo Hospital Administrator`

⚠️ **IMPORTANT:** Change both default passwords immediately after first login!

The demo-data seed also creates these tenant-scoped staff accounts:

| Role                      | Username       |
| ------------------------- | -------------- |
| Nurse                     | `nurseuser`    |
| Doctor                    | `doctoruser`   |
| Receptionist / Front Desk | `receptionist` |
| Billing/Accounts Staff    | `accountuser`  |

In local dev, the tenant is taken from the subdomain:

| URL                                  | Tenant        | Log in as                 |
| ------------------------------------ | ------------- | ------------------------- |
| `http://admin.localhost:4200`        | `__platform`  | `superadmin`              |
| `http://demo.localhost:4200`         | `demo`        | `demoadmin`               |
| `http://<hospitalId>.localhost:4200` | that hospital | one of its staff accounts |

All major browsers resolve `*.localhost` to `127.0.0.1` with no hosts-file entry required.

Bare `http://localhost:4200` still works and falls back to `environment.tenantId` (currently
`demo`), but prefer the subdomain form: it is the mechanism production actually uses, and the bare
host silently keeps meaning `demo` however many hospitals you provision.

⚠️ **Upgrading an existing database:** the seed skips accounts that already exist, so re-running it
against a database seeded before this two-account split will **not** relocate an existing
`superadmin` out of the `demo` tenant — that stale account keeps full access to `demo`'s data and
still cannot reach the platform console. Wipe and reseed the database instead of running the seed
in place.

### Customizing Admin Credentials

You can override the default credentials using environment variables.

Platform administrator:

```bash
PLATFORM_ADMIN_USERNAME=admin \
PLATFORM_ADMIN_EMAIL=admin@hospital.local \
PLATFORM_ADMIN_PASSWORD=YourSecurePassword123! \
PLATFORM_ADMIN_DISPLAY_NAME="Platform Administrator" \
PLATFORM_ADMIN_TENANT_ID=__platform \
npx nx seed-initial-setup api
```

Demo hospital administrator:

```bash
MASTER_ADMIN_USERNAME=admin \
MASTER_ADMIN_EMAIL=admin@hospital.local \
MASTER_ADMIN_PASSWORD=YourSecurePassword123! \
MASTER_ADMIN_DISPLAY_NAME="Hospital Administrator" \
npx nx seed-initial-setup api
```

### Available Roles

The system comes pre-configured with 14 roles:

- Super Admin
- Hospital Admin
- Receptionist
- Doctor
- Nurse
- Pharmacist
- Lab Technician
- Radiology Technician
- Billing Specialist
- Inventory Manager
- Ward Manager
- Accountant
- HR Manager
- IT Support

For more details, see [SETUP.md](/workspace/new/code/apps/api/SETUP.md)
