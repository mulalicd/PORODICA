const {
  CONFIDENCE_OPTIONS,
  diffKnowledgeBase,
  parseKnowledgeBase
} = require('../src/lib/knowledgeBase');

const markdown = `
## 2. VERIFICIRANE FORENZIČKE ISPRAVKE
1. **Test ispravka (\`test-scan.png\`):** [PRIMARNI DOKUMENT] Test correction.

## 3. KOMPLETAN REGISTAR PORODICA I BRAKOVA
| ID | Suprug | Supruga | Datum i mjesto braka | Status | Djeca |
|---|---|---|---|---|---|
| **\`@F1@\`** | Test Parent (\`@I1@\`) | Test Partner (\`@I2@\`) | \`2000.\`, Testgrad | U braku | Test Child, Second Child (\`@I3@\`) |
| **\`@F2@\`** | Test Parent (\`@I1@\`) | *(nepoznat)* | — | — | — |

## 4. KOMPLETNA BAZA SVIH OSOBA
### A. Test family
- **Test Parent (\`@I1@\`):** rođ. \`1. 1. 1950.\`; † \`2. 2. 2020.\` [PRIMARNI DOKUMENT]
- **Test Partner (\`@I2@\`):** rođ. \`3. 3. 1951.\`; † \`4. 4. 2021.\` [PORODIČNA BAZA / SVJEDOČANSTVO]

## 5. GROBLJANSKE PARCELA I FAJLOVI
### A. Verificirane grobljanske parcele
- **Testgrad — Bare, Polje \`K6\`, Red \`07\`, Broj \`58\`:** **Test Parent**
### B. Dokumenti
### C. Fotografije
- \`TEST\\Test_Photo.png\`
### D. Isključeni fajlovi
- \`090623_programi_kultura.xls\`
`;

test('parses Markdown sections, confidence labels, dates and burial plots', () => {
  const parsed = parseKnowledgeBase(markdown);
  const parent = parsed.persons.find((person) => person.displayName === 'Test Parent');
  expect(parent).toMatchObject({
    birth: '1. 1. 1950.',
    death: '2. 2. 2020.',
    confidence: 'primary',
    confidenceLabel: '[PRIMARNI DOKUMENT]'
  });
  expect(parsed.persons.find((person) => person.displayName === 'Test Partner').confidence).toBe('family');
  expect(parsed.burialPlots).toHaveLength(1);
  expect(parsed.burialPlots[0]).toMatchObject({ burialPlot: 'Bare K6-07-58' });
  expect(parsed.evidence.some((record) => record.recordType === 'forensic_correction')).toBe(true);
});

test('keeps named children and resolves explicit person aliases', () => {
  const parsed = parseKnowledgeBase(markdown);
  const personIds = new Set(parsed.persons.map((person) => person.personId));
  const marriage = parsed.relationships.find((relationship) => relationship.relationshipId === 'F1');
  expect(marriage.childrenIds).toHaveLength(2);
  expect(parsed.relationships.filter((relationship) => relationship.relationshipId.startsWith('F1-child-'))).toHaveLength(2);
  expect(parsed.relationships.every((relationship) => personIds.has(relationship.fromPersonId) && personIds.has(relationship.toPersonId))).toBe(true);
  expect(parsed.persons.some((person) => person.personId === 'I3')).toBe(true);
});

test('uses unresolved placeholders for unknown partners', () => {
  const parsed = parseKnowledgeBase(markdown);
  const placeholder = parsed.persons.find((person) => person.recordKind === 'placeholder');
  expect(placeholder).toMatchObject({ placeholderStatus: 'unresolved', visibility: 'private' });
});

test('excludes non-family files from evidence and reports them', () => {
  const parsed = parseKnowledgeBase(markdown);
  expect(parsed.excludedFiles).toContain('090623_programi_kultura.xls');
  expect(parsed.evidence.some((record) => JSON.stringify(record).includes('090623_programi_kultura'))).toBe(false);
  expect(parsed.warnings.length).toBeGreaterThan(0);
});

