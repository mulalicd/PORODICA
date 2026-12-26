const {
  filterAtlasPeople,
  getAtlasBranches,
  getAtlasGenerations,
  getOldestFamilyPersonWithDate,
  getOldestPerson,
  getRelatedPersonIds,
  getSpotlightRelation,
  mapAtlasPeople,
  mapAtlasRelationships,
  mediaForEvidence,
  mediaForPerson
} = require('../src/components/atlas/atlasModel');
const { ATLAS_NODE_WIDTH, fallbackAtlasLayout, layoutAtlasPeople } = require('../src/components/atlas/atlasLayout');
const { getAtlasLayoutProfile, isAtlasDesktop } = require('../src/components/atlas/atlasResponsive');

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
  expect(layout.get('person-2')).toEqual({ x: ATLAS_NODE_WIDTH + 48, y: 0 });
  expect(layout.get('person-3')).toEqual({ x: (ATLAS_NODE_WIDTH + 48) * 2, y: 0 });
});

test('computes an ELK layout for synthetic family relationships', async () => {
  const layout = await layoutAtlasPeople(people, relationships);
  expect(layout.size).toBe(3);
  expect(layout.get('person-1')).toBeDefined();
  expect(layout.get('person-2')).toBeDefined();
  expect(layout.get('person-3')).toBeDefined();
});

test('derives generation and spotlight relation colors from directed relationships', () => {
  const generations = getAtlasGenerations(people, relationships);
  expect(generations.get('person-1')).toBe(0);
  expect(generations.get('person-2')).toBe(1);
  expect(generations.get('person-3')).toBe(2);
  expect(getSpotlightRelation('person-1', 'person-2', relationships)).toBe('parent');
  expect(getSpotlightRelation('person-3', 'person-2', relationships)).toBe('child');
  expect(getSpotlightRelation('person-1', 'person-1', relationships)).toBe('focus');
});

test('covers phone, tablet, laptop, desktop and wide layout breakpoints', () => {
  expect([360, 768, 1280, 1920, 2560].map(getAtlasLayoutProfile)).toEqual([
    'mobile',
    'tablet',
    'laptop',
    'wide',
    'wide'
  ]);
  expect(getAtlasLayoutProfile(1440)).toBe('desktop');
  expect(isAtlasDesktop(1023)).toBe(false);
  expect(isAtlasDesktop(1024)).toBe(true);
  expect(isAtlasDesktop(2560)).toBe(true);
});

test('resolves person photos, personId evidence, evidenceIds, storage paths and relationship media', () => {
  const person = mapAtlasPeople([
    {
      personId: 'p1',
      displayName: 'Test Person A',
      photoUrl: 'https://example.invalid/portrait.jpg',
      evidenceIds: ['ev-2']
    }
  ])[0];
  const linkedRelationships = mapAtlasRelationships([
    {
      relationshipId: 'rel-1',
      fromPersonId: 'p1',
      toPersonId: 'p2',
      direction: 'parent_to_child',
      role: 'parent',
      relationshipType: 'biological'
    }
  ]);
  const media = mediaForPerson(
    [
      { evidenceId: 'ev-1', personId: 'p1', documentUrl: 'https://example.invalid/record.pdf' },
      {
        evidenceId: 'ev-2',
        recordReference: 'Synthetic record',
        storagePath: 'submissions/test/photo.jpg',
        contentType: 'image/jpeg'
      },
      { evidenceId: 'ev-3', subjectRelationshipId: 'rel-1', mediaUrl: 'https://example.invalid/relation.png' }
    ],
    person,
    linkedRelationships
  );
  expect(media.map((item) => item.src)).toEqual(expect.arrayContaining([
    'https://example.invalid/portrait.jpg',
    'https://example.invalid/record.pdf',
    'storage://submissions/test/photo.jpg',
    'https://example.invalid/relation.png'
  ]));
  expect(media.find((item) => item.storagePath === 'submissions/test/photo.jpg')?.kind).toBe('image');
});

test('selects only confirmed Burger and Mulalić dates and never falls back to an unknown person', () => {
  const people = mapAtlasPeople([
    { personId: 'ada', displayName: 'Ada Bešlagić', birth: '1800' },
    { personId: 'mulalic', displayName: 'Mulalić Member', branchScope: 'Mulalić' },
    { personId: 'burger', displayName: 'Burger Member', branchScope: 'Burger', birth: '1870' },
    { personId: 'unknown', displayName: 'Unknown Person' }
  ]);
  const evidence = [
    { evidenceId: 'ev-1', subjectPersonId: 'mulalic', kind: 'record', recordedAt: '1880-05-10' }
  ];
  const oldest = getOldestFamilyPersonWithDate(people, evidence);
  expect(oldest?.person.id).toBe('burger');
  expect(getOldestPerson([people[3]], evidence)).toBeNull();
  expect(getOldestFamilyPersonWithDate([people[0]], evidence)).toBeNull();
});
