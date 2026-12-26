export type AtlasRecord = Record<string, unknown>;

export interface AtlasPerson {
  id: string;
  name: string;
  record: AtlasRecord;
  placeholder: boolean;
  living: boolean;
  private: boolean;
  birth: string;
  death: string;
  burialDate: string;
  birthPlace: string;
  deathPlace: string;
  branchScope: string;
  generation: number;
  confidence?: string;
  confidenceLabel?: string;
  burialPlot?: string;
  family?: string;
}

export interface AtlasRelationship {
  id: string;
  fromId: string;
  toId: string;
  type: string;
  role: string;
  direction: string;
  kind: 'parent' | 'partner' | 'related';
  parentId?: string;
  childId?: string;
  record: AtlasRecord;
}

export interface AtlasMediaItem {
  id: string;
  src: string;
  title: string;
  date: string;
  location: string;
  sourceType: string;
  kind: 'image' | 'document';
  evidence: AtlasRecord;
  storagePath?: string;
}

export function atlasText(value: unknown, fallback = ''): string {
  return typeof value === 'string' && value.length > 0 ? value : fallback;
}

export function historicalDate(value: unknown): string {
  if (typeof value === 'number' && Number.isFinite(value) && value >= 1000 && value <= 3000) {
    return String(value);
  }
  if (typeof value !== 'string') return '';
  const date = value.trim();
  if (!date || /^\d{4}-\d{2}-\d{2}(?:T|\s)\d{2}:/i.test(date)) return '';
  return date;
}

export function evidenceEventDate(record: AtlasRecord): string {
  return historicalDate(record.eventDate);
}

export function atlasPersonId(person: AtlasRecord): string {
  return atlasText(person.personId) || atlasText(person.id, 'unknown-person');
}

export function atlasPersonName(person: AtlasRecord): string {
  return (
    atlasText(person.displayName) ||
    atlasText(person.name) ||
    atlasText(person.givenName) ||
    'Nerešena osoba'
  );
}

export function atlasRelationshipId(relationship: AtlasRecord): string {
  return atlasText(relationship.relationshipId) || atlasText(relationship.id, 'unknown-relationship');
}

export function atlasRelationshipFrom(relationship: AtlasRecord): string {
  return atlasText(relationship.fromPersonId) || atlasText(relationship.fromId) || 'unknown-person';
}

export function atlasRelationshipTo(relationship: AtlasRecord): string {
  return atlasText(relationship.toPersonId) || atlasText(relationship.toId) || 'unknown-person';
}

export function mapAtlasPeople(records: AtlasRecord[]): AtlasPerson[] {
  return records.map((record) => {
    const placeholder =
      record.recordKind === 'placeholder' || record.placeholder === true;
    return {
      id: atlasPersonId(record),
      name: placeholder ? 'Nerešena osoba' : atlasPersonName(record),
      record,
      placeholder,
      living: record.living === true || record.isLiving === true,
      private:
        record.livingStatus === 'unknown' ||
        record.visibility === 'private' ||
        record.privacyClass === 'private' ||
        record.living === true ||
        record.isLiving === true,
      birth: atlasText(record.birth) || atlasText(record.birthDate) || atlasText(record.born) || atlasText(record.dateOfBirth) || (typeof record.birthYear === 'number' ? String(record.birthYear) : '') || atlasText(record.roden) || atlasText(record.rođenje),
      death: atlasText(record.death) || atlasText(record.deathDate) || atlasText(record.died),
      burialDate: historicalDate(record.burialDate) || historicalDate(record.burial),
      birthPlace: atlasText(record.birthPlace) || atlasText(record.placeOfBirth),
      deathPlace: atlasText(record.deathPlace) || atlasText(record.placeOfDeath),
      branchScope: atlasText(record.branchScope, 'default'),
      generation: typeof record.generation === 'number' && Number.isFinite(record.generation)
        ? Math.max(0, Math.floor(record.generation))
        : 0,
      confidence: atlasText(record.confidence),
      confidenceLabel: atlasText(record.confidenceLabel),
      burialPlot: atlasText(record.burialPlot) || atlasText(record.cemetery),
      family: atlasText(record.family) || atlasText(record.branchScope)
    };
  });
}

