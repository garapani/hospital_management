import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { NestFactory } from '@nestjs/core';
import { API_GLOBAL_PREFIX } from '@hospital/tenant-context';
import { AppModule } from '../app/app.module.js';
import { buildOpenApiDocument } from './openapi-document.js';

function argValue(name: string): string | undefined {
  const prefix = `--${name}=`;
  return process.argv
    .slice(2)
    .find((arg) => arg.startsWith(prefix))
    ?.slice(prefix.length);
}

async function main() {
  const app = await NestFactory.create(AppModule, { logger: false });
  app.setGlobalPrefix(API_GLOBAL_PREFIX);
  const document = buildOpenApiDocument(app as any);
  const outputPath = resolve(
    process.cwd(),
    argValue('output') ?? '../../swagger.json',
  );
  writeFileSync(outputPath, JSON.stringify(document, null, 2));
  console.log(
    `Wrote OpenAPI document to ${outputPath} (${Object.keys(document.paths).length} paths)`,
  );
  await app.close();
  process.exit(0);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
