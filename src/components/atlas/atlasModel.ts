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
  birthPlace: string;
  deathPlace: string;
  branchScope: string;
  generation: number;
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
}

export function atlasText(value: unknown, fallback = ''): string {
  return typeof value === 'string' && value.length > 0 ? value : fallback;
}

export function atlasPersonId(person: AtlasRecord): string {
  return atlasText(person.personId) || atlasText(person.id, 'unknown-person');
}

export function atlasPersonName(person: AtlasRecord): string {
  return (
    atlasText(person.displayName) ||
    atlasText(person.name) ||
    atlasText(person.givenName) ||
    'Unresolved Placeholder'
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
      name: placeholder ? 'Unresolved Placeholder' : atlasPersonName(record),
      record,
      placeholder,
      living: record.living === true || record.isLiving === true,
      private:
        record.visibility === 'private' ||
        record.privacyClass === 'private' ||
        record.living === true ||
        record.isLiving === true,
      birth: atlasText(record.birth) || atlasText(record.birthDate) || atlasText(record.born),
      death: atlasText(record.death) || atlasText(record.deathDate) || atlasText(record.died),
      birthPlace: atlasText(record.birthPlace) || atlasText(record.placeOfBirth),
      deathPlace: atlasText(record.deathPlace) || atlasText(record.placeOfDeath),
      branchScope: atlasText(record.branchScope, 'default'),
      generation: typeof record.generation === 'number' && Number.isFinite(record.generation)
        ? Math.max(0, Math.floor(record.generation))
        : 0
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
      type: atlasText(record.relationshipType, 'relationship'),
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
    'Synthetic evidence'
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
  if (evidence.kind === 'primary_source') return 'Primary source';
  if (evidence.kind === 'record') return 'Record';
  if (evidence.kind === 'unconfirmed_claim') return 'Unconfirmed claim';
  return 'Evidence';
}

export function evidenceForPerson(
  evidence: AtlasRecord[],
  personId: string
): AtlasRecord[] {
  return evidence.filter((item) => atlasText(item.subjectPersonId) === personId);
}

export function evidenceForRelationship(
  evidence: AtlasRecord[],
  relationshipId: string
): AtlasRecord[] {
  return evidence.filter((item) => atlasText(item.subjectRelationshipId) === relationshipId);
}

function mediaUrl(evidence: AtlasRecord): string {
  for (const key of ['mediaUrl', 'fileRef', 'downloadUrl', 'imageUrl', 'documentUrl', 'url']) {
    const value = atlasText(evidence[key]);
    if (/^(https?:\/\/|data:image\/|\/)/i.test(value)) return value;
  }
  const reference = atlasText(evidence.reference);
  return /^(https?:\/\/|data:image\/|\/)/i.test(reference) ? reference : '';
}

function isImageMedia(evidence: AtlasRecord, src: string): boolean {
  const contentType = atlasText(evidence.contentType).toLowerCase();
  return (
    contentType.startsWith('image/') ||
    src.startsWith('data:image/') ||
    /\.(avif|bmp|gif|jpe?g|png|webp)(\?|#|$)/i.test(src)
  );
}

export function mediaForEvidence(evidence: AtlasRecord[]): AtlasMediaItem[] {
  return evidence.flatMap((item, index) => {
    const src = mediaUrl(item);
    if (!src) return [];
    const id = atlasText(item.evidenceId, `evidence-${index}`);
    return [
      {
        id: `${id}-media`,
        src,
        title: evidenceTitle(item),
        date:
          atlasText(item.recordedAt) ||
          atlasText(item.createdAt) ||
          atlasText(item.date) ||
          atlasText(item.submittedAt),
        location: atlasText(item.location) || atlasText(item.place),
        sourceType: evidenceKindLabel(item),
        kind: isImageMedia(item, src) ? ('image' as const) : ('document' as const),
        evidence: item
      }
    ];
  });
}

export function mediaForPerson(
  evidence: AtlasRecord[],
  personId: string
): AtlasMediaItem[] {
  return mediaForEvidence(evidenceForPerson(evidence, personId));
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

export function getOldestPerson(people: AtlasPerson[]): AtlasPerson | null {
  if (people.length === 0) return null;
  const year = (person: AtlasPerson): number => {
    const match = `${person.birth} ${person.death}`.match(/\b(1[5-9]\d{2}|20\d{2})\b/);
    return match ? Number(match[1]) : Number.MAX_SAFE_INTEGER;
  };
  return [...people].sort((a, b) => year(a) - year(b) || a.name.localeCompare(b.name, 'bs'))[0];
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
