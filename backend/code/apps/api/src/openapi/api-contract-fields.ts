import { readdirSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import * as ts from 'typescript';
import {
  findApiClientPropertyNames,
  normalizeFrontendApiPath,
  normalizeOpenApiPath,
  resolveApiClientPropertyNames,
} from './api-contract.js';

const IGNORED_DIRECTORIES = new Set([
  'node_modules',
  'dist',
  '.git',
  'out-tsc',
  '.angular',
  '.nx',
  'coverage',
]);

const FIELD_HTTP_METHODS = new Set(['get', 'post', 'put', 'patch', 'delete']);
const FIELD_CALL_METHODS = new Set([...FIELD_HTTP_METHODS, 'getBlob']);

interface SchemaObject {
  type?: string | string[];
  properties?: Record<string, SchemaObject>;
  required?: string[];
  items?: SchemaObject;
  $ref?: string;
  allOf?: SchemaObject[];
  enum?: unknown[];
  additionalProperties?: boolean | SchemaObject;
  [key: string]: unknown;
}

interface OperationObject {
  requestBody?: {
    content?: Record<string, { schema?: SchemaObject }>;
  };
  responses?: Record<
    string,
    { content?: Record<string, { schema?: SchemaObject }> }
  >;
  [key: string]: unknown;
}

interface ContractDocument {
  paths?: Record<string, Record<string, OperationObject | unknown>>;
  components?: { schemas?: Record<string, SchemaObject> };
}

export interface FieldContractViolation {
  sourceFile: string;
  method: string;
  path: string;
  message: string;
}

export interface FieldContractResult {
  callsChecked: number;
  servicesChecked: number;
  requestsChecked: number;
  requestFieldsChecked: number;
  responsesChecked: number;
  responseFieldsChecked: number;
  responseSchemasMissing: number;
  responseSchemasEmpty: number;
  skippedCalls: number;
  schemasChecked: number;
  violations: FieldContractViolation[];
}

export function findFrontendApiServiceFiles(root: string): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(root, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (IGNORED_DIRECTORIES.has(entry.name)) continue;
      files.push(...findFrontendApiServiceFiles(join(root, entry.name)));
    } else if (entry.isFile() && entry.name.endsWith('-api.service.ts')) {
      files.push(join(root, entry.name));
    }
  }
  return files;
}

function createFrontendProgram(rootNames: string[]): ts.Program {
  const options: ts.CompilerOptions = {
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    lib: ['lib.es2022.d.ts', 'lib.dom.d.ts'],
    customConditions: ['@org/source'],
    experimentalDecorators: true,
    skipLibCheck: true,
    noEmit: true,
    strict: false,
    types: [],
    allowJs: false,
  };
  return ts.createProgram({ rootNames, options });
}

function isNullishType(type: ts.Type): boolean {
  return Boolean(
    type.flags &
    (ts.TypeFlags.Undefined | ts.TypeFlags.Null | ts.TypeFlags.Void),
  );
}

function unwrapNullishType(type: ts.Type): ts.Type | undefined {
  if (type.isUnion()) {
    const present = type.types.filter((part) => !isNullishType(part));
    if (present.length === 0) return undefined;
    if (present.length === 1) return present[0];
    return type;
  }
  return isNullishType(type) ? undefined : type;
}

function isPrimitiveType(type: ts.Type): boolean {
  if (
    type.flags &
    (ts.TypeFlags.Any |
      ts.TypeFlags.Unknown |
      ts.TypeFlags.Never |
      ts.TypeFlags.StringLike |
      ts.TypeFlags.NumberLike |
      ts.TypeFlags.BooleanLike |
      ts.TypeFlags.BigIntLike |
      ts.TypeFlags.ESSymbolLike |
      ts.TypeFlags.EnumLike)
  ) {
    return true;
  }
  const name =
    type.getSymbol()?.getName() ?? type.aliasSymbol?.getName() ?? undefined;
  return new Set([
    'Date',
    'Blob',
    'File',
    'FormData',
    'Observable',
    'Promise',
    'ArrayBuffer',
    'Uint8Array',
  ]).has(name ?? '');
}

