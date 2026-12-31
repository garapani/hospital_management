import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import {
  checkApiContract,
  FrontendApiSource,
  OpenApiDocument,
} from './api-contract.js';

const IGNORED_DIRECTORIES = new Set([
  'node_modules',
  'dist',
  '.git',
  'out-tsc',
  '.angular',
  '.nx',
  'coverage',
]);

function argValue(name: string): string | undefined {
  const prefix = `--${name}=`;
  return process.argv
    .slice(2)
    .find((arg) => arg.startsWith(prefix))
    ?.slice(prefix.length);
}

function findApiServiceFiles(root: string): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(root, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (IGNORED_DIRECTORIES.has(entry.name)) continue;
      files.push(...findApiServiceFiles(join(root, entry.name)));
    } else if (entry.isFile() && entry.name.endsWith('-api.service.ts')) {
      files.push(join(root, entry.name));
    }
  }
  return files;
}

function main() {
  const specPath = resolve(
    process.cwd(),
    argValue('spec') ?? '../../swagger.json',
  );
  const frontendRoot = resolve(
    process.cwd(),
    argValue('frontend-root') ?? '../../../../frontend',
  );

  if (!statSync(specPath).isFile()) {
    throw new Error(
      `OpenAPI document not found at ${specPath}. Run the api:openapi target first.`,
    );
  }

  const document = JSON.parse(
    readFileSync(specPath, 'utf8'),
  ) as OpenApiDocument;
  const serviceFiles = findApiServiceFiles(frontendRoot);
  if (serviceFiles.length === 0) {
    throw new Error(`No *-api.service.ts files found under ${frontendRoot}`);
  }

  const sources: FrontendApiSource[] = serviceFiles.map((file) => ({
    sourceFile: relative(frontendRoot, file).split(sep).join('/'),
    source: readFileSync(file, 'utf8'),
  }));
  const result = checkApiContract(sources, document, '/api');

  if (result.violations.length > 0) {
    console.error('OpenAPI contract check failed:');
    for (const violation of result.violations) {
      console.error(
        `- ${violation.sourceFile}: ${violation.method} ${violation.path} — ${violation.message}`,
      );
    }
    console.error(
      `Checked ${result.callsChecked} frontend API calls against ${result.operationsChecked} Swagger operations.`,
    );
    process.exit(1);
  }

  console.log(
    `OpenAPI contract OK: ${result.callsChecked} frontend API calls across ${sources.length} API services match ${result.operationsChecked} Swagger operations.`,
  );
}

try {
  main();
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}
