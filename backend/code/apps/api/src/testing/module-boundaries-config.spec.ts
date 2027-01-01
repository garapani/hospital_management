import { execFileSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as path from 'node:path';

/**
 * Regression guard for the module-boundary lint configuration (Development-Standards §7/§160).
 *
 * Lint itself can only fail on files it classifies. Two coverage holes were previously silent:
 * a tag whose element pattern pointed at a folder that does not exist (the clinical-* tags were
 * derived from their suffix as `src/clinical-encounters/**` instead of
 * `src/clinical/encounters/**`, leaving 34 TS files unclassified — Phase 7.7 re-audit B1), and
 * top-level `src/*.ts` files, which match no folder element and were therefore skipped. This
 * spec reads the real ESLint config (via the ESLint API in a child Node process — Jest's VM
 * cannot load the ESM config directly) and asserts every domain folder has a matching
 * `domain:*` element, all TS files are classified, and clinical/top-level files are actually
 * enforced by linting probe imports at representative paths.
 */
describe('eslint module-boundary config coverage', () => {
  const apiRoot = path.resolve(__dirname, '..', '..');
  const srcRoot = path.join(apiRoot, 'src');

  type ElementDescriptor = { type?: string; pattern: string | string[] };
  type FileDescriptor = { category: string; pattern: string | string[] };

  const probes = [
    {
      key: 'clinical-encounters',
      file: 'src/clinical/encounters/__boundary_probe.ts',
      code: "import { InvoicesService } from '../../billing/invoices.service.js';\nexport const probe = InvoicesService;\n",
    },
    {
      key: 'clinical-triage',
      file: 'src/clinical/triage/__boundary_probe.ts',
      code: "import { AdmissionsService } from '../../admissions/admissions.service.js';\nexport const probe = AdmissionsService;\n",
    },
    {
      key: 'clinical-vitals',
      file: 'src/clinical/vitals/__boundary_probe.ts',
      code: "import { InvoicesService } from '../../billing/invoices.service.js';\nexport const probe = InvoicesService;\n",
    },
    {
      key: 'clinical-allowed',
      file: 'src/clinical/encounters/__boundary_probe_ok.ts',
      code: "import { Patient } from '../../patients/entities/patient.entity.js';\nexport const probe = Patient;\n",
    },
    {
      key: 'root-platform-denied',
      file: 'src/main.ts',
      code: "import { InvoicesService } from './billing/invoices.service.js';\nexport const probe = InvoicesService;\n",
    },
    {
      key: 'root-cross-module-allowed',
      file: 'src/catalog-pricing.integration-spec.ts',
      code: "import { LabCatalogService } from './lab/lab-catalog.service.js';\nexport const probe = LabCatalogService;\n",
    },
    {
      key: 'root-cross-module-denied',
      file: 'src/catalog-pricing.integration-spec.ts',
      code: "import { InvoicesService } from './billing/invoices.service.js';\nexport const probe = InvoicesService;\n",
    },
  ];

  // Runs the ESLint API in a normal Node process: `boundaries/dependencies` config loading uses
  // dynamic import, which Jest's VM rejects without --experimental-vm-modules.
  const probeScript = [
    "import { ESLint } from 'eslint';",
    "import fs from 'node:fs';",
    "import path from 'node:path';",
    "const input = JSON.parse(fs.readFileSync(0, 'utf8'));",
    'const eslint = new ESLint({ cwd: input.apiRoot });',
    'const config = await eslint.calculateConfigForFile(',
    "  path.join(input.apiRoot, 'src/accounts/accounts.service.ts'),",
    ');',
    'const settings = config.settings ?? {};',
    'const probes = {};',
    'for (const probe of input.probes) {',
    '  const results = await eslint.lintText(probe.code, {',
    '    filePath: path.join(input.apiRoot, probe.file),',
    '  });',
    '  probes[probe.key] = results[0].messages',
    "    .filter((message) => message.ruleId === 'boundaries/dependencies')",
    '    .map((message) => message.message);',
    '}',
    'process.stdout.write(',
    '  JSON.stringify({',
    "    elements: settings['boundaries/elements'] ?? [],",
    "    files: settings['boundaries/files'] ?? [],",
    '    probes,',
    '  }),',
    ');',
  ].join('\n');

  let elements: ElementDescriptor[];
  let files: FileDescriptor[];
  let probeResults: Record<string, string[]>;

  beforeAll(() => {
    const stdout = execFileSync(
      process.execPath,
      ['--input-type=module', '-e', probeScript],
      {
        cwd: apiRoot,
        input: JSON.stringify({ apiRoot, probes }),
        encoding: 'utf8',
        maxBuffer: 10 * 1024 * 1024,
      },
    );
    const parsed = JSON.parse(stdout) as {
      elements: ElementDescriptor[];
      files: FileDescriptor[];
      probes: Record<string, string[]>;
    };
    elements = parsed.elements;
    files = parsed.files;
    probeResults = parsed.probes;
  }, 60000);

  const platformFolders = [
    'app',
    'database',
    'rbac',
    'audit',
    'auth',
    'testing',
    'common',
    'openapi',
    'outbox',
  ];

  function matches(pattern: string | string[], filePath: string): boolean {
    const patterns = Array.isArray(pattern) ? pattern : [pattern];
    return patterns.flatMap(expandAlternatives).some((candidate) => {
      if (candidate.endsWith('/**')) {
        const prefix = candidate.slice(0, -3);
        return filePath === prefix || filePath.startsWith(`${prefix}/`);
      }
      return filePath === candidate;
    });
  }

  // Mirrors micromatch's `(app|database|...)/**` extglob used by the scope:platform element.
  function expandAlternatives(pattern: string): string[] {
    const group = pattern.match(/\(([^()]+)\)/);
    if (!group || group.index === undefined) {
      return [pattern];
    }
    const before = pattern.slice(0, group.index);
    const after = pattern.slice(group.index + group[0].length);
    return group[1]
      .split('|')
      .flatMap((alternative) =>
        expandAlternatives(`${before}${alternative}${after}`),
      );
  }

  function tsFilesUnder(dir: string): string[] {
    const out: string[] = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name === 'node_modules' || entry.name === 'dist') continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        out.push(...tsFilesUnder(full));
      } else if (entry.isFile() && entry.name.endsWith('.ts')) {
        out.push(full);
      }
    }
    return out;
  }

  function rel(file: string): string {
    return path.relative(apiRoot, file).split(path.sep).join('/');
  }

  it('matches every top-level domain folder with a domain:<name> element pattern', () => {
    const folders = fs
      .readdirSync(srcRoot, { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && !entry.name.startsWith('.'))
      .map((entry) => entry.name);
    const missing: string[] = [];

    for (const folder of folders) {
      if (
        folder === 'assets' ||
        folder === 'reporting' ||
        platformFolders.includes(folder)
      ) {
        continue;
      }
      if (folder === 'clinical') {
        const subfolders = fs
          .readdirSync(path.join(srcRoot, 'clinical'), { withFileTypes: true })
          .filter((entry) => entry.isDirectory())
          .map((entry) => entry.name);
        for (const sub of subfolders) {
          const subFiles = tsFilesUnder(path.join(srcRoot, 'clinical', sub));
          const covered = subFiles.some((file) =>
            elements.some(
              (element) =>
                element.type === `domain:clinical-${sub}` &&
                matches(element.pattern, rel(file)),
            ),
          );
          if (!covered) {
            missing.push(`clinical/${sub}`);
          }
        }
        continue;
      }

      const folderFiles = tsFilesUnder(path.join(srcRoot, folder));
      const covered = folderFiles.some((file) =>
        elements.some(
          (element) =>
            typeof element.type === 'string' &&
            element.type.startsWith('domain:') &&
            matches(element.pattern, rel(file)),
        ),
      );
      if (!covered) {
        missing.push(folder);
      }
    }

    expect(missing).toEqual([]);
  });

  it('maps the three clinical domain tags to src/clinical/<subdomain>/** explicitly', () => {
    for (const sub of ['encounters', 'triage', 'vitals']) {
      const element = elements.find(
        (candidate) => candidate.type === `domain:clinical-${sub}`,
      );
      expect(element?.pattern).toBe(`src/clinical/${sub}/**`);
    }
  });

  it('matches platform folders with scope:platform and reporting with scope:reporting', () => {
    for (const folder of platformFolders) {
      const folderFiles = tsFilesUnder(path.join(srcRoot, folder));
      expect(folderFiles.length).toBeGreaterThan(0);
      expect(
        folderFiles.some((file) =>
          elements.some(
            (element) =>
              element.type === 'scope:platform' &&
              matches(element.pattern, rel(file)),
          ),
        ),
      ).toBe(true);
    }
    const reportingFiles = tsFilesUnder(path.join(srcRoot, 'reporting'));
    expect(
      reportingFiles.some((file) =>
        elements.some(
          (element) =>
            element.type === 'scope:reporting' &&
            matches(element.pattern, rel(file)),
        ),
      ),
    ).toBe(true);
  });

  it('classifies every TS file under src via an element or a file descriptor', () => {
    // src/assets holds only static binary files and is the documented non-code exclusion.
    expect(tsFilesUnder(path.join(srcRoot, 'assets'))).toEqual([]);

    const unclassified = tsFilesUnder(srcRoot)
      .map(rel)
      .filter((file) => {
        const byElement = elements.some((element) =>
          matches(element.pattern, file),
        );
        const byFile = files.some((descriptor) =>
          matches(descriptor.pattern, file),
        );
        return !byElement && !byFile;
      });
    expect(unclassified).toEqual([]);
  });

  it('classifies the five top-level src/*.ts files through boundaries/files', () => {
    const rootTs = fs
      .readdirSync(srcRoot)
      .filter((file) => file.endsWith('.ts'))
      .sort();
    expect(rootTs).toEqual([
      'catalog-pricing.integration-spec.ts',
      'esm-package-type.spec.ts',
      'main.ts',
      'tenant-context-interop.spec.ts',
      'verify-esm-interop.ts',
    ]);
    for (const file of rootTs) {
      expect(
        files.some((descriptor) => matches(descriptor.pattern, `src/${file}`)),
      ).toBe(true);
    }
  });

  it('enforces boundaries for all three clinical subdomains', () => {
    for (const sub of ['encounters', 'triage', 'vitals']) {
      const messages = probeResults[`clinical-${sub}`];
      expect(messages).toHaveLength(1);
      expect(messages[0]).toContain(
        `from elements of type "domain:clinical-${sub}"`,
      );
    }
    expect(probeResults['clinical-allowed']).toEqual([]);
  });

  it('enforces the boundaries/files classification for top-level src/*.ts files', () => {
    expect(probeResults['root-platform-denied']).toHaveLength(1);
    expect(probeResults['root-platform-denied'][0]).toContain(
      'from file of category "scope:platform-root"',
    );
    expect(probeResults['root-cross-module-allowed']).toEqual([]);
    expect(probeResults['root-cross-module-denied']).toHaveLength(1);
    expect(probeResults['root-cross-module-denied'][0]).toContain(
      'from file of category "scope:cross-module-spec-root"',
    );
  });
});
