import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { checkApiContractFields } from './api-contract-fields.js';

const MODEL_SOURCE = [
  'export interface Nested {',
  '  label: string;',
  '}',
  'export interface Thing {',
  '  id: string;',
  '  name?: string;',
  '  nested?: Nested;',
  '  items?: Nested[];',
  '}',
].join('\n');

const SERVICE_SOURCE = [
  "import { Thing } from './model.js';",
  'export class ThingApiService {',
  '  constructor(private readonly apiClient: any) {}',
  '  get(id: string) {',
  '    return this.apiClient.get<Thing>(`/things/${id}`);',
  '  }',
  '  update(id: string, data: { name?: string }) {',
  '    return this.apiClient.patch<Thing>(`/things/${id}`, data);',
  '  }',
  '}',
].join('\n');

const ALIASED_SERVICE_SOURCE = [
  "import { Thing } from './model.js';",
  'export class ThingApiService {',
  '  private readonly api = inject(ApiClientService);',
  '  get(id: string) {',
  '    return this.api.get<Thing>(`/things/${id}`);',
  '  }',
  '  update(id: string, data: { name?: string }) {',
  '    return this.api.patch<Thing>(`/things/${id}`, data);',
  '  }',
  '}',
].join('\n');

const CONSTRUCTOR_INJECTED_SERVICE_SOURCE = [
  "import { Thing } from './model.js';",
  'export class ThingApiService {',
  '  constructor(private readonly client: ApiClientService) {}',
  '  get(id: string) {',
  '    return this.client.get<Thing>(`/things/${id}`);',
  '  }',
  '  update(id: string, data: { name?: string }) {',
  '    return this.client.patch<Thing>(`/things/${id}`, data);',
  '  }',
  '}',
].join('\n');

type TestSchema = {
  type?: string;
  properties?: Record<string, TestSchema>;
  required?: string[];
  items?: TestSchema;
  $ref?: string;
  [key: string]: unknown;
};

const THING_SCHEMA: TestSchema = {
  type: 'object',
  properties: {
    id: { type: 'string' },
    name: { type: 'string' },
    nested: { $ref: '#/components/schemas/Nested' },
    items: { type: 'array', items: { $ref: '#/components/schemas/Nested' } },
  },
  required: ['id'],
};

const NESTED_SCHEMA: TestSchema = {
  type: 'object',
  properties: { label: { type: 'string' } },
  required: ['label'],
};

function buildDocument(
  overrides: {
    thing?: TestSchema;
    nested?: TestSchema;
    extraSchemas?: Record<string, TestSchema>;
  } = {},
) {
  const schemas: Record<string, TestSchema> = {
    Thing: overrides.thing ?? THING_SCHEMA,
    Nested: overrides.nested ?? NESTED_SCHEMA,
    UpdateThingDto: {
      type: 'object',
      properties: { name: { type: 'string' } },
    },
    ...(overrides.extraSchemas ?? {}),
  };
  return {
    paths: {
      '/api/things/{id}': {
        get: {
          responses: {
            '200': {
              content: {
                'application/json': {
                  schema: { $ref: '#/components/schemas/Thing' },
                },
              },
            },
          },
        },
        patch: {
          requestBody: {
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/UpdateThingDto' },
              },
            },
          },
          responses: {
            '200': {
              content: {
                'application/json': {
                  schema: { $ref: '#/components/schemas/Thing' },
                },
              },
            },
          },
        },
      },
    },
    components: {
      schemas,
    },
  };
}

