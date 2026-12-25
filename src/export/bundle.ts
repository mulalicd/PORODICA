import { createHash } from 'node:crypto';

export type JsonPrimitive = string | number | boolean | null;
export type JsonValue = JsonPrimitive | JsonValue[] | { [key: string]: JsonValue };
export type CanonicalRecord = Record<string, unknown>;

export interface CanonicalScope {
  persons: CanonicalRecord[];
  relationships: CanonicalRecord[];
  evidence: CanonicalRecord[];
  searchProjections: CanonicalRecord[];
}

export interface ExportCounts {
  persons: number;
  relationships: number;
  evidence: number;
  searchProjections: number;
  total: number;
}

export interface ExportManifest {
  schemaVersion: string;
  exportedAt: string;
  counts: ExportCounts;
  checksum: string;
}

export interface ExportBundle {
  manifest: ExportManifest;
  data: CanonicalScope;
}

export const EXPORT_SCHEMA_VERSION = '1.0.0';

const collectionNames = ['persons', 'relationships', 'evidence', 'searchProjections'] as const;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== 'object') {
    return false;
  }
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function assertExactKeys(value: Record<string, unknown>, expected: readonly string[]): void {
  const actual = Object.keys(value).sort();
  const wanted = [...expected].sort();
  if (actual.length !== wanted.length || actual.some((key, index) => key !== wanted[index])) {
    throw new Error(`Unexpected fields: ${actual.join(', ')}`);
  }
}

function normalizeJson(value: unknown, ancestors = new Set<object>()): JsonValue {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') {
    return value;
  }
  if (typeof value === 'number') {
    if (!Number.isFinite(value) || Object.is(value, -0)) {
      throw new TypeError('Only finite JSON numbers can be exported');
    }
    return value;
  }
  if (Array.isArray(value)) {
    if (ancestors.has(value)) {
      throw new TypeError('Cyclic data cannot be exported');
    }
    ancestors.add(value);
    const normalized = value.map((item) => normalizeJson(item, ancestors));
    ancestors.delete(value);
    return normalized;
  }
  if (isPlainObject(value)) {
    if (ancestors.has(value)) {
      throw new TypeError('Cyclic data cannot be exported');
    }
    ancestors.add(value);
    const normalized: { [key: string]: JsonValue } = {};
    for (const key of Object.keys(value).sort()) {
      normalized[key] = normalizeJson(value[key], ancestors);
    }
    ancestors.delete(value);
    return normalized;
  }
  throw new TypeError('Only JSON-compatible plain data can be exported');
}

function primitiveToJson(value: JsonPrimitive): string {
  const serialized = JSON.stringify(value);
  if (serialized === undefined) {
    throw new TypeError('Value cannot be serialized');
  }
  return serialized;
}

function stableStringify(value: JsonValue): string {
  if (value === null || typeof value !== 'object') {
    return primitiveToJson(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => stableStringify(item)).join(',')}]`;
  }
  return `{${Object.keys(value)
    .sort()
    .map((key) => `${primitiveToJson(key)}:${stableStringify(value[key])}`)
    .join(',')}}`;
}

export function stringifyCanonicalJson(value: unknown): string {
  return stableStringify(normalizeJson(value));
}

function normalizeCollection(value: unknown): CanonicalRecord[] {
  if (!Array.isArray(value)) {
    throw new TypeError('Canonical collections must be arrays');
  }
  return value.map((record) => {
    const normalized = normalizeJson(record);
    if (!isPlainObject(normalized)) {
      throw new TypeError('Canonical records must be plain objects');
    }
    return normalized;
  });
}

function normalizeScope(value: unknown): CanonicalScope {
  if (!isPlainObject(value)) {
    throw new TypeError('Canonical scope must be a plain object');
  }
  assertExactKeys(value, collectionNames);
  return {
    persons: normalizeCollection(value.persons),
    relationships: normalizeCollection(value.relationships),
    evidence: normalizeCollection(value.evidence),
    searchProjections: normalizeCollection(value.searchProjections)
  };
}

function countScope(scope: CanonicalScope): ExportCounts {
  const persons = scope.persons.length;
  const relationships = scope.relationships.length;
  const evidence = scope.evidence.length;
  const searchProjections = scope.searchProjections.length;
  return {
    persons,
    relationships,
    evidence,
    searchProjections,
    total: persons + relationships + evidence + searchProjections
  };
}

function checksumFor(scope: CanonicalScope): string {
  return createHash('sha256').update(stringifyCanonicalJson(scope), 'utf8').digest('hex');
}

function normalizeManifest(manifest: unknown, data: CanonicalScope): ExportManifest {
  if (!isPlainObject(manifest)) {
    throw new TypeError('Bundle manifest must be a plain object');
  }
  assertExactKeys(manifest, ['schemaVersion', 'exportedAt', 'counts', 'checksum']);
  if (manifest.schemaVersion !== EXPORT_SCHEMA_VERSION) {
    throw new Error('Unsupported export schema version');
  }
  if (typeof manifest.exportedAt !== 'string' || manifest.exportedAt.length === 0) {
    throw new TypeError('exportedAt must be a non-empty string');
  }
  if (!isPlainObject(manifest.counts)) {
    throw new TypeError('Manifest counts must be a plain object');
  }
  assertExactKeys(manifest.counts, [...collectionNames, 'total']);
  const expectedCounts = countScope(data);
  for (const key of Object.keys(expectedCounts) as Array<keyof ExportCounts>) {
    if (manifest.counts[key] !== expectedCounts[key]) {
      throw new Error(`Bundle count mismatch for ${key}`);
    }
  }
  const expectedChecksum = checksumFor(data);
  if (manifest.checksum !== expectedChecksum) {
    throw new Error('Bundle checksum mismatch');
  }
  return {
    schemaVersion: EXPORT_SCHEMA_VERSION,
    exportedAt: manifest.exportedAt,
    counts: expectedCounts,
    checksum: expectedChecksum
  };
}

export function createExportBundle(scope: CanonicalScope, exportedAt: string): ExportBundle {
  if (typeof exportedAt !== 'string' || exportedAt.length === 0) {
    throw new TypeError('exportedAt must be a non-empty string');
  }
  const data = normalizeScope(scope);
  return {
    manifest: {
      schemaVersion: EXPORT_SCHEMA_VERSION,
      exportedAt,
      counts: countScope(data),
      checksum: checksumFor(data)
    },
    data
  };
}

export function serializeExportBundle(bundle: ExportBundle): string {
  if (bundle === null || typeof bundle !== 'object') {
    throw new TypeError('Bundle must be an object');
  }
  const data = normalizeScope(bundle.data);
  const manifest = normalizeManifest(bundle.manifest, data);
  return stringifyCanonicalJson({ manifest, data });
}

export function parseExportBundle(serialized: string): ExportBundle {
  let envelope: unknown;
  try {
    envelope = JSON.parse(serialized);
  } catch {
    throw new Error('Invalid export JSON');
  }
  if (!isPlainObject(envelope)) {
    throw new TypeError('Export envelope must be a plain object');
  }
  assertExactKeys(envelope, ['manifest', 'data']);
  const data = normalizeScope(envelope.data);
  const manifest = normalizeManifest(envelope.manifest, data);
  return { manifest, data };
}

export function importCanonicalScope(serialized: string): CanonicalScope {
  return parseExportBundle(serialized).data;
}
