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

  it('counts non-literal path calls as unresolved instead of silently skipping them', () => {
    const result = scanFrontendApiSource(
      'return this.apiClient.get<Patient>(url);',
      'patients-api.service.ts',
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
});
