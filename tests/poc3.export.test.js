const {
  createExportBundle,
  importCanonicalScope,
  serializeExportBundle
} = require('../src/export/bundle');
const { generateGedcomExport } = require('../src/export/gedcom');

const exportedAt = '2026-01-01T00:00:00.000Z';

function makeScope() {
  return {
    persons: [
      {
        personId: 'person-1',
        displayName: 'Test Person A',
        recordKind: 'real',
        placeholderStatus: 'resolved',
        isLiving: true,
        visibility: 'private',
        ownerUid: 'owner-1'
      },
      {
        personId: 'person-2',
        recordKind: 'placeholder',
        placeholderStatus: 'unresolved',
        isLiving: true,
        visibility: 'private'
      }
    ],
    relationships: [
      {
        relationshipId: 'rel-1',
        fromPersonId: 'person-1',
        toPersonId: 'person-2',
        direction: 'parent_to_child',
        role: 'parent',
        relationshipType: 'biological',
        cardinalityRuleId: 'parent-cardinality-v1',
        cardinalityRule: { min: 1, max: 1 }
      }
    ],
    evidence: [
      {
        kind: 'unconfirmed_claim',
        evidenceId: 'evidence-1',
        claim: 'Synthetic unconfirmed claim',
        confidence: 0.4
      },
      {
        kind: 'primary_source',
        evidenceId: 'evidence-2',
        reference: 'synthetic-source-1'
      }
    ],
    searchProjections: [
      {
        projectionId: 'person-1:generation-1',
        entityType: 'person',
        entityId: 'person-1',
        generationId: 'generation-1',
        sourceCanonicalVersion: 'version-1',
        privacyClass: 'private',
        branchScope: 'default',
        normalizedName: 'test person a',
        normalizedFamilyName: '',
        tokens: ['test', 'person']
      }
    ]
  };
}

test('round-trips the native JSON bundle without data loss', () => {
  const scope = makeScope();
  const serialized = serializeExportBundle(createExportBundle(scope, exportedAt));
  const imported = importCanonicalScope(serialized);

  expect(imported).toEqual(scope);
  expect(JSON.parse(serialized).manifest.counts.total).toBe(6);
});

test('produces deterministic JSON for equivalent object key order', () => {
  const scope = makeScope();
  const serialized = serializeExportBundle(createExportBundle(scope, exportedAt));
  const reorderedScope = {
    ...scope,
    persons: [
      {
        ownerUid: 'owner-1',
        visibility: 'private',
        isLiving: true,
        placeholderStatus: 'resolved',
        recordKind: 'real',
        displayName: 'Test Person A',
        personId: 'person-1'
      },
      scope.persons[1]
    ]
  };

  expect(serializeExportBundle(createExportBundle(reorderedScope, exportedAt))).toBe(serialized);
});

test('rejects tampered bundle data', () => {
  const serialized = serializeExportBundle(createExportBundle(makeScope(), exportedAt));
  const envelope = JSON.parse(serialized);
  envelope.data.persons[0].displayName = 'Tampered synthetic name';

  expect(() => importCanonicalScope(JSON.stringify(envelope))).toThrow(/checksum mismatch/);
});

test('always emits a valid GEDCOM loss report for synthetic data', () => {
  const result = generateGedcomExport(makeScope(), exportedAt);
  const report = JSON.parse(result.lossReportJson);

  expect(result.lossReportFileName).toBe('loss-report.json');
  expect(report.schemaVersion).toBe('1.0.0');
  expect(report.entries.length).toBeGreaterThan(0);
  expect(report.entries).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ entityType: 'person', field: 'placeholderStatus' }),
      expect.objectContaining({ entityType: 'person', field: 'visibility' }),
      expect.objectContaining({ entityType: 'evidence', field: 'kind' })
    ])
  );
  expect(result.gedcom).toContain('0 HEAD');
  expect(result.gedcom).toContain('0 TRLR');
});

test('emits a valid empty loss report for an empty scope', () => {
  const result = generateGedcomExport(
    { persons: [], relationships: [], evidence: [], searchProjections: [] },
    exportedAt
  );
  const report = JSON.parse(result.lossReportJson);

  expect(report.entries).toEqual([]);
  expect(report.counts).toEqual({ entries: 0, entities: 0 });
});
