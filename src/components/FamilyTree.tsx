'use client';

import { useMemo, useState, type CSSProperties } from 'react';

type TreeRecord = Record<string, unknown>;
type EvidenceFilter = 'all' | 'sourced' | 'unconfirmed';

export interface FamilyTreeProps {
  persons: TreeRecord[];
  relationships: TreeRecord[];
  evidence: TreeRecord[];
}

const sectionGridStyle: CSSProperties = {
  display: 'grid',
  gap: '1.5rem'
};

const controlsStyle: CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  gap: '0.75rem',
  alignItems: 'center',
  justifyContent: 'space-between',
  padding: '0.75rem',
  border: '1px solid #cbd5e1',
  borderRadius: '0.5rem',
  background: '#f8fafc'
};

const searchInputStyle: CSSProperties = {
  flex: '1 1 240px',
  minWidth: '200px',
  padding: '0.45rem 0.65rem',
  border: '1px solid #94a3b8',
  borderRadius: '0.375rem',
  fontSize: '0.9rem',
  background: '#ffffff'
};

const filterGroupStyle: CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  gap: '0.4rem'
};

const filterButtonBase: CSSProperties = {
  padding: '0.4rem 0.7rem',
  borderRadius: '999px',
  border: '1px solid #cbd5e1',
  background: '#ffffff',
  color: '#334155',
  fontSize: '0.8rem',
  fontWeight: 500,
  cursor: 'pointer'
};

const filterButtonActive: CSSProperties = {
  ...filterButtonBase,
  background: '#0f172a',
  borderColor: '#0f172a',
  color: '#ffffff'
};

const generationGroupStyle: CSSProperties = {
  display: 'grid',
  gap: '0.5rem'
};

const generationTitleStyle: CSSProperties = {
  margin: 0,
  fontSize: '0.85rem',
  textTransform: 'uppercase',
  letterSpacing: '0.04em',
  color: '#475569'
};

const listStyle: CSSProperties = {
  listStyle: 'none',
  margin: 0,
  padding: 0,
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))',
  gap: '0.75rem'
};

const relListStyle: CSSProperties = {
  listStyle: 'none',
  margin: 0,
  padding: 0,
  display: 'grid',
  gap: '0.5rem'
};

const cardStyle: CSSProperties = {
  display: 'grid',
  gap: '0.4rem',
  padding: '0.85rem',
  border: '1px solid #cbd5e1',
  borderRadius: '0.5rem',
  background: '#ffffff'
};

const badgeRowStyle: CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  gap: '0.35rem',
  alignItems: 'center'
};

const badgeBase: CSSProperties = {
  display: 'inline-block',
  padding: '0.15rem 0.5rem',
  borderRadius: '999px',
  fontSize: '0.75rem',
  fontWeight: 500,
  lineHeight: 1.2
};

const badgeNeutral: CSSProperties = {
  ...badgeBase,
  background: '#e2e8f0',
  color: '#1e293b'
};

const badgePrivate: CSSProperties = {
  ...badgeBase,
  background: '#dbeafe',
  color: '#1e40af'
};

const badgePlaceholder: CSSProperties = {
  ...badgeBase,
  background: '#fef3c7',
  color: '#92400e'
};

const badgeSourced: CSSProperties = {
  ...badgeBase,
  background: '#dcfce7',
  color: '#166534'
};

const badgeUnconfirmed: CSSProperties = {
  ...badgeBase,
  background: '#ffedd5',
  color: '#9a3412'
};

const metaTextStyle: CSSProperties = {
  fontSize: '0.8rem',
  color: '#64748b'
};

function text(value: unknown, fallback = ''): string {
  return typeof value === 'string' && value.length > 0 ? value : fallback;
}