export function mapAtlasRelationships(records: AtlasRecord[]): AtlasRelationship[] {
  return records.map((record) => {
    const fromId = atlasRelationshipFrom(record);
    const toId = atlasRelationshipTo(record);
    const type = atlasText(record.relationshipType).toLowerCase();
    const role = atlasText(record.role).toLowerCase();
    const direction = atlasText(record.direction);
    const partner = /spouse|partner|marriage|supruz|supruž/.test(`${type} ${role}`);
    const parentToChild = direction === 'parent_to_child' || (!direction && role === 'parent');
    const childToParent = direction === 'child_to_parent' || (!direction && role === 'child');
    const kind = partner ? 'partner' : parentToChild || childToParent ? 'parent' : 'related';
    return {
      id: atlasRelationshipId(record),
      fromId,
      toId,
      type: atlasText(record.relationshipType, 'veza'),
      role: atlasText(record.role),
      direction,
      kind,
      parentId: kind === 'parent' ? (childToParent && !parentToChild ? toId : fromId) : undefined,
      childId: kind === 'parent' ? (childToParent && !parentToChild ? fromId : toId) : undefined,
      record
    };
  });
}

export function evidenceTitle(evidence: AtlasRecord): string {
  return (
    atlasText(evidence.title) ||
    atlasText(evidence.reference) ||
    atlasText(evidence.recordReference) ||
    atlasText(evidence.claim) ||
    atlasText(evidence.evidenceId) ||
    'Sintetički dokaz'
  );
}

export function evidenceDescription(evidence: AtlasRecord): string {
  return (
    atlasText(evidence.description) ||
    atlasText(evidence.claim) ||
    atlasText(evidence.reference) ||
    atlasText(evidence.recordReference)
  );
}

export function evidenceKindLabel(evidence: AtlasRecord): string {
  if (evidence.recordType === 'burial_plot') return 'Grobljanska parcela';
  if (evidence.recordType === 'forensic_correction') return 'Forenzička ispravka';
  if (evidence.kind === 'primary_source') return 'Primarni izvor';
  if (evidence.kind === 'record') return 'Dokumentarni zapis';
  if (evidence.kind === 'unconfirmed_claim') return 'Nepotvrđena tvrdnja';
  return 'Dokaz';
}

export function relationshipTypeLabel(value: unknown): string {
  const raw = atlasText(value);
  const labels: Record<string, string> = {
    marriage: 'Brak',
    biological: 'Biološka veza',
    parent: 'Roditelj',
    partner: 'Partner',
    child: 'Dijete',
    relationship: 'Veza'
  };
  return labels[raw.toLowerCase()] ?? (raw || 'veza');
}

export function confidenceBadgeText(value: unknown): string {
  const label = atlasText(value).toLocaleLowerCase('bs');
  if (label.includes('primarni')) return 'PRIMARNI';
  if (label.includes('porodična baza') || label.includes('porodicna baza')) return 'PORODIČNA BAZA';
  if (label.includes('predanj') || label.includes('novinski')) return 'PREDANJE';
  if (label.includes('vanjski')) return 'VANJSKI IZVOR';
  if (label.includes('kandidat') || label.includes('nepotvr')) return 'KANDIDAT';
  if (label.includes('nepoznato')) return 'NEPOZNATO';
  return atlasText(value, 'NEPOZNATO').toUpperCase();
}

function isAtlasPerson(value: AtlasRecord | AtlasPerson): value is AtlasPerson {
  const candidate = value as AtlasPerson;
  return (
    typeof candidate.id === 'string' &&
    typeof candidate.name === 'string' &&
    Boolean(candidate.record) &&
    typeof candidate.record === 'object'
  );
}

function personRecord(person: AtlasRecord | AtlasPerson | string): AtlasRecord {
  if (typeof person === 'string') return { personId: person };
  if (isAtlasPerson(person)) {
    return { ...person.record, personId: atlasText(person.record.personId, person.id) };
  }
  return person as AtlasRecord;
}

