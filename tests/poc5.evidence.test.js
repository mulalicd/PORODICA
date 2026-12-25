const {
  evidenceFromFirestore,
  evidenceToFirestore
} = require('../src/lib/mappers');
const { evidenceSchema } = require('../src/schemas/evidence');
const {
  createExportBundle,
  importCanonicalScope,
  serializeExportBundle
} = require('../src/export/bundle');
const { generateGedcomExport } = require('../src/export/gedcom');
const { assertScopeOwner } = require('../src/lib/access');

const exportedAt = '2026-01-01T00:00:00.000Z';

function containsUndefined(value) {
  if (value === undefined) {
    return true;
  }
  if (Array.isArray(value)) {
    return value.some(containsUndefined);
  }
  if (value !== null && typeof value === 'object') {
    return Object.values(value).some(containsUndefined);
  }
  return false;
}

function makeScope() {
  return {
    persons: [],
    relationships: [],
    evidence: [
      {
        evidenceId: 'evidence-source',
        kind: 'primary_source',
        reference: 'synthetic-source-1',
        subjectPersonId: 'person-1',
        ownerUid: 'owner-1'
      },
      {
        evidenceId: 'evidence-claim',
        kind: 'unconfirmed_claim',
        claim: 'Synthetic unconfirmed claim',
        reference: 'synthetic-reference-1',
        subjectRelationshipId: 'rel-1',
        ownerUid: 'owner-1'
      }
    ],
    searchProjections: []
  };
}

test('maps primary source evidence without undefined fields', () => {
  const mapped = evidenceToFirestore(
    {
      evidenceId: 'evidence-primary',
      kind: 'primary_source',
      reference: 'synthetic-source-1',
      subjectPersonId: 'person-1',
      title: 'Synthetic source',
      description: undefined
    },
    'owner-1'
  );

  expect(mapped).toMatchObject({
    evidenceId: 'evidence-primary',
    kind: 'primary_source',
    reference: 'synthetic-source-1',
    subjectPersonId: 'person-1',
    ownerUid: 'owner-1'
  });
  expect(mapped).not.toHaveProperty('description');
  expect(containsUndefined(mapped)).toBe(false);
});

test('maps relationship aliases and round-trips record evidence', () => {
  const mapped = evidenceToFirestore(
    {
      evidenceId: 'evidence-record',
      kind: 'record',
      recordReference: 'synthetic-record-1',
      relationshipId: 'rel-1',
      title: undefined
    },
    'owner-1'
  );

  expect(mapped.subjectRelationshipId).toBe('rel-1');
  expect(mapped).not.toHaveProperty('relationshipId');
  expect(mapped).not.toHaveProperty('title');

  const restored = evidenceFromFirestore(mapped);
  expect(restored).toMatchObject({
    evidenceId: 'evidence-record',
    kind: 'record',
    recordReference: 'synthetic-record-1',
    subjectRelationshipId: 'rel-1',
    ownerUid: 'owner-1'
  });
  expect(containsUndefined(restored)).toBe(false);
});

test('validates evidence types and preserves unconfirmed claim metadata', () => {
  const mapped = evidenceToFirestore(
    {
      evidenceId: 'evidence-claim',
      kind: 'unconfirmed_claim',
      claim: 'Synthetic unconfirmed claim',
      reference: 'synthetic-reference-1',
      confidence: undefined
    },
    'owner-1'
  );

  expect(mapped).toMatchObject({
    kind: 'unconfirmed_claim',
    claim: 'Synthetic unconfirmed claim',
    reference: 'synthetic-reference-1'
  });
  expect(mapped).not.toHaveProperty('confidence');
  expect(() =>
    evidenceToFirestore(
      { evidenceId: 'bad-record', kind: 'record', claim: 'Wrong field' },
      'owner-1'
    )
  ).toThrow();
  expect(() =>
    evidenceSchema.parse({
      evidenceId: 'bad-kind',
      kind: 'unknown_kind'
    })
  ).toThrow();
});

test('includes evidence in the lossless bundle and manifest counts', () => {
  const scope = makeScope();
  const bundle = createExportBundle(scope, exportedAt);
  const imported = importCanonicalScope(serializeExportBundle(bundle));

  expect(imported.evidence).toEqual(scope.evidence);
  expect(bundle.manifest.counts.evidence).toBe(2);
  expect(bundle.manifest.counts.total).toBe(2);
});

test('reports unconfirmed claims in the GEDCOM loss report', () => {
  const result = generateGedcomExport(makeScope(), exportedAt);
  const report = JSON.parse(result.lossReportJson);

  expect(report.entries).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        entityType: 'evidence',
        entityId: 'evidence-claim',
        field: 'kind',
        reason: 'Unconfirmed claims are not mapped by the minimal GEDCOM stub'
      }),
      expect.objectContaining({
        entityType: 'evidence',
        entityId: 'evidence-claim',
        field: 'claim'
      })
    ])
  );
});

test('rejects evidence owned by another user in an export scope', () => {
  const scope = makeScope();

  expect(() => assertScopeOwner(scope, 'owner-1')).not.toThrow();
  expect(() => assertScopeOwner(scope, 'other-1')).toThrow('Forbidden');
});