function getObjectFields(
  checker: ts.TypeChecker,
  type: ts.Type,
  location: ts.Node,
  depth = 0,
): Map<string, ts.Type> | undefined {
  if (depth > 6 || isPrimitiveType(type)) return undefined;
  if (type.isUnion()) {
    const merged = new Map<string, ts.Type>();
    for (const part of type.types) {
      if (isNullishType(part)) continue;
      const fields = getObjectFields(checker, part, location, depth + 1);
      if (!fields) return undefined;
      for (const [name, fieldType] of fields) merged.set(name, fieldType);
    }
    return merged;
  }
  if (checker.getIndexTypeOfType(type, ts.IndexKind.Number)) return undefined;
  const properties = checker.getPropertiesOfType(type);
  const fields = new Map<string, ts.Type>();
  for (const property of properties) {
    if (property.flags & ts.SymbolFlags.Method) continue;
    if (property.name.startsWith('__')) continue;
    if (
      property.declarations?.some(
        (declaration) =>
          ts.isMethodDeclaration(declaration) ||
          ts.isMethodSignature(declaration),
      )
    ) {
      continue;
    }
    fields.set(
      property.name,
      checker.getTypeOfSymbolAtLocation(property, location),
    );
  }
  return fields;
}

function resolveSchema(
  schema: SchemaObject,
  document: ContractDocument,
  seen: Set<string> = new Set(),
): { schema: SchemaObject; name?: string } {
  if (schema.$ref?.startsWith('#/components/schemas/')) {
    const name = decodeURIComponent(
      schema.$ref.slice('#/components/schemas/'.length),
    );
    if (seen.has(name)) return { schema: {} };
    seen.add(name);
    const target = document.components?.schemas?.[name];
    if (!target) return { schema: {} };
    return { ...resolveSchema(target, document, seen), name };
  }
  if (schema.allOf && schema.allOf.length > 0) {
    const properties: Record<string, SchemaObject> = {
      ...(schema.properties ?? {}),
    };
    const required = new Set(schema.required ?? []);
    for (const part of schema.allOf) {
      const resolved = resolveSchema(part, document, seen).schema;
      Object.assign(properties, resolved.properties ?? {});
      for (const field of resolved.required ?? []) required.add(field);
    }
    const merged: SchemaObject = { ...schema };
    delete merged.allOf;
    merged.properties = properties;
    merged.required = [...required];
    return { schema: merged };
  }
  return { schema };
}

function isArraySchema(schema: SchemaObject): boolean {
  return schema.type === 'array' || schema.items !== undefined;
}

function isPrimitiveSchema(schema: SchemaObject): boolean {
  if (
    !schema.properties &&
    schema.type !== undefined &&
    schema.type !== 'object'
  ) {
    return true;
  }
  return Boolean(schema.enum);
}

function schemaHasContent(schema: SchemaObject): boolean {
  if (schema.properties && Object.keys(schema.properties).length > 0) {
    return true;
  }
  if (schema.allOf?.length) return true;
  if (isArraySchema(schema)) return true;
  if (schema.enum?.length) return true;
  if (
    schema.type !== undefined &&
    schema.type !== 'object' &&
    !Array.isArray(schema.type)
  ) {
    return true;
  }
  if (schema.additionalProperties) return true;
  return false;
}

function compareObjectToSchema(
  document: ContractDocument,
  checker: ts.TypeChecker,
  schema: SchemaObject,
  type: ts.Type,
  location: ts.Node,
  label: string,
  depth: number,
  report: (message: string) => void,
): number {
  const presentType = unwrapNullishType(type);
  if (!presentType || isPrimitiveType(presentType)) return 0;
  const resolved = resolveSchema(schema, document).schema;
  if (isArraySchema(resolved)) {
    const elementType = checker.getIndexTypeOfType(
      presentType,
      ts.IndexKind.Number,
    );
    if (!elementType) return 0;
    return compareObjectToSchema(
      document,
      checker,
      resolved.items ?? {},
      elementType,
      location,
      `${label}[]`,
      depth + 1,
      report,
    );
  }
  if (isPrimitiveSchema(resolved)) return 0;
  if (!resolved.properties || Object.keys(resolved.properties).length === 0) {
    return 0;
  }
  const fields = getObjectFields(checker, presentType, location);
  if (!fields) return 0;
  let checked = 0;
  for (const [fieldName, fieldType] of fields) {
    const fieldSchema = resolved.properties[fieldName];
    if (!fieldSchema) {
      report(
        `${label}: frontend field '${fieldName}' is not present in the OpenAPI schema`,
      );
      continue;
    }
    checked += 1;
    if (depth < 6) {
      checked += compareObjectToSchema(
        document,
        checker,
        fieldSchema,
        fieldType,
        location,
        `${label}.${fieldName}`,
        depth + 1,
        report,
      );
    }
  }
  for (const requiredField of resolved.required ?? []) {
    if (!fields.has(requiredField)) {
      report(
        `${label}: required OpenAPI field '${requiredField}' is missing from the frontend type`,
      );
    }
  }
  return checked;
}

