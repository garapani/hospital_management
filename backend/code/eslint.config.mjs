import nx from '@nx/eslint-plugin';
import boundaries from 'eslint-plugin-boundaries';

// Every top-level apps/api/src domain folder is tagged into a domain:<name> element. Kept in one
// list because it is referenced by the platform allow policy, the domain -> platform policy, and
// the element definitions below; a new domain folder must be added here (or have its exclusion
// documented in Development-Standards §7) to stay under boundaries/* enforcement.
const domainTypes = [
  'domain:accounting',
  'domain:accounts',
  'domain:admissions',
  'domain:appointments',
  'domain:billing',
  'domain:clinical-encounters',
  'domain:clinical-triage',
  'domain:clinical-vitals',
  'domain:cssd',
  'domain:directory',
  'domain:employee',
  'domain:fixed-assets',
  'domain:fraction',
  'domain:helpdesk',
  'domain:insurance',
  'domain:inventory',
  'domain:lab',
  'domain:marketing',
  'domain:master-data',
  'domain:maternity',
  'domain:notifications',
  'domain:nursing',
  'domain:orders',
  'domain:ot',
  'domain:packages',
  'domain:patient-portal',
  'domain:patients',
  'domain:payroll',
  'domain:pharmacy',
  'domain:platform-billing',
  'domain:platform-branding',
  'domain:privacy',
  'domain:radiology',
  'domain:ssu',
  'domain:tenants',
  'domain:vaccination',
  'domain:ward-supply',
];

const domainElements = domainTypes.map((type) => {
  const name = type.slice('domain:'.length);
  // Clinical domains are tagged domain:clinical-<subdomain> but live under
  // src/clinical/<subdomain>/ (not src/clinical-<subdomain>/), so their element pattern must
  // be derived explicitly — deriving it from the tag suffix would point at folders that do not
  // exist and leave the clinical files unclassified (Phase 7.7 re-audit B1).
  const pattern = name.startsWith('clinical-')
    ? `src/clinical/${name.slice('clinical-'.length)}/**`
    : `src/${name}/**`;
  return { type, pattern };
});

