const {
  evidenceEventDate,
  evidenceForPersonWithRelationships,
  filterAtlasPeople,
  getAtlasBranches,
  getAtlasGenerations,
  getOldestFamilyPersonWithDate,
  getConfirmedPersonDate,
  getOldestPerson,
  getRelatedPersonIds,
  getSpotlightRelation,
  historicalDate,
  mapAtlasPeople,
  mapAtlasRelationships,
  mediaForEvidence,
  mediaForPerson,
  partitionEvidenceForInspector
} = require('../src/components/atlas/atlasModel');
const {
  ATLAS_NODE_HEIGHT,
  ATLAS_NODE_WIDTH,
  ATLAS_PARTNER_GAP,
  alignAtlasPartners,
  atlasPartnerCenterForPerson,
  atlasPartnerPairForRelationship,
  fallbackAtlasLayout,
  layoutAtlasPeople
} = require('../src/components/atlas/atlasLayout');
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
  expect(placeholder).toMatchObject({ placeholder: true, name: 'Nerešena osoba' });
});

test('keeps unknown living status private without marking the person as living', () => {
  const [person] = mapAtlasPeople([
    { personId: 'person-unknown', displayName: 'Test Unknown', livingStatus: 'unknown', visibility: 'public' }
  ]);
  expect(person).toMatchObject({ living: false, private: true });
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

test('rejects import timestamps and uses only explicit historical event dates', () => {
  expect(historicalDate('2026-12-25T20:55:30.577Z')).toBe('');
  expect(historicalDate('2026-12-25 20:55:30')).toBe('');
  expect(historicalDate('14. 4. 1926.')).toBe('14. 4. 1926.');
  expect(evidenceEventDate({ eventDate: '1926-04-14', createdAt: '2026-12-25T20:55:30.577Z' })).toBe('1926-04-14');
  expect(evidenceEventDate({ recordedAt: '1926-04-14', createdAt: '2026-12-25T20:55:30.577Z' })).toBe('');
  expect(evidenceEventDate({ eventDate: '2026-12-25T20:55:30.577Z' })).toBe('');
});

test('uses historical event dates in media captions instead of import timestamps', () => {
  const [media] = mediaForEvidence([
    {
      evidenceId: 'ev-date',
      recordReference: 'https://example.invalid/record.pdf',
      eventDate: '1926-04-14',
      createdAt: '2026-12-25T20:55:30.577Z'
    }
  ]);
  expect(media.date).toBe('1926-04-14');
  const [withoutHistoricalDate] = mediaForEvidence([
    {
      evidenceId: 'ev-import-only',
      recordReference: 'https://example.invalid/record.pdf',
      createdAt: '2026-12-25T20:55:30.577Z'
    }
  ]);
  expect(withoutHistoricalDate.date).toBe('');
});

test('partitions each evidence record into one inspector carousel entry', () => {
  const partitioned = partitionEvidenceForInspector([
    {
      evidenceId: 'ev-1',
      kind: 'record',
      recordReference: 'https://example.invalid/record.pdf',
      title: 'Synthetic record',
      description: 'Synthetic description'
    },
    { evidenceId: 'ev-1', kind: 'record', recordReference: 'https://example.invalid/duplicate.pdf' },
    { evidenceId: 'ev-2', kind: 'unconfirmed_claim', claim: 'Synthetic claim' }
  ]);
  expect(partitioned.media).toHaveLength(1);
  expect(partitioned.media[0].evidence.evidenceId).toBe('ev-1');
  expect(partitioned.records.map((record) => record.evidenceId)).toEqual(['ev-2']);
});

test('deduplicates evidence linked directly and through a relationship', () => {
  const person = mapAtlasPeople([{ personId: 'p1', displayName: 'Test Person A' }])[0];
  const linkedRelationships = mapAtlasRelationships([
    {
      relationshipId: 'rel-1',
      fromPersonId: 'p1',
      toPersonId: 'p2',
      direction: 'parent_to_child',
      role: 'partner',
      relationshipType: 'marriage'
    }
  ]);
  const linked = evidenceForPersonWithRelationships(
    [
      { evidenceId: 'ev-1', subjectPersonId: 'p1', kind: 'record', recordReference: 'first' },
      { evidenceId: 'ev-1', subjectRelationshipId: 'rel-1', kind: 'record', recordReference: 'second' }
    ],
    person,
    linkedRelationships
  );
  expect(linked).toHaveLength(1);
});

test('aligns partners with a fixed gap and computes their child-line midpoint', () => {
  const couplePeople = mapAtlasPeople([
    { personId: 'p1', displayName: 'Test Parent A' },
    { personId: 'p2', displayName: 'Test Parent B' },
    { personId: 'p3', displayName: 'Test Child' },
    { personId: 'p4', displayName: 'Test Single' }
  ]);
  const coupleRelationships = mapAtlasRelationships([
    {
      relationshipId: 'partner-1',
      fromPersonId: 'p1',
      toPersonId: 'p2',
      direction: 'parent_to_child',
      role: 'partner',
      relationshipType: 'marriage'
    },
    {
      relationshipId: 'parent-1',
      fromPersonId: 'p1',
      toPersonId: 'p3',
      direction: 'parent_to_child',
      role: 'parent',
      relationshipType: 'biological'
    }
  ]);
  const initial = new Map([
    ['p1', { x: 0, y: 0 }],
    ['p2', { x: 600, y: 400 }],
    ['p3', { x: 0, y: 400 }],
    ['p4', { x: 900, y: 0 }]
  ]);
  const aligned = alignAtlasPartners(initial, couplePeople, coupleRelationships);
  const left = aligned.get('p1');
  const right = aligned.get('p2');
  expect(left.y).toBe(right.y);
  expect(right.x - left.x).toBe(ATLAS_NODE_WIDTH + ATLAS_PARTNER_GAP);
  const pair = atlasPartnerPairForRelationship(coupleRelationships[0], aligned);
  expect(pair.leftId).toBe('p1');
  expect(pair.center).toEqual({
    x: (left.x + ATLAS_NODE_WIDTH + right.x) / 2,
    y: left.y + ATLAS_NODE_HEIGHT
  });
  expect(atlasPartnerCenterForPerson('p1', coupleRelationships, aligned)).toEqual(pair.center);
});

test('keeps partners on one row after the ELK layout', async () => {
  const couplePeople = mapAtlasPeople([
    { personId: 'p1', displayName: 'Test Parent A' },
    { personId: 'p2', displayName: 'Test Parent B' },
    { personId: 'p3', displayName: 'Test Child' }
  ]);
  const coupleRelationships = mapAtlasRelationships([
    {
      relationshipId: 'partner-1',
      fromPersonId: 'p1',
      toPersonId: 'p2',
      direction: 'parent_to_child',
      role: 'partner',
      relationshipType: 'marriage'
    },
    {
      relationshipId: 'parent-1',
      fromPersonId: 'p1',
      toPersonId: 'p3',
      direction: 'parent_to_child',
      role: 'parent',
      relationshipType: 'biological'
    }
  ]);
  const layout = await layoutAtlasPeople(couplePeople, coupleRelationships);
  expect(layout.get('p1').y).toBe(layout.get('p2').y);
  expect(Math.abs(layout.get('p2').x - layout.get('p1').x)).toBe(ATLAS_NODE_WIDTH + ATLAS_PARTNER_GAP);
});

test('resolves relativePath media through the authenticated local media endpoint', () => {
  const [person] = mapAtlasPeople([
    { personId: 'person-relative', displayName: 'Test Relative', relativePath: 'archive/photo.jpg' }
  ]);
  const media = mediaForPerson([], person);
  expect(media.map((item) => item.src)).toContain('/api/local-media?file=archive%2Fphoto.jpg');
});

test('ignores import timestamps when selecting a confirmed historical date', () => {
  const [person] = mapAtlasPeople([
    { personId: 'person-date', displayName: 'Test Date', branchScope: 'Mulalić' }
  ]);
  const importOnly = [{
    evidenceId: 'ev-import',
    subjectPersonId: 'person-date',
    kind: 'record',
    createdAt: '2026-12-25T20:55:30.577Z',
    submittedAt: '2026-12-25T20:55:30.577Z'
  }];
  expect(getConfirmedPersonDate(person, importOnly)).toBeNull();
  expect(getConfirmedPersonDate(person, [{
    ...importOnly[0],
    eventDate: '1926-04-14'
  }])?.date).toBe('1926-04-14');
});
