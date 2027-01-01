import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { API_GLOBAL_PREFIX } from '@hospital/tenant-context';
import { AppModule } from '../app/app.module.js';
import { buildOpenApiDocument } from './openapi-document.js';
import {
  checkApiContract,
  FrontendApiSource,
  scanFrontendApiSource,
} from './api-contract.js';
import { checkApiContractFields } from './api-contract-fields.js';

const FRONTEND_ROOT = resolve(process.cwd(), '../../../../frontend');
const HAS_FRONTEND = existsSync(FRONTEND_ROOT);
if (!HAS_FRONTEND) {
  throw new Error(
    `Frontend repository not found at ${FRONTEND_ROOT}. The OpenAPI operation and field contract is a combined-workspace check: check out the frontend repository next to this one (or set the working directory so ../../../../frontend resolves).`,
  );
}
const SKIPPED_DIRECTORIES = new Set([
  'node_modules',
  'dist',
  '.git',
  'out-tsc',
  '.angular',
  '.nx',
  'coverage',
]);

function findApiServiceFiles(root: string): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(root, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (SKIPPED_DIRECTORIES.has(entry.name)) continue;
      files.push(...findApiServiceFiles(join(root, entry.name)));
    } else if (entry.isFile() && entry.name.endsWith('-api.service.ts')) {
      files.push(join(root, entry.name));
    }
  }
  return files;
}

describe('OpenAPI contract (NestJS Swagger → frontend API services and TS models)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await NestFactory.create(AppModule, { logger: false });
    app.setGlobalPrefix(API_GLOBAL_PREFIX);
  });

  afterAll(async () => {
    await app.close();
  });

  it('every frontend API call matches a live Swagger operation', () => {
    const document = buildOpenApiDocument(app as any);
    const serviceFiles = findApiServiceFiles(FRONTEND_ROOT);
    const sources: FrontendApiSource[] = serviceFiles.map((file) => ({
      sourceFile: relative(FRONTEND_ROOT, file).split(sep).join('/'),
      source: readFileSync(file, 'utf8'),
    }));

    const result = checkApiContract(sources, document, `/${API_GLOBAL_PREFIX}`);
    expect(result.violations).toEqual([]);
    // Phase 7.10 coverage pin: every *-api.service.ts file is scanned through whatever
    // property holds ApiClientService (api, apiClient, ...), every service contributes at least
    // one literal call, and the expanded call count cannot silently regress.
    expect(result.servicesChecked).toBe(serviceFiles.length);
    expect(serviceFiles.length).toBeGreaterThanOrEqual(41);
    expect(result.callsChecked).toBeGreaterThanOrEqual(362);
    for (const { sourceFile, source } of sources) {
      const scanned = scanFrontendApiSource(source, sourceFile);
      expect(scanned.declaresApiClientProperty).toBe(true);
      expect(scanned.apiClientProperties.length).toBeGreaterThan(0);
      expect(scanned.calls.length).toBeGreaterThan(0);
    }
  });

  it('checks request/response field names against the live Swagger schemas and rejects empty schemas', () => {
    const document = buildOpenApiDocument(app as any);
    const result = checkApiContractFields(
      FRONTEND_ROOT,
      document,
      `/${API_GLOBAL_PREFIX}`,
    );

    expect(result.violations).toEqual([]);
    expect(result.servicesChecked).toBeGreaterThanOrEqual(41);
    expect(result.callsChecked).toBeGreaterThanOrEqual(362);
    expect(result.schemasChecked).toBeGreaterThan(0);
    expect(result.schemasChecked).toBeGreaterThanOrEqual(481);
    expect(result.requestsChecked).toBeGreaterThan(0);
    expect(result.requestsChecked).toBeGreaterThanOrEqual(137);
    expect(result.requestFieldsChecked).toBeGreaterThanOrEqual(634);
    // Phase 7.8 coverage pin: every typed frontend response carries an explicit response DTO
    // and non-empty Swagger schema, so the field-level check covers them all.
    expect(result.responsesChecked).toBeGreaterThanOrEqual(336);
    expect(result.responseFieldsChecked).toBeGreaterThanOrEqual(4194);
    expect(result.responseSchemasMissing).toBe(0);
    expect(result.responseSchemasEmpty).toBe(0);
    expect(result.skippedCalls).toBe(0);
  });
});