function pickContentSchema(
  content: Record<string, { schema?: SchemaObject }> | undefined,
): { schema: SchemaObject; name?: string } | undefined {
  if (!content) return undefined;
  const mediaType =
    Object.keys(content).find((key) => key.includes('application/json')) ??
    Object.keys(content).find((key) => content[key]?.schema !== undefined);
  if (!mediaType) return undefined;
  const schema = content[mediaType]?.schema;
  return schema ? { schema } : undefined;
}

function getCallPath(node: ts.CallExpression): string | undefined {
  const pathNode = node.arguments[0];
  if (!pathNode) return undefined;
  if (
    ts.isStringLiteral(pathNode) ||
    ts.isNoSubstitutionTemplateLiteral(pathNode)
  ) {
    return pathNode.text;
  }
  if (ts.isTemplateExpression(pathNode)) {
    let path = pathNode.head.text;
    for (const span of pathNode.templateSpans) {
      path += `{}${span.literal.text}`;
    }
    return path;
  }
  return undefined;
}

function getApiClientMethod(
  node: ts.CallExpression,
  apiClientProperties: readonly string[],
): string | undefined {
  if (!ts.isPropertyAccessExpression(node.expression)) return undefined;
  const method = node.expression.name.text;
  if (!FIELD_CALL_METHODS.has(method)) return undefined;
  const target = node.expression.expression;
  if (
    ts.isPropertyAccessExpression(target) &&
    target.expression.kind === ts.SyntaxKind.ThisKeyword &&
    apiClientProperties.includes(target.name.text)
  ) {
    return method;
  }
  return undefined;
}