function stringValues(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.filter((entry): entry is string => typeof entry === 'string' && entry.length > 0);
  }
  return typeof value === 'string' && value.length > 0 ? [value] : [];
}

export function evidenceForPerson(
  evidence: AtlasRecord[],
  person: AtlasRecord | AtlasPerson | string
): AtlasRecord[] {
  const record = personRecord(person);
  const id = atlasPersonId(record);
  const evidenceIds = new Set(stringValues(record.evidenceIds));
  return evidence.filter((item) => {
    const itemId = atlasText(item.evidenceId) || atlasText(item.id);
    return (
      [item.subjectPersonId, item.personId, item.targetPersonId].some(
        (value) => atlasText(value) === id
      ) ||
      stringValues(item.personIds).includes(id) ||
      (itemId.length > 0 && evidenceIds.has(itemId))
    );
  });
}

export function evidenceForRelationship(
  evidence: AtlasRecord[],
  relationshipId: string
): AtlasRecord[] {
  return evidence.filter((item) => atlasText(item.subjectRelationshipId) === relationshipId);
}

interface MediaSource {
  src: string;
  storagePath?: string;
  imageHint: boolean;
}

const MEDIA_KEYS = [
  'photoUrl',
  'portraitUrl',
  'mediaUrl',
  'fileRef',
  'downloadUrl',
  'imageUrl',
  'documentUrl',
  'recordReference',
  'sourceRef',
  'localPath',
  'sourceFile',
  'relativePath',
  'storagePath',
  'photo',
  'portrait',
  'image',
  'url'
] as const;