test('generates stable unique IDs for JSON records without IDs', () => {
  const input = JSON.stringify({ persons: [{ displayName: 'Test A' }, { displayName: 'Test B' }] });
  const first = parseKnowledgeBase(input);
  const second = parseKnowledgeBase(input);
  expect(first.persons).toHaveLength(2);
  expect(new Set(first.persons.map((person) => person.personId)).size).toBe(2);
  expect(first).toEqual(second);
});

test('clears living flags when a JSON person has an unknown living status', () => {
  const parsed = parseKnowledgeBase(JSON.stringify({
    persons: [{
      personId: 'I15',
      displayName: 'Test Unknown',
      livingStatus: 'unknown',
      isLiving: true,
      living: true
    }]
  }));
  expect(parsed.persons[0].livingStatus).toBe('unknown');
  expect(parsed.persons[0].isLiving).toBeUndefined();
  expect(parsed.persons[0].living).toBeUndefined();
});

test('diff distinguishes create, update and unchanged records', () => {
  const parsed = parseKnowledgeBase(markdown);
  const existing = {
    persons: parsed.persons.map((person) => ({ ...person })),
    relationships: [],
    evidence: []
  };
  const unchanged = diffKnowledgeBase(parsed, existing);
  expect(unchanged.persons.every((change) => change.action === 'unchanged')).toBe(true);
  existing.persons[0].displayName = 'Changed Test Name';
  const changed = diffKnowledgeBase(parsed, existing);
  expect(changed.persons.some((change) => change.action === 'update')).toBe(true);
  const created = diffKnowledgeBase(parsed, { persons: [], relationships: [], evidence: [] });
  expect(created.persons.every((change) => change.action === 'create')).toBe(true);
});

test('exposes all six confidence options and rejects empty input', () => {
  expect(CONFIDENCE_OPTIONS).toHaveLength(6);
  expect(() => parseKnowledgeBase('  ')).toThrow('Fajl je prazan.');
});

test('preserves full names, source aliases, unknown living status and marriage fields', () => {
  const input = `
## 3. KOMPLETAN REGISTAR PORODICA I BRAKOVA
| ID | Suprug | Supruga | Datum i mjesto braka | Status | Djeca |
|---|---|---|---|---|---|
| **\`@F1@\`** | Alias Person (\`@I20@\`) | Maria (Marija) Bürger (\`@I15@\`) | \`2000.\`, Testgrad | U braku | — |

## 4. KOMPLETNA BAZA SVIH OSOBA
### A. Test family
- **Alias Person:** rođ. \`1. 1. 1950.\`
- **Maria (Marija) Bürger (\`@I15@\`):** rođ. \`6. 3. 1855.\`; smrt nepoznata.
- **Marija:** rođ. \`2. 2. 1951.\`
`;
  const parsed = parseKnowledgeBase(input);
  const maria = parsed.persons.find((person) => person.personId === 'I15');
  expect(maria.displayName).toBe('Maria (Marija) Bürger');
  expect(maria.alternativeNames).toContain('Marija');
  expect(maria.livingStatus).toBe('unknown');
  expect(maria.isLiving).toBeUndefined();
  expect(maria.living).toBeUndefined();
  expect(maria.death).toBeUndefined();
  expect(parsed.persons.some((person) => person.personId !== 'I15' && person.displayName === 'Marija')).toBe(true);
  const sourceAliases = parsed.persons.flatMap((person) => [
    ...(person.sourceIds ?? []),
    ...(person.aliases ?? [])
  ]);
  expect(sourceAliases).toContain('I20');
  const marriage = parsed.relationships.find((relationship) => relationship.relationshipId === 'F1');
  expect(marriage.marriageDate).toBe('2000');
  expect(marriage.marriagePlace).toBe('Testgrad');
  expect(marriage.marriageDate).not.toBe(marriage.marriagePlace);
});