function normalizeText(value: string): string {
  return value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

function numberOrNull(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function personId(person: TreeRecord): string {
  return text(person.personId, 'unknown-person');
}

function personName(person: TreeRecord): string {
  return text(person.displayName) || text(person.name) || 'Unresolved Placeholder';
}

function relationshipId(relationship: TreeRecord): string {
  return text(relationship.relationshipId, 'unknown-relationship');
}

function fromPerson(relationship: TreeRecord): string {
  return text(relationship.fromPersonId) || text(relationship.fromId) || 'unknown-person';
}

function toPerson(relationship: TreeRecord): string {
  return text(relationship.toPersonId) || text(relationship.toId) || 'unknown-person';
}

function isPlaceholder(person: TreeRecord): boolean {
  return (
    person.recordKind === 'placeholder' ||
    person.placeholder === true ||
    person.placeholderStatus === 'unresolved'
  );
}

function isLiving(person: TreeRecord): boolean {
  return person.living === true || person.isLiving === true;
}

function isPrivate(person: TreeRecord): boolean {
  return (
    isLiving(person) ||
    person.visibility === 'private' ||
    person.privacyClass === 'private'
  );
}

function evidenceForPerson(evidence: TreeRecord[], id: string): TreeRecord[] {
  return evidence.filter(
    (record) =>
      text(record.subjectPersonId) === id || text(record.personId) === id
  );
}

function evidenceForRelationship(
  evidence: TreeRecord[],
  id: string
): TreeRecord[] {
  return evidence.filter(
    (record) =>
      text(record.subjectRelationshipId) === id ||
      text(record.relationshipId) === id
  );
}

function hasSourcedEvidence(records: TreeRecord[]): boolean {
  return records.some(
    (record) =>
      record.kind === 'primary_source' ||
      record.kind === 'record' ||
      record.evidenceType === 'primary_source' ||
      record.evidenceType === 'record'
  );
}

function hasUnconfirmedEvidence(records: TreeRecord[]): boolean {
  return records.some(
    (record) =>
      record.kind === 'unconfirmed_claim' ||
      record.evidenceType === 'unconfirmed_claim'
  );
}

function EvidenceBadges({ records }: { records: TreeRecord[] }) {
  const unconfirmed = records.filter(
    (record) => record.kind === 'unconfirmed_claim' || record.evidenceType === 'unconfirmed_claim'
  ).length;
  const sourced = records.filter(
    (record) =>
      record.kind === 'primary_source' ||
      record.kind === 'record' ||
      record.evidenceType === 'primary_source' ||
      record.evidenceType === 'record'
  ).length;

  return (
    <div style={badgeRowStyle}>
      <span style={badgeNeutral}>{records.length} evidence</span>
      {sourced > 0 && <span style={badgeSourced}>{sourced} source/record</span>}
      {unconfirmed > 0 && (
        <span style={badgeUnconfirmed}>{unconfirmed} unconfirmed</span>
      )}
    </div>
  );
}

function computeGenerations(
  persons: TreeRecord[],
  relationships: TreeRecord[]
): Array<{ level: number; members: TreeRecord[] }> {
  const ids = new Set(persons.map(personId));
  const childrenMap = new Map<string, string[]>();
  const parentCount = new Map<string, number>();

  for (const id of ids) {
    childrenMap.set(id, []);
    parentCount.set(id, 0);
  }

  for (const rel of relationships) {
    const direction = text(rel.direction, 'parent_to_child');
    const from = fromPerson(rel);
    const to = toPerson(rel);
    if (direction === 'parent_to_child' && ids.has(from) && ids.has(to)) {
      childrenMap.get(from)!.push(to);
      parentCount.set(to, (parentCount.get(to) ?? 0) + 1);
    }
  }

  const levels = new Map<string, number>();
  const queue: string[] = [];

  for (const id of ids) {
    if ((parentCount.get(id) ?? 0) === 0) {
      levels.set(id, 0);
      queue.push(id);
    }
  }

  while (queue.length > 0) {
    const current = queue.shift()!;
    const currentLevel = levels.get(current) ?? 0;
    for (const child of childrenMap.get(current) ?? []) {
      const nextLevel = currentLevel + 1;
      if (!levels.has(child) || nextLevel > (levels.get(child) ?? 0)) {
        levels.set(child, nextLevel);
        queue.push(child);
      }
    }
  }

  const groups = new Map<number, TreeRecord[]>();
  for (const person of persons) {
    const id = personId(person);
    const level = levels.get(id) ?? 0;
    if (!groups.has(level)) {
      groups.set(level, []);
    }
    groups.get(level)!.push(person);
  }

  return Array.from(groups.entries())
    .sort(([a], [b]) => a - b)
    .map(([level, members]) => ({
      level,
      members: members.sort((a, b) => {
        const ya = numberOrNull(a.birthYear) ?? 9999;
        const yb = numberOrNull(b.birthYear) ?? 9999;
        return ya !== yb ? ya - yb : personName(a).localeCompare(personName(b));
      })
    }));
}

export default function FamilyTree({
  persons,
  relationships,
  evidence
}: FamilyTreeProps) {
  const [query, setQuery] = useState('');
  const [evidenceFilter, setEvidenceFilter] = useState<EvidenceFilter>('all');

  const names = useMemo(
    () => new Map(persons.map((person) => [personId(person), personName(person)])),
    [persons]
  );

  const normalizedQuery = normalizeText(query.trim());

  const allGenerations = useMemo(
    () => computeGenerations(persons, relationships),
    [persons, relationships]
  );

  const filteredGenerations = useMemo(() => {
    return allGenerations
      .map(({ level, members }) => ({
        level,
        members: members.filter((person) => {
          const id = personId(person);
          const name = personName(person);
          const matchesQuery =
            normalizedQuery.length === 0 ||
            normalizeText(name).includes(normalizedQuery) ||
            normalizeText(id).includes(normalizedQuery);

          if (!matchesQuery) {
            return false;
          }

          if (evidenceFilter === 'all') {
            return true;
          }

          const linked = evidenceForPerson(evidence, id);
          if (evidenceFilter === 'sourced') {
            return hasSourcedEvidence(linked);
          }
          return hasUnconfirmedEvidence(linked);
        })
      }))
      .filter((group) => group.members.length > 0);
  }, [allGenerations, evidence, evidenceFilter, normalizedQuery]);

  const visibleCount = filteredGenerations.reduce(
    (sum, group) => sum + group.members.length,
    0
  );

  return (
    <section aria-label="Synthetic family tree">
      <h2>Family tree</h2>
      <div style={sectionGridStyle}>
        <div style={controlsStyle}>
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search by name or person ID..."
            aria-label="Search persons"
            style={searchInputStyle}
          />
          <div style={filterGroupStyle} role="group" aria-label="Evidence filter">
            <button
              type="button"
              onClick={() => setEvidenceFilter('all')}
              style={evidenceFilter === 'all' ? filterButtonActive : filterButtonBase}
            >
              All ({persons.length})
            </button>
            <button
              type="button"
              onClick={() => setEvidenceFilter('sourced')}
              style={evidenceFilter === 'sourced' ? filterButtonActive : filterButtonBase}
            >
              Primary source
            </button>
            <button
              type="button"
              onClick={() => setEvidenceFilter('unconfirmed')}
              style={evidenceFilter === 'unconfirmed' ? filterButtonActive : filterButtonBase}
            >
              Unconfirmed
            </button>
          </div>
          <span style={metaTextStyle}>
            Showing {visibleCount} of {persons.length} persons
          </span>
        </div>

        <div style={sectionGridStyle}>
          <h3 style={{ margin: 0 }}>Persons by generation</h3>
          {persons.length === 0 ? (
            <p style={{ margin: 0 }}>No synthetic persons.</p>
          ) : filteredGenerations.length === 0 ? (
            <p style={{ margin: 0 }}>No persons match the current search or filter.</p>
          ) : (
            filteredGenerations.map(({ level, members }) => (
              <div key={level} style={generationGroupStyle}>
                <h4 style={generationTitleStyle}>Generation {level + 1}</h4>
                <ul style={listStyle}>
                  {members.map((person) => {
                    const id = personId(person);
                    const placeholder = isPlaceholder(person);
                    const birthYear = numberOrNull(person.birthYear);
                    const linked = evidenceForPerson(evidence, id);
                    return (
                      <li
                        key={id}
                        style={{
                          ...cardStyle,
                          border: placeholder
                            ? '1px dashed #9a6700'
                            : '1px solid #cbd5e1'
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.5rem', alignItems: 'baseline' }}>
                          <strong>{personName(person)}</strong>
                          {birthYear !== null && (
                            <span style={metaTextStyle}>b. {birthYear}</span>
                          )}
                        </div>
                        <span style={metaTextStyle}>ID: {id}</span>
                        <div style={badgeRowStyle}>
                          <span
                            style={
                              placeholder
                                ? badgePlaceholder
                                : isPrivate(person)
                                  ? badgePrivate
                                  : badgeNeutral
                            }
                          >
                            {placeholder
                              ? 'Unresolved placeholder'
                              : isPrivate(person)
                                ? 'Private'
                                : 'Public'}
                          </span>
                          <span style={badgeNeutral}>
                            {isLiving(person) ? 'Living' : 'Deceased'}
                          </span>
                        </div>
                        <EvidenceBadges records={linked} />
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))
          )}
        </div>

        <div style={generationGroupStyle}>
          <h3 style={{ margin: 0 }}>Directed relationships</h3>
          {relationships.length === 0 ? (
            <p style={{ margin: 0 }}>No synthetic relationships.</p>
          ) : (
            <ul style={relListStyle}>
              {relationships.map((relationship) => {
                const id = relationshipId(relationship);
                const fromId = fromPerson(relationship);
                const toId = toPerson(relationship);
                const fromName = names.get(fromId) ?? fromId;
                const toName = names.get(toId) ?? toId;
                const type =
                  text(relationship.relationshipType) ||
                  text(relationship.role) ||
                  'relationship';
                const linked = evidenceForRelationship(evidence, id);
                return (
                  <li key={id} style={cardStyle}>
                    <strong>
                      {fromName} ({fromId}) → {toName} ({toId})
                    </strong>
                    <div style={badgeRowStyle}>
                      <span style={badgeNeutral}>Type: {type}</span>
                    </div>
                    <EvidenceBadges records={linked} />
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
