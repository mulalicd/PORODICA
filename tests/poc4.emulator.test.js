const {
  cardinalityToRules,
  personToFirestore,
  projectionInputFromPerson,
  relationshipToFirestore
} = require('../src/lib/mappers');
const { assertScopeOwner } = require('../src/lib/access');

test('maps a living synthetic person to Firestore rules fields', () => {
  const mapped = personToFirestore(
    {
      personId: 'person-1',
      recordKind: 'real',
      placeholderStatus: 'resolved',
      isLiving: true,
      visibility: 'private',
      displayName: 'Test Person A'
    },
    'owner-1'
  );

  expect(mapped).toMatchObject({
    name: 'Test Person A',
    living: true,
    ownerUid: 'owner-1',
    placeholder: false
  });
});

test('maps an unresolved placeholder without inventing a name', () => {
  const mapped = personToFirestore(
    {
      personId: 'person-2',
      recordKind: 'placeholder',
      placeholderStatus: 'unresolved',
      isLiving: true,
      visibility: 'private'
    },
    'owner-1'
  );

  expect(mapped.name).toBe('');
  expect(mapped.placeholder).toBe(true);
  expect(mapped.placeholderStatus).toBe('unresolved');
});

test('maps directed relationship endpoints and cardinality', () => {
  const mapped = relationshipToFirestore({
    relationshipId: 'rel-1',
    fromPersonId: 'person-1',
    toPersonId: 'person-2',
    direction: 'parent_to_child',
    role: 'parent',
    relationshipType: 'biological',
    cardinalityRuleId: 'parent-cardinality-v1',
    cardinalityRule: { min: 1, max: 1 }
  });

  expect(mapped).toMatchObject({
    fromId: 'person-1',
    toId: 'person-2',
    direction: 'parent_to_child',
    cardinality: 'one-to-one'
  });
});

test('maps cardinality variants without changing the schema', () => {
  expect(cardinalityToRules({ min: 1, max: null })).toBe('one-to-many');
  expect(cardinalityToRules({ min: 0, max: null })).toBe('many-to-many');
});

test('maps Firestore person fields to search projection input', () => {
  const input = projectionInputFromPerson({
    personId: 'person-1',
    name: 'Test Person A',
    living: true,
    ownerUid: 'owner-1'
  });

  expect(input).toMatchObject({
    personId: 'person-1',
    displayName: 'Test Person A',
    isLiving: true,
    visibility: 'private'
  });
});

test('allows owner export scope and rejects unauthorized private scope', () => {
  const scope = {
    persons: [
      {
        personId: 'person-1',
        isLiving: true,
        visibility: 'private',
        ownerUid: 'owner-1'
      }
    ],
    relationships: [],
    evidence: [],
    searchProjections: []
  };

  expect(() => assertScopeOwner(scope, 'owner-1')).not.toThrow();
  expect(() => assertScopeOwner(scope, 'other-1')).toThrow('Forbidden');
});

test('does not return undefined fields for an unresolved placeholder', () => {
  const mapped = personToFirestore(
    {
      personId: 'person-3',
      recordKind: 'placeholder',
      placeholderStatus: 'unresolved',
      isLiving: true,
      visibility: 'private',
      displayName: undefined
    },
    'owner-1'
  );
  const containsUndefined = (value) => {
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
  };

  expect(mapped).not.toHaveProperty('displayName');
  expect(mapped.name).toBe('');
  expect(containsUndefined(mapped)).toBe(false);
});
