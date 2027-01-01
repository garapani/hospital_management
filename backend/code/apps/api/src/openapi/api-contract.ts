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
  servicesChecked: number;
  violations: ApiContractViolation[];
}

export interface ApiClientPropertyUsage {
  propertyNames: string[];
  injectionCount: number;
}

/** Legacy/default property name assumed only when no ApiClientService declaration is found. */
export const DEFAULT_API_CLIENT_PROPERTY = 'apiClient';

/**
 * Finds the property names through which a frontend API service holds the shared
 * `ApiClientService`. Names are dynamic on purpose (`apiClient`, `api`, `client`, ...): pinning
 * the list to `apiClient`/`api` is what let 16 services drop out of the contract check. Covers
 * `field = inject(ApiClientService)`, typed field/constructor-parameter declarations, and
 * constructor parameter properties.
 */
export function findApiClientPropertyNames(
  source: string,
): ApiClientPropertyUsage {
  const names = new Set<string>();
  let injectionCount = 0;

  // `private readonly api = inject(ApiClientService)` (also optional type annotation / no modifier)
  const injectProperty =
    /(?:^|[^\w$.])([A-Za-z_$][\w$]*)\s*(?::\s*[^=;\n]+?)?\s*=\s*inject\(\s*ApiClientService\s*\)/gm;
  for (const match of source.matchAll(injectProperty)) {
    injectionCount += 1;
    names.add(match[1]);
  }

  // `constructor(private readonly api: ApiClientService)` or `private api: ApiClientService`
  const typedDeclaration =
    /(?:private|public|protected|readonly)\s+(?:readonly\s+)?([A-Za-z_$][\w$]*)\s*\??\s*:\s*ApiClientService\b/g;
  for (const match of source.matchAll(typedDeclaration)) {
    injectionCount += 1;
    names.add(match[1]);
  }

  return { propertyNames: [...names], injectionCount };
}

/**
 * Property names the scanners should match. When a source has no recognisable
 * `ApiClientService` declaration (for example a minimal test fixture using an untyped
 * `apiClient`), keep matching the historical `this.apiClient.*` shape so existing coverage is
 * not silently dropped. Real services declare their property and are matched dynamically.
 */
export function resolveApiClientPropertyNames(
  usage: ApiClientPropertyUsage,
): string[] {
  return usage.propertyNames.length > 0
    ? usage.propertyNames
    : [DEFAULT_API_CLIENT_PROPERTY];
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export interface FrontendApiSourceScan {
  calls: FrontendApiCall[];
  unresolvedCount: number;
  apiClientProperties: string[];
  declaresApiClientProperty: boolean;
  mentionsApiClientService: boolean;
  /** `this.<other>.<httpMethod>(...)` calls not made through a recognised ApiClientService property. */
  unrecognisedClientCalls: string[];
}

/**
 * Extracts literal HTTP calls made through any property holding `ApiClientService`
 * (`this.api.get(...)`, `this.apiClient.post(...)`, ...). `getBlob` is a GET at the HTTP layer.
 * A non-literal first argument is deliberately counted as unresolved so a path can never
 * silently leave the contract-check surface. HTTP-method calls on `this.<other>` are reported
 * separately so a renamed/aliased client cannot be skipped silently.
 */
export function scanFrontendApiSource(
  source: string,
  sourceFile: string,
): FrontendApiSourceScan {
  const usage = findApiClientPropertyNames(source);
  const propertyNames = resolveApiClientPropertyNames(usage);
  const calls: FrontendApiCall[] = [];
  const httpMethodPattern = 'get|post|patch|put|delete|getBlob';

  if (propertyNames.length > 0) {
    const propertyPattern = propertyNames.map(escapeRegExp).join('|');
    const pattern = new RegExp(
      `this\\.(?:${propertyPattern})\\s*\\.\\s*(${httpMethodPattern})\\s*(?:<[^(]*>)?\\s*\\(\\s*(['"\`])([^'"\`]+)\\2`,
      'g',
    );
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
  }

  let occurrences = 0;
  for (const name of propertyNames) {
    const escaped = escapeRegExp(name);
    occurrences += (
      source.match(new RegExp(`this\\.${escaped}\\s*\\.`, 'g')) ?? []
    ).length;
  }

  const unrecognisedClientCalls: string[] = [];
  const anyPropertyCall = new RegExp(
    `this\\.([A-Za-z_$][\\w$]*)\\s*\\.\\s*(${httpMethodPattern})\\s*(?:<[^(]*>)?\\s*\\(`,
    'g',
  );
  for (const match of source.matchAll(anyPropertyCall)) {
    if (!propertyNames.includes(match[1])) {
      unrecognisedClientCalls.push(`this.${match[1]}.${match[2]}`);
    }
  }

  return {
    calls,
    unresolvedCount: Math.max(0, occurrences - calls.length),
    apiClientProperties: propertyNames,
    declaresApiClientProperty: usage.propertyNames.length > 0,
    mentionsApiClientService:
      usage.injectionCount > 0 || /\bApiClientService\b/.test(source),
    unrecognisedClientCalls,
  };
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
  let servicesChecked = 0;

  for (const { sourceFile, source } of sources) {
    servicesChecked += 1;
    const scanned = scanFrontendApiSource(source, sourceFile);
    callsChecked += scanned.calls.length;

    if (
      scanned.mentionsApiClientService &&
      !scanned.declaresApiClientProperty
    ) {
      violations.push({
        sourceFile,
        method: '*',
        path: '*',
        message:
          'ApiClientService is injected but no property holding it could be identified; the service is outside the contract check',
      });
    }

    if (scanned.calls.length === 0 && scanned.unresolvedCount === 0) {
      violations.push({
        sourceFile,
        method: '*',
        path: '*',
        message:
          'service makes no literal API call the contract check can verify; every frontend API service must call ApiClientService with a literal path',
      });
    }

    for (const call of scanned.unrecognisedClientCalls) {
      violations.push({
        sourceFile,
        method: '*',
        path: '*',
        message: `${call} is not made through a recognised ApiClientService property and could not be contract-checked`,
      });
    }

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
    servicesChecked,
    violations,
  };
}
