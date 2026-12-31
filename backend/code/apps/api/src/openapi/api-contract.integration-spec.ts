import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { API_GLOBAL_PREFIX } from '@hospital/tenant-context';
import { AppModule } from '../app/app.module.js';
import { buildOpenApiDocument } from './openapi-document.js';
import { checkApiContract, FrontendApiSource } from './api-contract.js';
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
    const sources: FrontendApiSource[] = findApiServiceFiles(FRONTEND_ROOT).map(
      (file) => ({
        sourceFile: relative(FRONTEND_ROOT, file).split(sep).join('/'),
        source: readFileSync(file, 'utf8'),
      }),
    );

    const result = checkApiContract(sources, document, `/${API_GLOBAL_PREFIX}`);
    expect(result.violations).toEqual([]);
    expect(result.callsChecked).toBeGreaterThan(0);
    expect(result.callsChecked).toBeGreaterThanOrEqual(179);
  });

  it('checks request/response field names against the live Swagger schemas and rejects empty schemas', () => {
    const document = buildOpenApiDocument(app as any);
    const result = checkApiContractFields(
      FRONTEND_ROOT,
      document,
      `/${API_GLOBAL_PREFIX}`,
    );

    expect(result.violations).toEqual([]);
    expect(result.schemasChecked).toBeGreaterThan(0);
    expect(result.requestsChecked).toBeGreaterThan(0);
    expect(result.requestsChecked).toBeGreaterThanOrEqual(72);
    expect(result.responsesChecked).toBeGreaterThanOrEqual(8);
    expect(result.schemasChecked).toBeGreaterThanOrEqual(160);
    expect(result.skippedCalls).toBe(0);
  });
});