export function checkApiContractFields(
  frontendRoot: string,
  documentInput: unknown,
  globalPrefix = '/api',
): FieldContractResult {
  const document = documentInput as ContractDocument;
  const violations: FieldContractViolation[] = [];
  let schemasChecked = 0;

  for (const [name, schema] of Object.entries(
    document.components?.schemas ?? {},
  )) {
    schemasChecked += 1;
    if (!schemaHasContent(resolveSchema(schema, document).schema)) {
      violations.push({
        sourceFile: 'openapi',
        method: '*',
        path: `#/components/schemas/${name}`,
        message:
          'OpenAPI schema has no fields (empty properties) — add field metadata (@ApiProperty) or an explicit non-object schema',
      });
    }
  }

  const serviceFiles = findFrontendApiServiceFiles(frontendRoot);
  if (serviceFiles.length === 0) {
    throw new Error(`No *-api.service.ts files found under ${frontendRoot}`);
  }

  const operations = new Map<string, OperationObject>();
  for (const [path, pathItem] of Object.entries(document.paths ?? {})) {
    for (const [method, operation] of Object.entries(pathItem ?? {})) {
      if (
        FIELD_HTTP_METHODS.has(method) &&
        operation &&
        typeof operation === 'object'
      ) {
        operations.set(
          `${method.toUpperCase()} ${normalizeOpenApiPath(path, globalPrefix)}`,
          operation as OperationObject,
        );
      }
    }
  }

  const program = createFrontendProgram(serviceFiles);
  const checker = program.getTypeChecker();
  let callsChecked = 0;
  let servicesChecked = 0;
  let requestsChecked = 0;
  let requestFieldsChecked = 0;
  let responsesChecked = 0;
  let responseFieldsChecked = 0;
  let responseSchemasMissing = 0;
  let responseSchemasEmpty = 0;
  let skippedCalls = 0;

  for (const file of serviceFiles) {
    const sourceFile = program.getSourceFile(file);
    if (!sourceFile) continue;
    const sourceFileLabel = relative(frontendRoot, file).split(sep).join('/');
    const usage = findApiClientPropertyNames(sourceFile.text);
    const apiClientProperties = resolveApiClientPropertyNames(usage);
    servicesChecked += 1;
    if (
      /\bApiClientService\b/.test(sourceFile.text) &&
      usage.propertyNames.length === 0
    ) {
      violations.push({
        sourceFile: sourceFileLabel,
        method: '*',
        path: '*',
        message:
          'ApiClientService is injected but no property holding it could be identified; the service is outside the field-level check',
      });
    }
    let fileCalls = 0;

    const visit = (node: ts.Node): void => {
      const callMethod = ts.isCallExpression(node)
        ? getApiClientMethod(node, apiClientProperties)
        : undefined;
      if (callMethod && ts.isCallExpression(node)) {
        const method = callMethod === 'getBlob' ? 'get' : callMethod;
        fileCalls += 1;
        callsChecked += 1;
        const rawPath = getCallPath(node);
        const path = rawPath ? normalizeFrontendApiPath(rawPath) : undefined;
        const operation = path
          ? operations.get(`${method.toUpperCase()} ${path}`)
          : undefined;
        if (!path || !operation) {
          skippedCalls += 1;
        } else {
          const report = (message: string): void => {
            violations.push({
              sourceFile: sourceFileLabel,
              method: method.toUpperCase(),
              path,
              message,
            });
          };
          const responseTypeNode = node.typeArguments?.[0];
          const responseType = responseTypeNode
            ? checker.getTypeFromTypeNode(responseTypeNode)
            : undefined;
          const responses = operation.responses ?? {};
          const successStatus = Object.keys(responses)
            .filter((status) => status.startsWith('2'))
            .sort()[0];
          const responseSchema = successStatus
            ? pickContentSchema(responses[successStatus]?.content)
            : undefined;
          if (responseType) {
            if (!responseSchema) {
              responseSchemasMissing += 1;
              report(
                `${method.toUpperCase()} ${path} has a typed frontend response but no Swagger response schema — add an explicit response DTO and @ApiOkResponse/@ApiCreatedResponse`,
              );
            } else {
              const resolvedResponse = resolveSchema(
                responseSchema.schema,
                document,
              );
              if (!schemaHasContent(resolvedResponse.schema)) {
                responseSchemasEmpty += 1;
                report(
                  `${method.toUpperCase()} ${path} has an empty Swagger response schema — add @ApiProperty fields or an explicit non-object schema`,
                );
              } else {
                const label = `${method.toUpperCase()} ${path} response ${
                  resolvedResponse.name ?? '(inline)'
                }`;
                const checked = compareObjectToSchema(
                  document,
                  checker,
                  responseSchema.schema,
                  responseType,
                  node,
                  label,
                  0,
                  report,
                );
                if (checked > 0) {
                  responsesChecked += 1;
                  responseFieldsChecked += checked;
                }
              }
            }
          }
          if (['post', 'put', 'patch'].includes(method)) {
            const bodyArgument = node.arguments[1];
            const requestSchema = pickContentSchema(
              operation.requestBody?.content,
            );
            if (requestSchema && bodyArgument) {
              const requestType = checker.getTypeAtLocation(bodyArgument);
              const resolvedRequest = resolveSchema(
                requestSchema.schema,
                document,
              );
              const label = `${method.toUpperCase()} ${path} request ${
                resolvedRequest.name ?? '(inline)'
              }`;
              const checked = compareObjectToSchema(
                document,
                checker,
                requestSchema.schema,
                requestType,
                node,
                label,
                0,
                report,
              );
              if (checked > 0) {
                requestsChecked += 1;
                requestFieldsChecked += checked;
              }
            }
          }
        }
      }
      ts.forEachChild(node, visit);
    };
    visit(sourceFile);
    if (fileCalls === 0) {
      violations.push({
        sourceFile: sourceFileLabel,
        method: '*',
        path: '*',
        message:
          'service makes no literal API call the field-level check can verify; every frontend API service must call ApiClientService with a literal path',
      });
    }
  }

  return {
    callsChecked,
    servicesChecked,
    requestsChecked,
    requestFieldsChecked,
    responsesChecked,
    responseFieldsChecked,
    responseSchemasMissing,
    responseSchemasEmpty,
    skippedCalls,
    schemasChecked,
    violations,
  };
}
