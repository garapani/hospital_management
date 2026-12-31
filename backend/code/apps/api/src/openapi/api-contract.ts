export type FrontendHttpMethod = 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';

export interface FrontendApiCall {
  sourceFile: string;
  method: FrontendHttpMethod;
  path: string;
}

export interface FrontendApiSource {
  sourceFile: string;
  source: string;
}

export interface OpenApiDocument {
  paths?: Record<string, object>;
}

export interface ApiContractViolation {
  sourceFile: string;
  method: string;
  path: string;
  message: string;
}

export interface ApiContractResult {
  callsChecked: number;
  operationsChecked: number;
  violations: ApiContractViolation[];
}

/**
 * Extracts literal `apiClient.<method>('...')` calls from an API-service source file.
 * `getBlob` is a GET at the HTTP layer. A non-literal first argument is deliberately counted as
 * unresolved so a path can never silently leave the contract-check surface.
 */
export function scanFrontendApiSource(
  source: string,
  sourceFile: string,
): { calls: FrontendApiCall[]; unresolvedCount: number } {
  const pattern =
    /this\.apiClient\.(get|post|patch|put|delete|getBlob)\s*(?:<[^(]*>)?\s*\(\s*(['"`])([^'"`]+)\2/g;
  const calls: FrontendApiCall[] = [];
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(source)) !== null) {
    calls.push({
      sourceFile,
      method:
        match[1] === 'getBlob'
          ? 'GET'
          : (match[1].toUpperCase() as FrontendHttpMethod),
      path: normalizeFrontendApiPath(match[3]),
    });
  }

  const occurrences = (source.match(/this\.apiClient\./g) ?? []).length;
  return { calls, unresolvedCount: Math.max(0, occurrences - calls.length) };
}

export function normalizeFrontendApiPath(path: string): string {
  const normalized = path.replace(/\$\{[^}]+\}/g, '{}');
  return normalized.length > 1 ? normalized.replace(/\/+$/, '') : normalized;
}

/**
 * Converts a Swagger path (`/api/patients/{id}`) into the same placeholder shape the frontend
 * uses (`/patients/{}`). The global `/api` prefix lives in API_BASE_URL on the frontend, not in
 * each ApiClientService path.
 */
export function normalizeOpenApiPath(
  path: string,
  globalPrefix = '/api',
): string {
  const normalizedPrefix = globalPrefix.startsWith('/')
    ? globalPrefix
    : `/${globalPrefix}`;
  const withoutPrefix =
    path === normalizedPrefix
      ? '/'
      : path.startsWith(`${normalizedPrefix}/`)
        ? path.slice(normalizedPrefix.length)
        : path;
  const normalized = withoutPrefix.replace(/\{[^}]+\}/g, '{}');
  return normalized.length > 1 ? normalized.replace(/\/+$/, '') : normalized;
}

function buildSwaggerOperationSet(
  document: OpenApiDocument,
  globalPrefix: string,
): Set<string> {
  const operations = new Set<string>();
  for (const [path, pathItem] of Object.entries(document.paths ?? {})) {
    for (const method of Object.keys(pathItem)) {
      if (
        [
          'get',
          'post',
          'put',
          'patch',
          'delete',
          'options',
          'head',
          'trace',
        ].includes(method)
      ) {
        operations.add(
          `${method.toUpperCase()} ${normalizeOpenApiPath(path, globalPrefix)}`,
        );
      }
    }
  }
  return operations;
}

export function checkApiContract(
  sources: readonly FrontendApiSource[],
  document: OpenApiDocument,
  globalPrefix = '/api',
): ApiContractResult {
  const swaggerOperations = buildSwaggerOperationSet(document, globalPrefix);
  const violations: ApiContractViolation[] = [];
  let callsChecked = 0;

  for (const { sourceFile, source } of sources) {
    const scanned = scanFrontendApiSource(source, sourceFile);
    callsChecked += scanned.calls.length;

    if (scanned.unresolvedCount > 0) {
      violations.push({
        sourceFile,
        method: '*',
        path: '*',
        message: `${scanned.unresolvedCount} apiClient call(s) use a non-literal path and could not be contract-checked`,
      });
    }

    for (const call of scanned.calls) {
      if (!swaggerOperations.has(`${call.method} ${call.path}`)) {
        violations.push({
          sourceFile,
          method: call.method,
          path: call.path,
          message: 'No matching operation in the NestJS Swagger document',
        });
      }
    }
  }

  return {
    callsChecked,
    operationsChecked: swaggerOperations.size,
    violations,
  };
}
