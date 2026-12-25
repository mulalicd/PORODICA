const {
  filterAtlasPeople,
  getAtlasBranches,
  getRelatedPersonIds,
  mapAtlasPeople,
  mapAtlasRelationships,
  mediaForEvidence
} = require('../src/components/atlas/atlasModel');
const { fallbackAtlasLayout, layoutAtlasPeople } = require('../src/components/atlas/atlasLayout');

const people = mapAtlasPeople([
  {
    personId: 'person-1',
    displayName: 'Test Person A',
    isLiving: false,
    visibility: 'public',
    birth: '1900',
    birthPlace: 'Testgrad'
  },
  {
    personId: 'person-2',
    displayName: 'Test Person B',
    isLiving: true,
    visibility: 'private'
  },
  {
    personId: 'person-3',
    recordKind: 'placeholder',
    placeholderStatus: 'unresolved',
    isLiving: true
  }
]);

const relationships = mapAtlasRelationships([
  {
    relationshipId: 'rel-1',
    fromPersonId: 'person-1',
    toPersonId: 'person-2',
    direction: 'parent_to_child',
    role: 'parent',
    relationshipType: 'biological'
  },
  {
    relationshipId: 'rel-2',
    fromPersonId: 'person-2',
    toPersonId: 'person-3',
    direction: 'parent_to_child',
    role: 'parent',
    relationshipType: 'biological'
  }
]);

test('maps unresolved placeholders without inventing an identity', () => {
  const placeholder = people.find((person) => person.id === 'person-3');
  expect(placeholder).toMatchObject({ placeholder: true, name: 'Unresolved Placeholder' });
});

test('keeps directed parent and child endpoints', () => {
  expect(relationships[0]).toMatchObject({
    kind: 'parent',
    parentId: 'person-1',
    childId: 'person-2'
  });
});

test('groups connected family branches and related people', () => {
  const branches = getAtlasBranches(people, relationships);
  expect(branches).toHaveLength(1);
  expect(branches[0].personIds).toEqual(expect.arrayContaining(['person-1', 'person-2', 'person-3']));
  expect(getRelatedPersonIds('person-2', relationships)).toEqual(
    new Set(['person-1', 'person-2', 'person-3'])
  );
});

test('filters synthetic people by place and privacy state', () => {
  expect(filterAtlasPeople(people, 'testgrad')).toHaveLength(1);
  expect(filterAtlasPeople(people, '', 'private')).toHaveLength(2);
  expect(filterAtlasPeople(people, '', 'placeholder')).toHaveLength(1);
});

test('classifies synthetic image and document evidence without changing records', () => {
  const evidence = [
    {
      evidenceId: 'evidence-1',
      kind: 'primary_source',
      reference: 'https://example.invalid/scan.png',
      subjectPersonId: 'person-1'
    },
    {
      evidenceId: 'evidence-2',
      kind: 'record',
      recordReference: 'Synthetic record',
      fileRef: 'https://example.invalid/record.pdf',
      subjectPersonId: 'person-1'
    }
  ];
  const media = mediaForEvidence(evidence);
  expect(media.map((item) => item.kind)).toEqual(['image', 'document']);
  expect(evidence[1].recordReference).toBe('Synthetic record');
});

test('provides deterministic fallback positions for synthetic nodes', () => {
  const layout = fallbackAtlasLayout(people);
  expect(layout.get('person-1')).toEqual({ x: 0, y: 0 });
  expect(layout.get('person-2')).toEqual({ x: 296, y: 0 });
  expect(layout.get('person-3')).toEqual({ x: 592, y: 0 });
});

test('computes an ELK layout for synthetic family relationships', async () => {
  const layout = await layoutAtlasPeople(people, relationships);
  expect(layout.size).toBe(3);
  expect(layout.get('person-1')).toBeDefined();
  expect(layout.get('person-2')).toBeDefined();
  expect(layout.get('person-3')).toBeDefined();
});
