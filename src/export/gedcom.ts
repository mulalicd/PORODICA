import {
  CanonicalRecord,
  CanonicalScope,
  stringifyCanonicalJson
} from './bundle';

export type LossEntityType = 'person' | 'relationship' | 'evidence' | 'searchProjection';

export interface LossReportEntry {
  entityType: LossEntityType;
  entityId: string;
  field: string;
  reason: string;
}

export interface LossReport {
  schemaVersion: string;
  exportedAt: string;
  counts: {
    entries: number;
    entities: number;
  };
  entries: LossReportEntry[];
}

export interface GedcomExport {
  gedcom: string;
  lossReportFileName: string;
  lossReport: LossReport;
  lossReportJson: string;
}

function compareText(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

function fieldPaths(value: unknown, prefix: string): string[] {
  if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
    const entries = Object.entries(value as Record<string, unknown>);
    if (entries.length === 0) {
      return [prefix];
    }
    return entries.flatMap(([key, nested]) =>
      fieldPaths(nested, prefix ? `${prefix}.${key}` : key)
    );
  }
  return [prefix];
}

function reasonFor(
  entityType: LossEntityType,
  record: CanonicalRecord,
  field: string
): string {
  if (
    entityType === 'person' &&
    field === 'placeholderStatus' &&
    record.placeholderStatus === 'unresolved'
  ) {
    return 'Unresolved placeholders require native canonical preservation';
  }
  if (
    entityType === 'person' &&
    ['visibility', 'privacyClass', 'ownerUid'].some(
      (key) => field === key || field.startsWith(`${key}.`)
    )
  ) {
    return 'Privacy and authorization metadata are not mapped by the minimal GEDCOM stub';
  }
  if (entityType === 'evidence' && field === 'kind' && record.kind === 'unconfirmed_claim') {
    return 'Unconfirmed claims are not mapped by the minimal GEDCOM stub';
  }
  return 'Field is not mapped by the minimal GEDCOM stub';
}

function entriesForRecord(
  entityType: LossEntityType,
  entityId: string,
  record: CanonicalRecord,
  mappedFields: readonly string[]
): LossReportEntry[] {
  const entries: LossReportEntry[] = [];
  for (const [field, value] of Object.entries(record)) {
    if (mappedFields.includes(field)) {
      continue;
    }
    for (const path of fieldPaths(value, field)) {
      entries.push({
        entityType,
        entityId,
        field: path,
        reason: reasonFor(entityType, record, path)
      });
    }
  }
  return entries;
}

function entityId(record: CanonicalRecord, key: string): string {
  const value = record[key];
  return typeof value === 'string' && value.length > 0 ? value : '<unknown>';
}

function escapeGedcom(value: string): string {
  return value.replace(/@/g, '@@').replace(/[\r\n]+/g, ' ');
}

export function generateGedcomExport(scope: CanonicalScope, exportedAt: string): GedcomExport {
  if (typeof exportedAt !== 'string' || exportedAt.length === 0) {
    throw new TypeError('exportedAt must be a non-empty string');
  }

  const persons = [...scope.persons].sort((left, right) =>
    compareText(entityId(left, 'personId'), entityId(right, 'personId'))
  );
  const relationships = [...scope.relationships].sort((left, right) =>
    compareText(entityId(left, 'relationshipId'), entityId(right, 'relationshipId'))
  );
  const evidence = [...scope.evidence].sort((left, right) =>
    compareText(entityId(left, 'evidenceId'), entityId(right, 'evidenceId'))
  );
  const searchProjections = [...scope.searchProjections].sort((left, right) =>
    compareText(entityId(left, 'projectionId'), entityId(right, 'projectionId'))
  );

  const entries: LossReportEntry[] = [
    ...persons.flatMap((person) =>
      entriesForRecord('person', entityId(person, 'personId'), person, ['personId', 'displayName'])
    ),
    ...relationships.flatMap((relationship) =>
      entriesForRecord('relationship', entityId(relationship, 'relationshipId'), relationship, [
        'relationshipId'
      ])
    ),
    ...evidence.flatMap((record) =>
      entriesForRecord('evidence', entityId(record, 'evidenceId'), record, ['evidenceId'])
    ),
    ...searchProjections.flatMap((projection) =>
      entriesForRecord(
        'searchProjection',
        entityId(projection, 'projectionId'),
        projection,
        ['projectionId']
      )
    )
  ];

  entries.sort((left, right) =>
    compareText(left.entityType, right.entityType) ||
    compareText(left.entityId, right.entityId) ||
    compareText(left.field, right.field) ||
    compareText(left.reason, right.reason)
  );

  const lossReport: LossReport = {
    schemaVersion: '1.0.0',
    exportedAt,
    counts: {
      entries: entries.length,
      entities:
        persons.length + relationships.length + evidence.length + searchProjections.length
    },
    entries
  };

  const lines = ['0 HEAD', '1 SOUR ROOTS-PoC', '1 GEDC', '2 VERS 5.5.1'];
  persons.forEach((person, index) => {
    const name =
      typeof person.displayName === 'string' && person.displayName.length > 0
        ? person.displayName
        : 'Unresolved Placeholder';
    lines.push(
      `0 @I${index + 1}@ INDI`,
      `1 NAMS ${escapeGedcom(name)}`,
      `1 NOTE ${escapeGedcom(`ROOTS personId=${entityId(person, 'personId')}`)}`
    );
  });
  lines.push('0 TRLR');

  return {
    gedcom: lines.join('\n'),
    lossReportFileName: 'loss-report.json',
    lossReport,
    lossReportJson: stringifyCanonicalJson(lossReport)
  };
}