export default [
  ...nx.configs['flat/base'],
  ...nx.configs['flat/typescript'],
  ...nx.configs['flat/javascript'],
  {
    ignores: ['**/dist', '**/out-tsc'],
  },
  {
    files: ['**/*.ts', '**/*.tsx', '**/*.js', '**/*.jsx'],
    rules: {
      '@nx/enforce-module-boundaries': [
        'error',
        {
          enforceBuildableLibDependency: true,
          allow: [
            // Every project depends on this root config file; without this the rule
            // would flag every project's own reference to it as a boundary violation.
            '^.*/eslint(\\.base)?\\.config\\.[cm]?[jt]s$',
          ],
          depConstraints: [
            {
              sourceTag: 'type:platform-lib',
              onlyDependOnLibsWithTags: ['type:platform-lib'],
            },
            {
              sourceTag: 'type:app',
              onlyDependOnLibsWithTags: ['type:platform-lib', 'type:app'],
            },
          ],
        },
      ],
    },
  },
  {
    files: [
      '**/*.ts',
      '**/*.tsx',
      '**/*.cts',
      '**/*.mts',
      '**/*.js',
      '**/*.jsx',
      '**/*.cjs',
      '**/*.mjs',
    ],
    rules: {},
  },
  {
    files: ['apps/api/src/**/*.ts'],
    plugins: { boundaries },
    settings: {
      // Nx invokes eslint for the `api` project with cwd set to apps/api itself, so element
      // patterns below (unlike the `files` glob above, which resolves relative to this config
      // file's own location) must be written relative to apps/api, not the workspace root.
      'import/resolver': {
        typescript: true,
      },
      'boundaries/include': ['src/**/*.ts'],
      // Element patterns match folders only, so top-level src/*.ts files cannot belong to a
      // folder element. They are classified through file descriptors instead and get file-level
      // policies below, which keeps their imports enforced instead of silently ignored —
      // unknown files on both axes are skipped by the boundaries rule (Dev Standards §7).
      'boundaries/files': [
        {
          category: 'scope:platform-root',
          pattern: [
            'src/main.ts',
            'src/verify-esm-interop.ts',
            'src/esm-package-type.spec.ts',
            'src/tenant-context-interop.spec.ts',
          ],
        },
        {
          // Top-level cross-module catalog-pricing integration spec: drives the lab, radiology
          // and inventory catalog services (plus platform test helpers) directly.
          category: 'scope:cross-module-spec-root',
          pattern: 'src/catalog-pricing.integration-spec.ts',
        },
      ],
      'boundaries/elements': [
        // app.module.ts (wires every domain module together), database/* (DB connection +
        // DataSource configs that register every domain's entities, tenant provisioning, seeds
        // and the shared platform-tenant id helper), rbac/audit/auth/testing (shared infra and
        // test scaffolding), common/* (global exception filter + security-header middleware),
        // openapi/* (OpenAPI export/contract tooling) and outbox/* (the shared event-outbox
        // entity every domain writes through) are all composition-adjacent in this codebase —
        // restricting what THEY may read isn't this guardrail's goal. Only domain-to-domain
        // leakage is restricted (see the policies below). `src/assets/` holds only static binary
        // images (no TS sources), so it has no element and is intentionally outside
        // boundaries/* coverage (Dev Standards §7). Top-level src/*.ts files are file descriptors
        // (above), not elements.
        {
          type: 'scope:platform',
          pattern:
            'src/(app|database|rbac|audit|auth|testing|common|openapi|outbox)/**',
        },
        ...domainElements,
        { type: 'scope:reporting', pattern: 'src/reporting/**' },
      ],
    },
    rules: {
      'boundaries/dependencies': [
        'error',
        {
          default: 'disallow',
          policies: [
            {
              // Top-level platform/root files (bootstrap main.ts, ESM interop tooling/specs),
              // classified via boundaries/files: same platform read surface, but main.ts still
              // cannot reach into a domain directly.
              from: { file: { categories: 'scope:platform-root' } },
              allow: { to: { element: { type: 'scope:platform' } } },
            },
            {
              // The top-level catalog-pricing integration spec additionally drives the lab,
              // radiology and inventory catalogs directly.
              from: { file: { categories: 'scope:cross-module-spec-root' } },
              allow: {
                to: {
                  element: {
                    types: {
                      anyOf: [
                        'scope:platform',
                        'domain:inventory',
                        'domain:lab',
                        'domain:radiology',
                      ],
                    },
                  },
                },
              },
            },
            {
              // Platform/composition code may read every layer.
              from: { element: { type: 'scope:platform' } },
              allow: {
                to: {
                  element: {
                    types: {
                      anyOf: [
                        'scope:platform',
                        ...domainTypes,
                        'scope:reporting',
                      ],
                    },
                  },
                },
              },
            },
            {
              // Every domain may depend on platform scope (DB, audit, outbox entity, testing
              // fixtures, etc.) — and on nothing else unless a policy below sanctions it.
              from: { element: { types: { anyOf: domainTypes } } },
              allow: { to: { element: { type: 'scope:platform' } } },
            },
            {
              from: { element: { type: 'domain:admissions' } },
              allow: {
                to: {
                  element: {
                    types: {
                      anyOf: [
                        'domain:appointments',
                        'domain:clinical-triage',
                        'domain:master-data',
                        'domain:patients',
                      ],
                    },
                  },
                },
              },
            },
            {
              // Appointments validates the patient it is booked for and the department's
              // existence / daily capacity before writing.
              from: { element: { type: 'domain:appointments' } },
              allow: {
                to: {
                  element: {
                    types: { anyOf: ['domain:master-data', 'domain:patients'] },
                  },
                },
              },
            },
            {
              // Billing reads patients for invoice/deposit/export lookups and posts automatic
              // journal entries (invoices/deposits/returns) through AccountingService (§63).
              from: { element: { type: 'domain:billing' } },
              allow: {
                to: {
                  element: {
                    types: { anyOf: ['domain:accounting', 'domain:patients'] },
                  },
                },
              },
            },
            {
              // Clinical encounters validates that the patient a note/diagnosis/prescription
              // attaches to exists, matching admissions/triage's patient-existence guard.
              from: { element: { type: 'domain:clinical-encounters' } },
              allow: { to: { element: { type: 'domain:patients' } } },
            },
            {
              from: { element: { type: 'domain:clinical-triage' } },
              allow: { to: { element: { type: 'domain:patients' } } },
            },
            {
              // Test-fixture seeding only — no production patient dependency: the vitals
              // integration spec imports PatientsService/PatientNumberGeneratorService directly
              // for its patient fixtures (matching §7's existing table entry).
              from: { element: { type: 'domain:clinical-vitals' } },
              allow: { to: { element: { type: 'domain:patients' } } },
            },
            {
              // Fixed-asset depreciation accrual posts journal entries through AccountingService
              // (§65/§91).
              from: { element: { type: 'domain:fixed-assets' } },
              allow: { to: { element: { type: 'domain:accounting' } } },
            },
            {
              // Insurance settlement creates/updates the patient invoice/payment and writes off
              // the covered balance through InvoicesService (§88).
              from: { element: { type: 'domain:insurance' } },
              allow: { to: { element: { type: 'domain:billing' } } },
            },
            {
              // Lab requisitions/order cancellations work through OrdersService (complete the
              // order item in the same transaction; react to order cancellation) — sanctioned
              // since §23.
              from: { element: { type: 'domain:lab' } },
              allow: { to: { element: { type: 'domain:orders' } } },
            },
            {
              // Notifications subscribe to admissions/appointments entity changes and resolve
              // recipient accounts through the accounts table/Account entity.
              from: { element: { type: 'domain:notifications' } },
              allow: {
                to: {
                  element: {
                    types: {
                      anyOf: [
                        'domain:accounts',
                        'domain:admissions',
                        'domain:appointments',
                      ],
                    },
                  },
                },
              },
            },
            {
              // Orders validate the patient an order is placed for.
              from: { element: { type: 'domain:orders' } },
              allow: { to: { element: { type: 'domain:patients' } } },
            },
            {
              // PackagesService reads the tenant registry to resolve a hospital's package code
              // (and the platform tenant's reserved package behaviour).
              from: { element: { type: 'domain:packages' } },
              allow: { to: { element: { type: 'domain:tenants' } } },
            },
            {
              // Patient portal is the read-side aggregator for a portal user's own appointments,
              // bills/invoices, encounters, lab/radiology reports, orders and patient record.
              from: { element: { type: 'domain:patient-portal' } },
              allow: {
                to: {
                  element: {
                    types: {
                      anyOf: [
                        'domain:appointments',
                        'domain:billing',
                        'domain:clinical-encounters',
                        'domain:lab',
                        'domain:orders',
                        'domain:patients',
                        'domain:radiology',
                      ],
                    },
                  },
                },
              },
            },
            {
              // Patients owns the patient-portal account lifecycle, delegating account creation
              // and deactivation to AccountsService (no reverse edge: accounts never imports
              // patients).
              from: { element: { type: 'domain:patients' } },
              allow: { to: { element: { type: 'domain:accounts' } } },
            },
            {
              // Payroll runs post the salary journal through AccountingService (§90).
              from: { element: { type: 'domain:payroll' } },
              allow: { to: { element: { type: 'domain:accounting' } } },
            },
            {
              // Pharmacy consumes Inventory's stock batches/balances and FEFO decrement service
              // (§18), and completes/cascades order items through OrdersService (§23). Billing
              // reacts to walk-in pharmacy dispensing rows via its own subscriber instead
              // (§160), so there is no pharmacy -> billing edge.
              from: { element: { type: 'domain:pharmacy' } },
              allow: {
                to: {
                  element: {
                    types: { anyOf: ['domain:inventory', 'domain:orders'] },
                  },
                },
              },
            },
            {
              // Vendor subscription billing reads the package catalog and tenant registry.
              from: { element: { type: 'domain:platform-billing' } },
              allow: {
                to: {
                  element: {
                    types: { anyOf: ['domain:packages', 'domain:tenants'] },
                  },
                },
              },
            },
            {
              // Tenant branding validates the hospital tenant through TenantsService.
              from: { element: { type: 'domain:platform-branding' } },
              allow: { to: { element: { type: 'domain:tenants' } } },
            },
            {
              // Radiology requisitions/order cancellations work through OrdersService —
              // sanctioned since §23.
              from: { element: { type: 'domain:radiology' } },
              allow: { to: { element: { type: 'domain:orders' } } },
            },
            {
              // Tenant provisioning creates the bootstrap admin through AccountsService, seeds
              // departments from master-data's catalog, resolves the tenant's package through
              // PackagesService and creates the initial branding row (Platform-branding entity).
              from: { element: { type: 'domain:tenants' } },
              allow: {
                to: {
                  element: {
                    types: {
                      anyOf: [
                        'domain:accounts',
                        'domain:master-data',
                        'domain:packages',
                        'domain:platform-branding',
                      ],
                    },
                  },
                },
              },
            },
            // -----------------------------------------------------------------------------
            // Path-scoped test-only edges (Dev Standards §7): each allowance is restricted to one
            // exact integration-spec file whose job is to drive or seed another domain's flow.
            // Production code in the same domain still fails boundaries/dependencies.
            // -----------------------------------------------------------------------------
            {
              // Test-fixture-only: the accounts audit-wiring spec inserts a tenants registry row
              // to verify audit recordId resolution from Tenant.hospitalId. Production accounts
              // code must not import the tenants domain (it relies on scope:platform instead).
              from: {
                element: { type: 'domain:accounts' },
                file: { path: '**/accounts/audit-wiring.integration-spec.ts' },
              },
              allow: { to: { element: { type: 'domain:tenants' } } },
            },
            {
              // Cross-module charge-capture flow: drives OrdersService/Lab/Radiology/Pharmacy/
              // Inventory through AppModule to create completed order items, then asserts
              // billing's invoice/ledger state for each item type. Production billing never
              // imports these domains.
              from: {
                element: { type: 'domain:billing' },
                file: { path: '**/billing/charge-capture.integration-spec.ts' },
              },
              allow: {
                to: {
                  element: {
                    types: {
                      anyOf: [
                        'domain:inventory',
                        'domain:lab',
                        'domain:orders',
                        'domain:pharmacy',
                        'domain:radiology',
                      ],
                    },
                  },
                },
              },
            },
            {
              // Directory resolver integration spec seeds one row per resolved domain (orders,
              // billing, employee, lab, radiology, inventory, master-data) to verify the
              // bulk id -> display-name endpoint across all of them.
              from: {
                element: { type: 'domain:directory' },
                file: {
                  path: '**/directory/directory.service.integration-spec.ts',
                },
              },
              allow: {
                to: {
                  element: {
                    types: {
                      anyOf: [
                        'domain:billing',
                        'domain:employee',
                        'domain:inventory',
                        'domain:lab',
                        'domain:master-data',
                        'domain:orders',
                        'domain:radiology',
                      ],
                    },
                  },
                },
              },
            },
            {
              // Fraction-reversal subscriber integration spec drives an invoice through
              // InvoicesService to prove the subscriber reverses fraction entries on cancel/return.
              from: {
                element: { type: 'domain:fraction' },
                file: {
                  path: '**/fraction/fraction-reversal.subscriber.integration-spec.ts',
                },
              },
              allow: { to: { element: { type: 'domain:billing' } } },
            },
            {
              // Fraction service integration spec creates invoices/billing settings and asserts
              // the journal postings produced through AccountingService.
              from: {
                element: { type: 'domain:fraction' },
                file: {
                  path: '**/fraction/fraction.service.integration-spec.ts',
                },
              },
              allow: {
                to: {
                  element: {
                    types: { anyOf: ['domain:accounting', 'domain:billing'] },
                  },
                },
              },
            },
            {
              // Insurance-claims integration spec asserts the settlement journal postings made
              // through AccountingService (the billing invoice/payment edge is production).
              from: {
                element: { type: 'domain:insurance' },
                file: {
                  path: '**/insurance/insurance-claims.service.integration-spec.ts',
                },
              },
              allow: { to: { element: { type: 'domain:accounting' } } },
            },
            {
              // Inventory catalog integration spec drives PharmacyDispensingService through an
              // order item to verify stock consumption/guards across inventory -> orders ->
              // pharmacy. Production inventory imports neither orders nor pharmacy.
              from: {
                element: { type: 'domain:inventory' },
                file: {
                  path: '**/inventory/inventory-catalog.service.integration-spec.ts',
                },
              },
              allow: {
                to: {
                  element: {
                    types: { anyOf: ['domain:orders', 'domain:pharmacy'] },
                  },
                },
              },
            },
            {
              // Order-cancellation cascade spec drives cancellation of orders routed to lab,
              // radiology, pharmacy and inventory to assert each workflow's cascade response.
              from: {
                element: { type: 'domain:orders' },
                file: {
                  path: '**/orders/order-cancellation-cascade.integration-spec.ts',
                },
              },
              allow: {
                to: {
                  element: {
                    types: {
                      anyOf: [
                        'domain:inventory',
                        'domain:lab',
                        'domain:pharmacy',
                        'domain:radiology',
                      ],
                    },
                  },
                },
              },
            },
            {
              // Patient-portal integration spec asserts the ledger postings behind a portal
              // bill through AccountingService.
              from: {
                element: { type: 'domain:patient-portal' },
                file: {
                  path: '**/patient-portal/patient-portal.service.integration-spec.ts',
                },
              },
              allow: { to: { element: { type: 'domain:accounting' } } },
            },
            {
              // Pharmacy dispensing integration spec is the end-to-end walk-in sale billing
              // test: it configures billing settings/GST and asserts invoice/invoice-item/ledger
              // state created by billing's WalkInPharmacyChargeSubscriber. Production pharmacy
              // has no billing or accounting import (Dev Standards §160).
              from: {
                element: { type: 'domain:pharmacy' },
                file: {
                  path: '**/pharmacy/pharmacy-dispensing.service.integration-spec.ts',
                },
              },
              allow: {
                to: {
                  element: {
                    types: { anyOf: ['domain:accounting', 'domain:billing'] },
                  },
                },
              },
            },
            {
              from: { element: { type: 'scope:reporting' } },
              allow: {
                to: {
                  element: {
                    types: {
                      anyOf: ['scope:platform', ...domainTypes],
                    },
                  },
                },
              },
            },
          ],
        },
      ],
    },
  },
];
