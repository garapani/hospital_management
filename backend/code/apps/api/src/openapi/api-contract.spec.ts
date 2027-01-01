import {
  checkApiContract,
  normalizeFrontendApiPath,
  normalizeOpenApiPath,
  scanFrontendApiSource,
} from './api-contract.js';

describe('OpenAPI frontend contract helpers', () => {
  it('extracts typed, nested-generic, and blob API calls with their HTTP methods', () => {
    const result = scanFrontendApiSource(
      [
        "return this.apiClient.get<PaginatedResponse<Patient>>('/patients', { params });",
        "return this.apiClient.post<Patient>('/patients', data);",
        'return this.apiClient.getBlob(`/patients/${id}/id-label.pdf`);',
        'return this.apiClient.patch(`/patients/${id}`, data);',
      ].join('\n'),
      'patients-api.service.ts',
    );

    expect(result.unresolvedCount).toBe(0);
    expect(result.calls).toEqual([
      {
        sourceFile: 'patients-api.service.ts',
        method: 'GET',
        path: '/patients',
      },
      {
        sourceFile: 'patients-api.service.ts',
        method: 'POST',
        path: '/patients',
      },
      {
        sourceFile: 'patients-api.service.ts',
        method: 'GET',
        path: '/patients/{}/id-label.pdf',
      },
      {
        sourceFile: 'patients-api.service.ts',
        method: 'PATCH',
        path: '/patients/{}',
      },
    ]);
  });

  it('recognises ApiClientService injected under any property name, including line-broken calls', () => {
    const result = scanFrontendApiSource(
      [
        'export class ThingApiService {',
        '  private readonly api = inject(ApiClientService);',
        '  private client: ApiClientService = inject(ApiClientService);',
        '  list() {',
        '    return this.api',
        "      .get<Thing[]>('/things');",
        '  }',
        "  create(dto: Thing) { return this.client.post('/things', dto); }",
        '  exportCsv() { return this.api.getBlob(`/things/${id}.csv`); }',
        '}',
      ].join('\n'),
      'thing-api.service.ts',
    );

    expect(result.declaresApiClientProperty).toBe(true);
    expect(result.apiClientProperties).toEqual(['api', 'client']);
    expect(result.unresolvedCount).toBe(0);
    expect(result.unrecognisedClientCalls).toEqual([]);
    expect(result.calls.map((call) => `${call.method} ${call.path}`)).toEqual([
      'GET /things',
      'POST /things',
      'GET /things/{}.csv',
    ]);
  });

  it('counts non-literal path calls as unresolved instead of silently skipping them', () => {
    const result = scanFrontendApiSource(
      'return this.apiClient.get<Patient>(url);',
      'patients-api.service.ts',
    );

    expect(result.calls).toEqual([]);
    expect(result.unresolvedCount).toBe(1);
  });

  it('counts non-literal paths through an aliased client property as unresolved', () => {
    const result = scanFrontendApiSource(
      [
        'export class ThingApiService {',
        '  private readonly api = inject(ApiClientService);',
        '  detail(url: string) { return this.api.get<Thing>(url); }',
        '}',
      ].join('\n'),
      'thing-api.service.ts',
    );

    expect(result.calls).toEqual([]);
    expect(result.unresolvedCount).toBe(1);
  });

  it('normalizes Express and template placeholders and removes the global API prefix', () => {
    expect(normalizeFrontendApiPath('/patients/${id}/consents/')).toBe(
      '/patients/{}/consents',
    );
    expect(normalizeOpenApiPath('/api/patients/{id}/consents/')).toBe(
      '/patients/{}/consents',
    );
    expect(normalizeOpenApiPath('/health')).toBe('/health');
  });

  it('accepts matching frontend calls and flags operations missing from Swagger', () => {
    const result = checkApiContract(
      [
        {
          sourceFile: 'patients-api.service.ts',
          source: [
            "this.apiClient.get('/patients');",
            'this.apiClient.get(`/patients/${id}`);',
            'this.apiClient.put(`/patients/${id}/consents`, body);',
          ].join('\n'),
        },
      ],
      {
        paths: {
          '/api/patients': { get: {}, post: {} },
          '/api/patients/{id}': { get: {}, patch: {} },
        },
      },
    );

    expect(result.callsChecked).toBe(3);
    expect(result.violations).toEqual([
      {
        sourceFile: 'patients-api.service.ts',
        method: 'PUT',
        path: '/patients/{}/consents',
        message: 'No matching operation in the NestJS Swagger document',
      },
    ]);
  });

  it('fails the contract when a parsed frontend source has unresolved calls', () => {
    const result = checkApiContract(
      [
        {
          sourceFile: 'patients-api.service.ts',
          source: 'this.apiClient.post<Patient>(url, body);',
        },
      ],
      { paths: {} },
    );

    expect(result.violations).toEqual([
      expect.objectContaining({
        method: '*',
        path: '*',
        message: expect.stringContaining('non-literal path'),
      }),
    ]);
  });

  it('flags calls on an unrecognised property and services that never call the client', () => {
    const result = checkApiContract(
      [
        {
          sourceFile: 'thing-api.service.ts',
          source: [
            'export class ThingApiService {',
            '  private readonly api = inject(ApiClientService);',
            "  viaOtherClient() { return this.other.get('/things'); }",
            '  neverCalls() { return this.api; }',
            '}',
          ].join('\n'),
        },
      ],
      { paths: { '/api/things': { get: {} } } },
    );

    expect(result.violations).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          message: expect.stringContaining(
            'this.other.get is not made through a recognised ApiClientService property',
          ),
        }),
        expect.objectContaining({
          message: expect.stringContaining('no literal API call'),
        }),
      ]),
    );
  });

  it('flags a service that references ApiClientService without a recognisable injected property', () => {
    const result = checkApiContract(
      [
        {
          sourceFile: 'thing-api.service.ts',
          source: [
            'export class ThingApiService {',
            "  run(client: ApiClientService) { return this.http.get('/things'); }",
            '}',
          ].join('\n'),
        },
      ],
      { paths: { '/api/things': { get: {} } } },
    );

    expect(result.violations).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          message: expect.stringContaining(
            'no property holding it could be identified',
          ),
        }),
      ]),
    );
  });
});
