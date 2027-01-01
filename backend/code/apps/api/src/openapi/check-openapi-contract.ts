import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import {
  checkApiContract,
  FrontendApiSource,
  OpenApiDocument,
} from './api-contract.js';
import { checkApiContractFields } from './api-contract-fields.js';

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
  if (!existsSync(frontendRoot)) {
    throw new Error(
      `Frontend repository not found at ${frontendRoot}. The OpenAPI operation and field contract is a combined-workspace check: check out the frontend repository next to this one (or pass --frontend-root=...).`,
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
  const fields = checkApiContractFields(frontendRoot, document, '/api');
  const violations = [...result.violations, ...fields.violations];

  if (violations.length > 0) {
    console.error('OpenAPI contract check failed:');
    for (const violation of violations) {
      console.error(
        `- ${violation.sourceFile}: ${violation.method} ${violation.path} — ${violation.message}`,
      );
    }
    console.error(
      `Checked ${result.callsChecked} frontend API calls across ${result.servicesChecked} API services against ${result.operationsChecked} Swagger operations.`,
    );
    process.exit(1);
  }

  console.log(
    `OpenAPI contract OK: ${result.callsChecked} frontend API calls across ${sources.length} API services match ${result.operationsChecked} Swagger operations; ` +
      `field-level check covered ${fields.requestFieldsChecked} request fields across ${fields.requestsChecked} requests and ` +
      `${fields.responseFieldsChecked} response fields across ${fields.responsesChecked} responses, with ${fields.schemasChecked} non-empty schemas. ` +
      `${fields.responseSchemasMissing} typed frontend responses have no Swagger response schema and ` +
      `${fields.responseSchemasEmpty} have an empty response schema (both fail the check).`,
  );
}

try {
  main();
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}