function isMediaFile(value: string): boolean {
  const path = value.split(/[?#]/, 1)[0];
  return /\.(avif|bmp|gif|jpe?g|png|webp|pdf|docx?|txt|csv|md)$/i.test(path);
}

function normalizeStoragePath(value: string): string {
  let path = value;
  if (path.startsWith('gs://')) {
    const withoutScheme = path.slice('gs://'.length);
    const slash = withoutScheme.indexOf('/');
    path = slash >= 0 ? withoutScheme.slice(slash + 1) : withoutScheme;
  } else if (path.startsWith('storage://')) {
    path = path.slice('storage://'.length);
  }
  return path.replace(/^\/+/, '');
}

function mediaSources(record: AtlasRecord): MediaSource[] {
  const sources: MediaSource[] = [];
  const seen = new Set<string>();
  const add = (value: unknown, key: string): void => {
    const raw = atlasText(value);
    if (!raw) return;
    const directUrl = /^(https?:\/\/|data:image\/|blob:|\/)/i.test(raw);
    if (!directUrl && (key === 'storagePath' || raw.startsWith('gs://') || raw.startsWith('storage://'))) {
      const storagePath = normalizeStoragePath(raw);
      const src = `storage://${storagePath}`;
      if (storagePath && !seen.has(src)) {
        seen.add(src);
        sources.push({ src, storagePath, imageHint: /photo|portrait|image/i.test(key) });
      }
      return;
    }
    let src = raw;
    if (!directUrl) {
      if (!isMediaFile(raw)) return;
      src = `/api/local-media?file=${encodeURIComponent(raw)}`;
    }
    if (!seen.has(src)) {
      seen.add(src);
      sources.push({ src, imageHint: /photo|portrait|image/i.test(key) });
    }
  };
  for (const key of MEDIA_KEYS) add(record[key], key);
  add(record.reference, 'reference');
  return sources;
}

function isImageMedia(evidence: AtlasRecord, src: string, imageHint: boolean): boolean {
  const contentType = atlasText(evidence.contentType).toLowerCase();
  return (
    imageHint ||
    contentType.startsWith('image/') ||
    src.startsWith('data:image/') ||
    /\.(avif|bmp|gif|jpe?g|png|webp)(\?|#|$)/i.test(src)
  );
}

export function mediaForEvidence(evidence: AtlasRecord[]): AtlasMediaItem[] {
  return evidence.flatMap((item, itemIndex) => {
    const id = atlasText(item.evidenceId) || atlasText(item.id) || `evidence-${itemIndex}`;
    return mediaSources(item).map((source, sourceIndex) => ({
      id: sourceIndex === 0 ? `${id}-media` : `${id}-media-${sourceIndex}`,
      src: source.src,
      ...(source.storagePath ? { storagePath: source.storagePath } : {}),
      title: evidenceTitle(item),
      date:
        historicalDate(item.eventDate) ||
        historicalDate(item.birthDate) ||
        historicalDate(item.marriageDate) ||
        historicalDate(item.deathDate) ||
        historicalDate(item.burialDate) ||
        historicalDate(item.recordedAt) ||
        historicalDate(item.date),
      location: atlasText(item.location) || atlasText(item.place),
      sourceType: evidenceKindLabel(item),
      kind: isImageMedia(item, source.src, source.imageHint) ? ('image' as const) : ('document' as const),
      evidence: item
    }));
  });
}

export function partitionEvidenceForInspector(
  evidence: AtlasRecord[]
): { media: AtlasMediaItem[]; records: AtlasRecord[] } {
  const media: AtlasMediaItem[] = [];
  const records: AtlasRecord[] = [];
  const seen = new Set<string>();
  for (const record of evidence) {
    const key = atlasText(record.evidenceId) || atlasText(record.id) || JSON.stringify(record);
    if (seen.has(key)) continue;
    seen.add(key);
    const recordMedia = mediaForEvidence([record]);
    if (recordMedia.length === 0) {
      records.push(record);
    } else {
      media.push(...recordMedia);
    }
  }
  return { media, records };
}

export function evidenceForPersonWithRelationships(
  evidence: AtlasRecord[],
  person: AtlasRecord | AtlasPerson | string,
  relationships: AtlasRelationship[] = []
): AtlasRecord[] {
  const record = personRecord(person);
  const id = atlasPersonId(record);
  const relationshipIds = new Set(
    relationships
      .filter((relationship) => relationship.fromId === id || relationship.toId === id)
      .map((relationship) => relationship.id)
  );
  const linked = new Map<string, AtlasRecord>();
  for (const item of [
    ...evidenceForPerson(evidence, record),
    ...evidence.filter((item) => {
      const relationshipId = atlasText(item.subjectRelationshipId) || atlasText(item.relationshipId);
      return relationshipId.length > 0 && relationshipIds.has(relationshipId);
    })
  ]) {
    const key = atlasText(item.evidenceId) || atlasText(item.id) || JSON.stringify(item);
    linked.set(key, item);
  }
  return [...linked.values()];
}

export function mediaForPerson(
  evidence: AtlasRecord[],
  person: AtlasRecord | AtlasPerson | string,
  relationships: AtlasRelationship[] = []
): AtlasMediaItem[] {
  const record = personRecord(person);
  const id = atlasPersonId(record);
  const personMedia = mediaForEvidence([record]).map((item, index) => ({
    ...item,
    id: `${id}-person-media-${index}`,
    title: atlasPersonName(record),
    sourceType: 'Person media'
  }));
  const linkedMedia = mediaForEvidence(
    evidenceForPersonWithRelationships(evidence, record, relationships)
  );
  const seen = new Set<string>();
  return [...personMedia, ...linkedMedia].filter((item) => {
    const key = item.storagePath ?? item.src;
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function getRelatedPersonIds(
  personId: string,
  relationships: AtlasRelationship[]
): Set<string> {
  const related = new Set<string>([personId]);
  for (const relationship of relationships) {
    if (relationship.fromId !== personId && relationship.toId !== personId) continue;
    const other =
      relationship.fromId === personId ? relationship.toId : relationship.fromId;
    related.add(other);
  }
  return related;
}

export type AtlasSpotlightRelation = 'focus' | 'parent' | 'partner' | 'child' | 'related' | 'none';

export function getAtlasGenerations(
  people: AtlasPerson[],
  relationships: AtlasRelationship[]
): Map<string, number> {
  const parentByChild = new Map<string, string>();
  for (const relationship of relationships) {
    if (relationship.kind === 'parent' && relationship.parentId && relationship.childId) {
      parentByChild.set(relationship.childId, relationship.parentId);
    }
  }
  const generations = new Map<string, number>();
  function visit(personId: string, generation: number, trail: Set<string>): void {
    if (trail.has(personId) || generations.has(personId)) return;
    generations.set(personId, generation);
    const nextTrail = new Set(trail);
    nextTrail.add(personId);
    for (const relationship of relationships) {
      if (relationship.kind === 'parent' && relationship.parentId === personId && relationship.childId) {
        visit(relationship.childId, generation + 1, nextTrail);
      }
    }
  }
  for (const person of people) {
    if (!parentByChild.has(person.id)) visit(person.id, 0, new Set());
  }
  for (const person of people) visit(person.id, 0, new Set());
  return generations;
}

export function getSpotlightRelation(
  personId: string,
  selectedPersonId: string | null,
  relationships: AtlasRelationship[]
): AtlasSpotlightRelation {
  if (!selectedPersonId) return 'none';
  if (personId === selectedPersonId) return 'focus';
  let relation: AtlasSpotlightRelation = 'none';
  for (const relationship of relationships) {
    if (relationship.fromId !== personId && relationship.toId !== personId) continue;
    if (relationship.fromId !== selectedPersonId && relationship.toId !== selectedPersonId) continue;
    if (relationship.kind === 'partner') return 'partner';
    if (relationship.kind === 'parent') {
      if (relationship.parentId === selectedPersonId && relationship.childId === personId) return 'child';
      if (relationship.childId === selectedPersonId && relationship.parentId === personId) return 'parent';
      relation = 'related';
    } else if (relation === 'none') {
      relation = 'related';
    }
  }
  return relation;
}

export function getAtlasBranches(
  people: AtlasPerson[],
  relationships: AtlasRelationship[]
): Array<{ id: string; label: string; personIds: string[] }> {
  const ids = people.map((person) => person.id);
  const adjacent = new Map<string, Set<string>>(ids.map((id) => [id, new Set<string>()]));
  for (const relationship of relationships) {
    if (!adjacent.has(relationship.fromId) || !adjacent.has(relationship.toId)) continue;
    adjacent.get(relationship.fromId)?.add(relationship.toId);
    adjacent.get(relationship.toId)?.add(relationship.fromId);
  }
  const visited = new Set<string>();
  const branches: Array<{ id: string; label: string; personIds: string[] }> = [];
  for (const id of ids) {
    if (visited.has(id)) continue;
    const queue = [id];
    const personIds: string[] = [];
    visited.add(id);
    while (queue.length > 0) {
      const current = queue.shift() as string;
      personIds.push(current);
      for (const next of adjacent.get(current) ?? []) {
        if (!visited.has(next)) {
          visited.add(next);
          queue.push(next);
        }
      }
    }
    const names = personIds
      .map((personId) => people.find((person) => person.id === personId)?.name ?? personId)
      .sort((a, b) => a.localeCompare(b, 'bs'));
    branches.push({
      id: `branch-${branches.length + 1}`,
      label: names.length === 1 ? names[0] : `${names[0]} grana`,
      personIds
    });
  }
  return branches;
}

interface ConfirmedDate {
  date: string;
  timestamp: number;
}

function parseConfirmedDate(value: unknown): ConfirmedDate | null {
  if (typeof value === 'number' && Number.isFinite(value)) {
    if (value >= 1000 && value <= 3000) {
      return { date: String(value), timestamp: Date.UTC(value, 0, 1) };
    }
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : { date: date.toISOString(), timestamp: date.getTime() };
  }
  if (typeof value !== 'string') return null;
  const date = value.trim();
  if (!date || /(nepoznat|unknown|not known|approx|circa|oko|ca\.|c\.|\?)/i.test(date)) return null;
  const year = date.match(/^(1[0-9]{3}|20\d{2})$/);
  if (year) return { date, timestamp: Date.UTC(Number(year[1]), 0, 1) };
  const timestamp = Date.parse(date);
  if (!Number.isNaN(timestamp)) return { date, timestamp };
  const containedYear = date.match(/\b(1[0-9]{3}|20\d{2})\b/);
  if (!containedYear) return null;
  return { date, timestamp: Date.UTC(Number(containedYear[1]), 0, 1) };
}

function datesFrom(record: AtlasRecord, keys: string[]): ConfirmedDate[] {
  return keys.flatMap((key) => {
    const parsed = parseConfirmedDate(record[key]);
    return parsed ? [parsed] : [];
  });
}

export function getConfirmedPersonDate(
  person: AtlasRecord | AtlasPerson | string,
  evidence: AtlasRecord[] = [],
  relationships: AtlasRelationship[] = []
): ConfirmedDate | null {
  const record = personRecord(person);
  const personDates = datesFrom(record, [
    'birth',
    'birthDate',
    'born',
    'dateOfBirth',
    'birthYear',
    'roden',
    'rođenje'
  ]);
  const evidenceDates = evidenceForPersonWithRelationships(evidence, record, relationships)
    .filter((item) => {
      const kind = atlasText(item.kind || item.evidenceType).toLowerCase();
      return kind !== 'unconfirmed_claim';
    })
    .flatMap((item) => datesFrom(item, [
      'recordedAt',
      'eventDate',
      'date',
      'documentDate',
      'sourceDate',
      'birthDate',
      'birth',
      'born'
    ]));
  return [...personDates, ...evidenceDates].sort((a, b) => a.timestamp - b.timestamp)[0] ?? null;
}

export function getOldestPersonWithDate(
  people: AtlasPerson[],
  evidence: AtlasRecord[] = [],
  relationships: AtlasRelationship[] = []
): { person: AtlasPerson; date: ConfirmedDate } | null {
  return people.flatMap((person) => {
    const date = getConfirmedPersonDate(person, evidence, relationships);
    return date ? [{ person, date }] : [];
  }).sort((a, b) =>
    a.date.timestamp - b.date.timestamp || a.person.name.localeCompare(b.person.name, 'bs')
  )[0] ?? null;
}

export function getOldestPerson(
  people: AtlasPerson[],
  evidence: AtlasRecord[] = [],
  relationships: AtlasRelationship[] = []
): AtlasPerson | null {
  return getOldestPersonWithDate(people, evidence, relationships)?.person ?? null;
}

function isBurgerOrMulalicFamily(person: AtlasPerson): boolean {
  const record = person.record;
  const familyText = normalizeAtlasText([
    record.branchScope,
    record.family,
    record.familyName,
    record.surname,
    record.lastName,
    record.branch,
    record.group,
    person.name
  ].map((value) => atlasText(value)).join(' '));
  return /burger|mulali[cć]/.test(familyText);
}

export function getOldestFamilyPersonWithDate(
  people: AtlasPerson[],
  evidence: AtlasRecord[] = [],
  relationships: AtlasRelationship[] = []
): { person: AtlasPerson; date: ConfirmedDate } | null {
  return getOldestPersonWithDate(people.filter(isBurgerOrMulalicFamily), evidence, relationships);
}

export function getOldestFamilyPerson(
  people: AtlasPerson[],
  evidence: AtlasRecord[] = [],
  relationships: AtlasRelationship[] = []
): AtlasPerson | null {
  return getOldestFamilyPersonWithDate(people, evidence, relationships)?.person ?? null;
}

export function normalizeAtlasText(value: string): string {
  return value
    .toLocaleLowerCase('bs')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

export function filterAtlasPeople(
  people: AtlasPerson[],
  query: string,
  filter: 'all' | 'living' | 'placeholder' | 'private' = 'all'
): AtlasPerson[] {
  const needle = normalizeAtlasText(query.trim());
  return people.filter((person) => {
    if (filter === 'living' && !person.living) return false;
    if (filter === 'placeholder' && !person.placeholder) return false;
    if (filter === 'private' && !person.private) return false;
    if (!needle) return true;
    const haystack = normalizeAtlasText(
      [
        person.name,
        person.id,
        person.birthPlace,
        person.deathPlace,
        atlasText(person.record.place),
        atlasText(person.record.residence)
      ].join(' ')
    );
    return haystack.includes(needle);
  });
}
