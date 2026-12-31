import nx from '@nx/eslint-plugin';
import boundaries from 'eslint-plugin-boundaries';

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
      'boundaries/elements': [
        // app.module.ts (wires every domain module together), database/* (DB connection +
        // DataSource configs that register every domain's entities, tenant provisioning, seeds
        // and the shared platform-tenant id helper), rbac/audit/auth/testing (shared infra and
        // test scaffolding) are all composition-adjacent in this codebase — restricting what
        // THEY may read isn't this guardrail's goal. Only domain-to-domain leakage is restricted
        // (see the policies below).
        {
          type: 'scope:platform',
          pattern: 'src/(app|database|rbac|audit|auth|testing)/**',
        },
        { type: 'domain:accounts', pattern: 'src/accounts/**' },
        { type: 'domain:admissions', pattern: 'src/admissions/**' },
        { type: 'domain:appointments', pattern: 'src/appointments/**' },
        { type: 'domain:billing', pattern: 'src/billing/**' },
        { type: 'domain:clinical-vitals', pattern: 'src/clinical/vitals/**' },
        {
          type: 'domain:clinical-encounters',
          pattern: 'src/clinical/encounters/**',
        },
        { type: 'domain:clinical-triage', pattern: 'src/clinical/triage/**' },
        { type: 'domain:master-data', pattern: 'src/master-data/**' },
        { type: 'domain:orders', pattern: 'src/orders/**' },
        { type: 'domain:patients', pattern: 'src/patients/**' },
        { type: 'domain:tenants', pattern: 'src/tenants/**' },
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
              from: { element: { type: 'scope:platform' } },
              allow: {
                to: {
                  element: {
                    types: {
                      anyOf: [
                        'scope:platform',
                        'domain:accounts',
                        'domain:admissions',
                        'domain:appointments',
                        'domain:billing',
                        'domain:clinical-vitals',
                        'domain:clinical-encounters',
                        'domain:clinical-triage',
                        'domain:master-data',
                        'domain:orders',
                        'domain:patients',
                        'domain:tenants',
                        'scope:reporting',
                      ],
                    },
                  },
                },
              },
            },
            {
              from: {
                element: {
                  types: {
                    anyOf: [
                      'domain:accounts',
                      'domain:admissions',
                      'domain:appointments',
                      'domain:billing',
                      'domain:clinical-vitals',
                      'domain:clinical-encounters',
                      'domain:clinical-triage',
                      'domain:master-data',
                      'domain:orders',
                      'domain:patients',
                      'domain:tenants',
                    ],
                  },
                },
              },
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
              from: { element: { type: 'domain:billing' } },
              allow: { to: { element: { type: 'domain:patients' } } },
            },
            {
              // Clinical encounters validates that the patient a note/diagnosis/prescription
              // attaches to exists, matching admissions/triage's patient-existence guard.
              from: { element: { type: 'domain:clinical-encounters' } },
              allow: { to: { element: { type: 'domain:patients' } } },
            },
            {
              // Orders validate the patient an order is placed for.
              from: { element: { type: 'domain:orders' } },
              allow: { to: { element: { type: 'domain:patients' } } },
            },
            {
              // Patients owns the patient-portal account lifecycle, delegating account creation
              // and deactivation to AccountsService (no reverse edge: accounts never imports
              // patients).
              from: { element: { type: 'domain:patients' } },
              allow: { to: { element: { type: 'domain:accounts' } } },
            },
            {
              // Tenant provisioning creates the new tenant's bootstrap admin account through
              // AccountsService. This is the only edge between the two domains: the shared
              // platform-tenant id helper lives in scope:platform (database/platform-tenant.ts),
              // so accounts does not depend back on tenants.
              from: { element: { type: 'domain:tenants' } },
              allow: { to: { element: { type: 'domain:accounts' } } },
            },
            {
              // Tenant provisioning seeds a new tenant's initial departments from the global
              // department catalog (master-data's DepartmentCatalog/Department entities).
              from: { element: { type: 'domain:tenants' } },
              allow: { to: { element: { type: 'domain:master-data' } } },
            },
            {
              // Triage's linkPatient validates the patient exists; triage and vitals integration
              // specs also seed patient fixtures. Vitals has no production patient dependency.
              from: { element: { type: 'domain:clinical-triage' } },
              allow: { to: { element: { type: 'domain:patients' } } },
            },
            {
              from: { element: { type: 'domain:clinical-vitals' } },
              allow: { to: { element: { type: 'domain:patients' } } },
            },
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
              // Test-fixture-only: billing's charge-capture integration spec drives OrdersService
              // through AppModule to create the orders it then bills and asserts the resulting
              // invoice / ledger state. Production billing never imports the orders domain.
              from: {
                element: { type: 'domain:billing' },
                file: { path: '**/billing/charge-capture.integration-spec.ts' },
              },
              allow: { to: { element: { type: 'domain:orders' } } },
            },
            {
              from: { element: { type: 'scope:reporting' } },
              allow: {
                to: {
                  element: {
                    types: {
                      anyOf: [
                        'scope:platform',
                        'domain:accounts',
                        'domain:admissions',
                        'domain:appointments',
                        'domain:billing',
                        'domain:clinical-vitals',
                        'domain:clinical-encounters',
                        'domain:clinical-triage',
                        'domain:master-data',
                        'domain:orders',
                        'domain:patients',
                        'domain:tenants',
                      ],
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
