import { INestApplication } from '@nestjs/common';
import { DocumentBuilder, OpenAPIObject, SwaggerModule } from '@nestjs/swagger';

/**
 * One source of truth for the OpenAPI document: main.ts serves this exact document, while
 * `api:openapi` and `api:openapi-contract` consume it from a headless Nest application.
 */
export function createOpenApiConfig() {
  return new DocumentBuilder()
    .setTitle('Vaidya')
    .setDescription('Vaidya Hospital Management Solution — API reference')
    .setVersion('1.0')
    .addBearerAuth()
    .build();
}

export function buildOpenApiDocument(app: INestApplication): OpenAPIObject {
  return SwaggerModule.createDocument(app, createOpenApiConfig());
}
