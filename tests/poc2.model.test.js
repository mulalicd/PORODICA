const { personSchema } = require('../src/schemas/person');
const { relationshipSchema } = require('../src/schemas/relationship');
const { evidenceSchema } = require('../src/schemas/evidence');
const { generateSearchProjections } = require('../src/search/projections');

const relationshipData = {
  relationshipId: 'rel-1',
  fromPersonId: 'person-1',
  toPersonId: 'person-2',
  direction: 'parent_to_child',
  role: 'parent',
  relationshipType: 'biological',
  cardinalityRuleId: 'parent-cardinality-v1',
  cardinalityRule: { min: 1, max: 2 }
};

describe('PoC 2 person schema', () => {
  test('defaults a living person visibility to private', () => {
    const person = personSchema.parse({
      personId: 'person-1',
      recordKind: 'real',
      isLiving: true,
      ownerUid: 'owner-1'
    });

    expect(person.visibility).toBe('private');
  });

  test('accepts an unresolved placeholder', () => {
    const person = personSchema.parse({
      personId: 'person-2',
      recordKind: 'placeholder',
      placeholderStatus: 'unresolved',
      isLiving: true
    });

    expect(person.placeholderStatus).toBe('unresolved');
  });

  test('rejects a resolved placeholder', () => {
    expect(() =>
      personSchema.parse({
        personId: 'person-3',
        recordKind: 'placeholder',
        placeholderStatus: 'resolved',
        isLiving: true
      })
    ).toThrow();
  });
});

describe('PoC 2 relationship schema', () => {
  test('accepts directed endpoints and cardinality metadata', () => {
    const relationship = relationshipSchema.parse(relationshipData);

    expect(relationship.fromPersonId).toBe('person-1');
    expect(relationship.toPersonId).toBe('person-2');
  });

  test('rejects inconsistent cardinality bounds', () => {
    expect(() =>
      relationshipSchema.parse({
        ...relationshipData,
        cardinalityRule: { min: 2, max: 1 }
      })
    ).toThrow();
  });
});

describe('PoC 2 evidence schema', () => {
  test('supports primary sources, records, and unconfirmed claims separately', () => {
    expect(
      evidenceSchema.parse({
        kind: 'primary_source',
        evidenceId: 'evidence-1',
        reference: 'synthetic-source-1'
      }).kind
    ).toBe('primary_source');
    expect(
      evidenceSchema.parse({
        kind: 'record',
        evidenceId: 'evidence-2',
        recordReference: 'synthetic-record-1'
      }).kind
    ).toBe('record');
    expect(
      evidenceSchema.parse({
        kind: 'unconfirmed_claim',
        evidenceId: 'evidence-3',
        claim: 'Synthetic unconfirmed claim'
      }).kind
    ).toBe('unconfirmed_claim');
  });

  test('rejects fields from another evidence type', () => {
    expect(() =>
      evidenceSchema.parse({
        kind: 'record',
        evidenceId: 'evidence-4',
        claim: 'Synthetic claim in the wrong evidence type'
      })
    ).toThrow();
  });
});

describe('PoC 2 search projections', () => {
  test('generates normalized prefixes and diacritic variants from synthetic data', () => {
    const [projection] = generateSearchProjections(
      [
        {
          personId: 'person-1',
          displayName: 'Test Person A',
          givenName: 'Šefko',
          familyName: 'Đurić',
          isLiving: true
        }
      ],
      'generation-1',
      'version-1'
    );

    expect(projection.privacyClass).toBe('private');
    expect(projection.normalizedFamilyName).toBe('duric');
    expect(projection.tokens).toEqual(
      expect.arrayContaining(['test', 'person', 'se', 'sefko', 'dur', 'duric', 'đurić'])
    );
  });
});