describe('OpenAPI field-level frontend contract', () => {
  let root: string;

  const writeFixture = (
    serviceSource = SERVICE_SOURCE,
    modelSource = MODEL_SOURCE,
  ) => {
    root = mkdtempSync(join(tmpdir(), 'contract-fields-'));
    writeFileSync(join(root, 'model.ts'), modelSource);
    writeFileSync(join(root, 'thing-api.service.ts'), serviceSource);
  };

  afterEach(() => {
    if (root) rmSync(root, { recursive: true, force: true });
  });

  it('accepts matching request, response, nested, array, and optional fields', () => {
    writeFixture();

    const result = checkApiContractFields(root, buildDocument());

    expect(result.violations).toEqual([]);
    expect(result.requestsChecked).toBe(1);
    expect(result.responsesChecked).toBe(2);
    expect(result.requestFieldsChecked).toBeGreaterThan(0);
    expect(result.responseFieldsChecked).toBeGreaterThan(0);
    expect(result.schemasChecked).toBe(3);
  });

  it('checks calls on ApiClientService injected as `api`', () => {
    writeFixture(ALIASED_SERVICE_SOURCE);

    const result = checkApiContractFields(root, buildDocument());

    expect(result.violations).toEqual([]);
    expect(result.servicesChecked).toBe(1);
    expect(result.callsChecked).toBe(2);
    expect(result.requestsChecked).toBe(1);
    expect(result.responsesChecked).toBe(2);
  });

  it('checks calls on a constructor-injected ApiClientService under any property name', () => {
    writeFixture(CONSTRUCTOR_INJECTED_SERVICE_SOURCE);

    const result = checkApiContractFields(root, buildDocument());

    expect(result.violations).toEqual([]);
    expect(result.servicesChecked).toBe(1);
    expect(result.callsChecked).toBe(2);
    expect(result.requestsChecked).toBe(1);
    expect(result.responsesChecked).toBe(2);
  });

  it('reports field mismatches through an aliased client property', () => {
    writeFixture(
      ALIASED_SERVICE_SOURCE.replace(
        'data: { name?: string }',
        'data: { title?: string }',
      ),
    );

    const result = checkApiContractFields(root, buildDocument());

    expect(result.violations).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          method: 'PATCH',
          path: '/things/{}',
          message: expect.stringContaining(
            "frontend field 'title' is not present",
          ),
        }),
      ]),
    );
  });

  it('flags a service that references ApiClientService without a recognisable property or literal call', () => {
    writeFixture(
      [
        "import { Thing } from './model.js';",
        'export class ThingApiService {',
        "  run(client: ApiClientService) { return this.http.get('/things'); }",
        '}',
      ].join('\n'),
    );

    const result = checkApiContractFields(root, buildDocument());

    expect(result.violations).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          message: expect.stringContaining(
            'no property holding it could be identified',
          ),
        }),
        expect.objectContaining({
          message: expect.stringContaining('no literal API call'),
        }),
      ]),
    );
  });

  it('fails when a frontend request field is missing or renamed in the backend schema', () => {
    writeFixture(
      SERVICE_SOURCE.replace(
        'data: { name?: string }',
        'data: { title?: string }',
      ),
    );

    const result = checkApiContractFields(root, buildDocument());

    expect(result.violations).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          method: 'PATCH',
          path: '/things/{}',
          message: expect.stringContaining(
            "frontend field 'title' is not present",
          ),
        }),
      ]),
    );
  });

  it('fails when a required backend request field is missing from the frontend type', () => {
    writeFixture(SERVICE_SOURCE.replace('data: { name?: string }', 'data: {}'));

    const document = buildDocument();
    document.components.schemas.UpdateThingDto = {
      type: 'object',
      properties: { name: { type: 'string' } },
      required: ['name'],
    };

    const result = checkApiContractFields(root, document);

    expect(result.violations).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          method: 'PATCH',
          message: expect.stringContaining(
            "required OpenAPI field 'name' is missing",
          ),
        }),
      ]),
    );
  });

  it('fails when a frontend response field is missing or renamed in the backend schema', () => {
    writeFixture();

    const document = buildDocument({
      thing: {
        ...THING_SCHEMA,
        properties: {
          id: { type: 'string' },
          title: { type: 'string' },
          nested: { $ref: '#/components/schemas/Nested' },
          items: {
            type: 'array',
            items: { $ref: '#/components/schemas/Nested' },
          },
        },
      },
    });

    const result = checkApiContractFields(root, document);

    expect(result.violations).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          method: 'GET',
          message: expect.stringContaining(
            "frontend field 'name' is not present",
          ),
        }),
      ]),
    );
  });

  it('checks nested objects and array item fields recursively', () => {
    writeFixture(
      SERVICE_SOURCE,
      MODEL_SOURCE.replace(
        'label: string;',
        'label: string;\n  subtitle?: string;',
      ),
    );

    const result = checkApiContractFields(root, buildDocument());

    expect(result.violations).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          message: expect.stringContaining(
            "frontend field 'subtitle' is not present",
          ),
        }),
      ]),
    );
    expect(result.violations.length).toBeGreaterThanOrEqual(2);
  });

  it('rejects any OpenAPI component schema with empty properties', () => {
    writeFixture();

    const result = checkApiContractFields(
      root,
      buildDocument({ extraSchemas: { EmptyDto: { type: 'object' } } }),
    );

    expect(result.violations).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          path: '#/components/schemas/EmptyDto',
          message: expect.stringContaining('no fields'),
        }),
      ]),
    );
  });

  it('fails when a typed frontend response has no Swagger response schema', () => {
    writeFixture();
    const document = buildDocument() as any;
    delete document.paths['/api/things/{id}'].get.responses['200'].content;

    const result = checkApiContractFields(root, document);

    expect(result.responseSchemasMissing).toBeGreaterThan(0);
    expect(result.violations).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          method: 'GET',
          message: expect.stringContaining('no Swagger response schema'),
        }),
      ]),
    );
  });

  it('fails when a typed frontend response schema is empty', () => {
    writeFixture();
    const document = buildDocument() as any;
    document.paths['/api/things/{id}'].patch.responses['200'].content[
      'application/json'
    ].schema = { type: 'object' };

    const result = checkApiContractFields(root, document);

    expect(result.responseSchemasEmpty).toBeGreaterThan(0);
    expect(result.violations).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          method: 'PATCH',
          message: expect.stringContaining('empty Swagger response schema'),
        }),
      ]),
    );
  });
});
