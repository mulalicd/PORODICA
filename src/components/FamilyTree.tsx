'use client';

import { useEffect, useMemo, useState, type CSSProperties } from 'react';

type TreeRecord = Record<string, unknown>;
type EvidenceFilter = 'all' | 'sourced' | 'unconfirmed';
type ViewMode = 'graph' | 'cards';
type PrivacyFilter = 'all' | 'private' | 'public';
type StatusFilter = 'all' | 'living' | 'deceased';

interface MediaItem {
  relativePath: string;
  fileName: string;
  category: string;
  extension: string;
  sizeBytes: number;
}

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
  border: '1px solid #E6E0D6',
  borderRadius: '0.75rem',
  background: '#F8F5F0'
};

const searchInputStyle: CSSProperties = {
  flex: '1 1 240px',
  minWidth: '200px',
  padding: '0.45rem 0.65rem',
  border: '1px solid #E6E0D6',
  borderRadius: '0.5rem',
  fontSize: '0.9rem',
  background: '#FCFBF9'
};

const filterGroupStyle: CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  gap: '0.4rem'
};

const filterButtonBase: CSSProperties = {
  padding: '0.4rem 0.7rem',
  borderRadius: '999px',
  border: '1px solid #E6E0D6',
  background: '#FCFBF9',
  color: '#5C5852',
  fontSize: '0.8rem',
  fontWeight: 500,
  cursor: 'pointer'
};

const filterButtonActive: CSSProperties = {
  ...filterButtonBase,
  background: '#2C4035',
  borderColor: '#2C4035',
  color: '#FCFBF9'
};

const graphWrapperStyle: CSSProperties = {
  overflowX: 'auto',
  border: '1px solid #E6E0D6',
  borderRadius: '0.75rem',
  background: '#F8F5F0',
  padding: '1rem'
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
  color: '#5C5852'
};

const listStyle: CSSProperties = {
  listStyle: 'none',
  margin: 0,
  padding: 0,
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fill, minmax(min(260px, 100%), 1fr))',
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
  border: '1px solid #E6E0D6',
  borderRadius: '0.75rem',
  background: '#FCFBF9'
};

const clickableCardStyle: CSSProperties = {
  ...cardStyle,
  cursor: 'pointer',
  textAlign: 'left',
  width: '100%'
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
  background: '#EEEAE3',
  color: '#1C1B18'
};

const badgePrivate: CSSProperties = {
  ...badgeBase,
  background: '#E7EEE8',
  color: '#2C4035'
};

const badgePlaceholder: CSSProperties = {
  ...badgeBase,
  background: '#F1E8DC',
  color: '#8F6F47'
};

const badgeSourced: CSSProperties = {
  ...badgeBase,
  background: '#E7EEE8',
  color: '#2C4035'
};

const badgeUnconfirmed: CSSProperties = {
  ...badgeBase,
  background: '#F1E8DC',
  color: '#8F6F47'
};

const metaTextStyle: CSSProperties = {
  fontSize: '0.8rem',
  color: '#5C5852'
};

const backdropStyle: CSSProperties = {
  position: 'fixed',
  inset: 0,
  background: 'rgba(28, 27, 24, 0.45)',
  display: 'flex',
  justifyContent: 'flex-end',
  zIndex: 50
};

const drawerStyle: CSSProperties = {
  width: 'min(480px, 100vw)',
  height: '100vh',
  overflowY: 'auto',
  background: '#FCFBF9',
  padding: '1.25rem',
  boxShadow: '-8px 0 24px rgba(28, 27, 24, 0.18)',
  display: 'grid',
  gap: '1rem',
  alignContent: 'start'
};

const linkButtonStyle: CSSProperties = {
  background: 'none',
  border: 'none',
  padding: 0,
  color: '#8F6F47',
  textDecoration: 'underline',
  cursor: 'pointer',
  font: 'inherit',
  textAlign: 'left'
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

function relationshipTypeLabel(relationship: TreeRecord): string {
  const type = text(relationship.relationshipType) || text(relationship.role) || 'relationship';
  const direction = text(relationship.direction);
  if (direction === 'parent_to_child') {
    return `Parent → child · ${type}`;
  }
  if (direction === 'child_to_parent') {
    return `Child → parent · ${type}`;
  }
  return type;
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
      <span style={badgeNeutral}>Acta non verba · {records.length}</span>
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

function SvgGenerationGraph({
  generations,
  relationships,
  selectedPersonId,
  onSelectPerson
}: {
  generations: Array<{ level: number; members: TreeRecord[] }>;
  relationships: TreeRecord[];
  selectedPersonId: string | null;
  onSelectPerson: (id: string) => void;
}) {
  const nodeWidth = 176;
  const nodeHeight = 52;
  const colGap = 18;
  const rowGap = 64;
  const padX = 24;
  const padY = 28;

  const { positions, width, height } = useMemo(() => {
    const map = new Map<string, { x: number; y: number; person: TreeRecord }>();
    const maxCols = Math.max(1, ...generations.map((g) => g.members.length));
    const totalWidth = Math.max(680, padX * 2 + maxCols * nodeWidth + (maxCols - 1) * colGap);

    generations.forEach((gen, rowIdx) => {
      const rowWidth = gen.members.length * nodeWidth + (gen.members.length - 1) * colGap;
      const startX = (totalWidth - rowWidth) / 2;
      const y = padY + rowIdx * (nodeHeight + rowGap);

      gen.members.forEach((person, colIdx) => {
        const id = personId(person);
        const x = startX + colIdx * (nodeWidth + colGap);
        map.set(id, { x, y, person });
      });
    });

    const totalHeight = Math.max(
      180,
      padY * 2 + generations.length * nodeHeight + Math.max(0, generations.length - 1) * rowGap
    );

    return { positions: map, width: totalWidth, height: totalHeight };
  }, [generations]);

  const edges = useMemo(() => {
    return relationships
      .filter((rel) => text(rel.direction, 'parent_to_child') === 'parent_to_child')
      .map((rel) => {
        const fromPos = positions.get(fromPerson(rel));
        const toPos = positions.get(toPerson(rel));
        if (!fromPos || !toPos) return null;
        return {
          id: relationshipId(rel),
          x1: fromPos.x + nodeWidth / 2,
          y1: fromPos.y + nodeHeight,
          x2: toPos.x + nodeWidth / 2,
          y2: toPos.y
        };
      })
      .filter((e): e is { id: string; x1: number; y1: number; x2: number; y2: number } => e !== null);
  }, [relationships, positions]);

  return (
    <div style={graphWrapperStyle}>
      <svg width={width} height={height} role="img" aria-label="SVG family tree by generation">
        {edges.map((edge) => {
          const midY = (edge.y1 + edge.y2) / 2;
          return (
            <path
              key={edge.id}
              d={`M ${edge.x1} ${edge.y1} C ${edge.x1} ${midY}, ${edge.x2} ${midY}, ${edge.x2} ${edge.y2}`}
              fill="none"
              stroke="#8F6F47"
              strokeWidth="1.5"
            />
          );
        })}

        {Array.from(positions.entries()).map(([id, { x, y, person }]) => {
          const placeholder = isPlaceholder(person);
          const isSelected = selectedPersonId === id;
          const birthYear = numberOrNull(person.birthYear);
          const rawName = personName(person);
          const label = rawName.length > 22 ? `${rawName.slice(0, 21)}…` : rawName;

          return (
            <g
              key={id}
              onClick={() => onSelectPerson(id)}
              style={{ cursor: 'pointer' }}
            >
              <rect
                x={x}
                y={y}
                width={nodeWidth}
                height={nodeHeight}
                rx={12}
                fill={placeholder ? '#F1E8DC' : isSelected ? '#E7EEE8' : '#FCFBF9'}
                stroke={isSelected ? '#2C4035' : placeholder ? '#8F6F47' : '#5C5852'}
                strokeWidth={isSelected ? 2.5 : 1.25}
                strokeDasharray={placeholder ? '4 3' : undefined}
              />
              <text
                x={x + nodeWidth / 2}
                y={y + 22}
                textAnchor="middle"
                fontFamily="var(--roots-font-serif)"
                fontSize="12"
                fontWeight="600"
                fill="#1C1B18"
              >
                {label}
              </text>
              <text
                x={x + nodeWidth / 2}
                y={y + 39}
                textAnchor="middle"
                fontFamily="var(--roots-font-sans)"
                fontSize="10"
                fill="#5C5852"
              >
                {birthYear !== null ? `b. ${birthYear}` : placeholder ? 'placeholder' : id}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export default function FamilyTree({
  persons,
  relationships,
  evidence
}: FamilyTreeProps) {
  const [query, setQuery] = useState('');
  const [privacyFilter, setPrivacyFilter] = useState<PrivacyFilter>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [evidenceFilter, setEvidenceFilter] = useState<EvidenceFilter>('all');
  const [viewMode, setViewMode] = useState<ViewMode>('graph');
  const [selectedPersonId, setSelectedPersonId] = useState<string | null>(null);
  const [mediaItems, setMediaItems] = useState<MediaItem[]>([]);

  useEffect(() => {
    if (!selectedPersonId) {
      setMediaItems([]);
      return;
    }
    let active = true;
    fetch(`/api/local-media?personId=${encodeURIComponent(selectedPersonId)}`)
      .then((res) => (res.ok ? res.json() : { items: [] }))
      .then((data) => {
        if (active) setMediaItems(Array.isArray(data.items) ? data.items : []);
      })
      .catch(() => {
        if (active) setMediaItems([]);
      });
    return () => {
      active = false;
    };
  }, [selectedPersonId]);

  const personsById = useMemo(
    () => new Map(persons.map((person) => [personId(person), person])),
    [persons]
  );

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
          const matchesPrivacy =
            privacyFilter === 'all' ||
            (privacyFilter === 'private' ? isPrivate(person) : !isPrivate(person));
          const matchesStatus =
            statusFilter === 'all' ||
            (statusFilter === 'living' ? isLiving(person) : !isLiving(person));

          if (!matchesQuery || !matchesPrivacy || !matchesStatus) {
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
  }, [allGenerations, evidence, evidenceFilter, normalizedQuery, privacyFilter, statusFilter]);

  const filteredRelationships = useMemo(() => {
    return relationships.filter((rel) => {
      const id = relationshipId(rel);
      const fromId = fromPerson(rel);
      const toId = toPerson(rel);
      const fromName = names.get(fromId) ?? fromId;
      const toName = names.get(toId) ?? toId;

      const matchesQuery =
        normalizedQuery.length === 0 ||
        normalizeText(id).includes(normalizedQuery) ||
        normalizeText(fromId).includes(normalizedQuery) ||
        normalizeText(toId).includes(normalizedQuery) ||
        normalizeText(fromName).includes(normalizedQuery) ||
        normalizeText(toName).includes(normalizedQuery);

      if (!matchesQuery) {
        return false;
      }

      if (evidenceFilter === 'all') {
        return true;
      }

      const linked = evidenceForRelationship(evidence, id);
      if (evidenceFilter === 'sourced') {
        return hasSourcedEvidence(linked);
      }
      return hasUnconfirmedEvidence(linked);
    });
  }, [relationships, names, evidence, evidenceFilter, normalizedQuery]);

  const visibleCount = filteredGenerations.reduce(
    (sum, group) => sum + group.members.length,
    0
  );

  const selectedPerson = selectedPersonId ? personsById.get(selectedPersonId) ?? null : null;
  const selectedEvidence = selectedPersonId ? evidenceForPerson(evidence, selectedPersonId) : [];
  const selectedRelationships = selectedPersonId
    ? relationships.filter(
        (rel) => fromPerson(rel) === selectedPersonId || toPerson(rel) === selectedPersonId
      )
    : [];

  return (
    <section aria-label="Synthetic family tree">
      <h2>Family tree</h2>
      <div style={sectionGridStyle}>
        <div className="roots-filter-bar" style={controlsStyle}>
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search by name, person ID, or relationship ID..."
            aria-label="Search persons and relationships"
            style={searchInputStyle}
          />
          <label className="roots-filter-select">
            <span className="roots-filter-label">Privacy</span>
            <select
              aria-label="Filter persons by privacy"
              value={privacyFilter}
              onChange={(event) => setPrivacyFilter(event.target.value as PrivacyFilter)}
            >
              <option value="all">All privacy</option>
              <option value="private">Private</option>
              <option value="public">Public</option>
            </select>
          </label>
          <label className="roots-filter-select">
            <span className="roots-filter-label">Status</span>
            <select
              aria-label="Filter persons by life status"
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value as StatusFilter)}
            >
              <option value="all">All statuses</option>
              <option value="living">Living</option>
              <option value="deceased">Deceased</option>
            </select>
          </label>
          <div style={filterGroupStyle} role="group" aria-label="View mode">
            <button
              type="button"
              onClick={() => setViewMode('graph')}
              style={viewMode === 'graph' ? filterButtonActive : filterButtonBase}
            >
              SVG Graph
            </button>
            <button
              type="button"
              onClick={() => setViewMode('cards')}
              style={viewMode === 'cards' ? filterButtonActive : filterButtonBase}
            >
              Cards
            </button>
          </div>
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
            Showing {visibleCount}/{persons.length} persons · {filteredRelationships.length}/{relationships.length} relationships
          </span>
        </div>

        <div style={sectionGridStyle}>
          <h3 style={{ margin: 0 }}>Persons by generation</h3>
          {persons.length === 0 ? (
            <p className="roots-empty">No synthetic persons.</p>
          ) : filteredGenerations.length === 0 ? (
            <p className="roots-empty">No persons match the current search or filter.</p>
          ) : viewMode === 'graph' ? (
            <SvgGenerationGraph
              generations={filteredGenerations}
              relationships={relationships}
              selectedPersonId={selectedPersonId}
              onSelectPerson={setSelectedPersonId}
            />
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
                      <li key={id}>
                        <button
                          type="button"
                          onClick={() => setSelectedPersonId(id)}
                          style={{
                            ...clickableCardStyle,
                            border: placeholder
                              ? '1px dashed #8F6F47'
                              : selectedPersonId === id
                                ? '2px solid #2C4035'
                                : '1px solid #E6E0D6'
                          }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.5rem', alignItems: 'baseline', width: '100%' }}>
                            <strong className="roots-person-name">{personName(person)}</strong>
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
                        </button>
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
            <p className="roots-empty">No synthetic relationships.</p>
          ) : filteredRelationships.length === 0 ? (
            <p className="roots-empty">No relationships match the current search or filter.</p>
          ) : (
            <ul style={relListStyle}>
              {filteredRelationships.map((relationship) => {
                const id = relationshipId(relationship);
                const fromId = fromPerson(relationship);
                const toId = toPerson(relationship);
                const fromName = names.get(fromId) ?? fromId;
                const toName = names.get(toId) ?? toId;
                const type = relationshipTypeLabel(relationship);
                const linked = evidenceForRelationship(evidence, id);
                return (
                  <li key={id} style={cardStyle}>
                    <strong>
                      <button
                        type="button"
                        onClick={() => setSelectedPersonId(fromId)}
                        className="roots-person-link" style={linkButtonStyle}
                      >
                        {fromName}
                      </button>{' '}
                      ({fromId}) →{' '}
                      <button
                        type="button"
                        onClick={() => setSelectedPersonId(toId)}
                        className="roots-person-link" style={linkButtonStyle}
                      >
                        {toName}
                      </button>{' '}
                      ({toId})
                    </strong>
                    <div style={badgeRowStyle}>
                      <span style={badgeNeutral}>Type: {type}</span>
                      <span style={metaTextStyle}>ID: {id}</span>
                    </div>
                    <EvidenceBadges records={linked} />
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>

      {selectedPerson && selectedPersonId && (
        <div
          style={backdropStyle}
          role="dialog"
          aria-modal="true"
          aria-label={`Details for ${personName(selectedPerson)}`}
          onClick={() => setSelectedPersonId(null)}
        >
          <div style={drawerStyle} onClick={(event) => event.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start', gap: '0.75rem' }}>
              <div>
                <h3 style={{ margin: 0 }}>{personName(selectedPerson)}</h3>
                <span style={metaTextStyle}>ID: {selectedPersonId}</span>
              </div>
              <button
                type="button"
                onClick={() => setSelectedPersonId(null)}
                style={filterButtonBase}
              >
                Close
              </button>
            </div>

            <div style={badgeRowStyle}>
              {numberOrNull(selectedPerson.birthYear) !== null && (
                <span style={badgeNeutral}>b. {numberOrNull(selectedPerson.birthYear)}</span>
              )}
              <span
                style={
                  isPlaceholder(selectedPerson)
                    ? badgePlaceholder
                    : isPrivate(selectedPerson)
                      ? badgePrivate
                      : badgeNeutral
                }
              >
                {isPlaceholder(selectedPerson)
                  ? 'Unresolved placeholder'
                  : isPrivate(selectedPerson)
                    ? 'Private'
                    : 'Public'}
              </span>
              <span style={badgeNeutral}>
                {isLiving(selectedPerson) ? 'Living' : 'Deceased'}
              </span>
            </div>

            <div style={generationGroupStyle}>
              <h4 style={{ margin: 0 }}>Relationships ({selectedRelationships.length})</h4>
              {selectedRelationships.length === 0 ? (
                <p className="roots-empty" style={{ margin: 0, ...metaTextStyle }}>No linked relationships.</p>
              ) : (
                <ul style={relListStyle}>
                  {selectedRelationships.map((rel) => {
                    const id = relationshipId(rel);
                    const fromId = fromPerson(rel);
                    const toId = toPerson(rel);
                    const otherId = fromId === selectedPersonId ? toId : fromId;
                    const directionLabel = fromId === selectedPersonId ? 'Outgoing →' : '← Incoming';
                    const type = relationshipTypeLabel(rel);
                    return (
                      <li key={id} style={cardStyle}>
                        <span style={metaTextStyle}>
                          {directionLabel} {type}
                        </span>
                        <button
                          type="button"
                          onClick={() => setSelectedPersonId(otherId)}
                          className="roots-person-link" style={linkButtonStyle}
                        >
                          {names.get(otherId) ?? otherId} ({otherId})
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            <div style={generationGroupStyle}>
              <h4 style={{ margin: 0 }}>Documents & Photos ({mediaItems.length})</h4>
              {mediaItems.length === 0 ? (
                <p className="roots-empty" style={{ margin: 0, ...metaTextStyle }}>No local archive files linked.</p>
              ) : (
                <ul style={relListStyle}>
                  {mediaItems.map((item) => {
                    const url = `/api/local-media?file=${encodeURIComponent(item.relativePath)}`;
                    const isImage = ['.jpg', '.jpeg', '.png', '.gif'].includes(item.extension);
                    return (
                      <li key={item.relativePath} style={cardStyle}>
                        <div style={badgeRowStyle}>
                          <span style={badgeNeutral}>{item.category}</span>
                          <span style={metaTextStyle}>{item.extension}</span>
                        </div>
                        {isImage && (
                          <a href={url} target="_blank" rel="noreferrer">
                            <img
                              src={url}
                              alt={item.fileName}
                              style={{
                                width: '100%',
                                maxHeight: '220px',
                                objectFit: 'cover',
                                borderRadius: '0.5rem',
                                border: '1px solid #E6E0D6'
                              }}
                            />
                          </a>
                        )}
                        <a
                          href={url}
                          target="_blank"
                          rel="noreferrer"
                          style={{ fontSize: '0.85rem', color: '#8F6F47', textDecoration: 'underline', wordBreak: 'break-word' }}
                        >
                          {item.fileName}
                        </a>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            <div style={generationGroupStyle}>
              <h4 style={{ margin: 0 }}>Evidence & Claims ({selectedEvidence.length})</h4>
              {selectedEvidence.length === 0 ? (
                <p className="roots-empty" style={{ margin: 0, ...metaTextStyle }}>No linked evidence records.</p>
              ) : (
                <ul style={relListStyle}>
                  {selectedEvidence.map((item, idx) => {
                    const evId = text(item.evidenceId, `evidence-${idx}`);
                    const kind = text(item.kind) || text(item.evidenceType) || 'record';
                    const title = text(item.title, evId);
                    const description = text(item.description);
                    const reference = text(item.reference) || text(item.sourceRef);
                    const isUnconfirmed = kind === 'unconfirmed_claim';
                    return (
                      <li key={evId} style={cardStyle}>
                        <div style={badgeRowStyle}>
                          <span style={isUnconfirmed ? badgeUnconfirmed : badgeSourced}>
                            {kind}
                          </span>
                          <span style={metaTextStyle}>{evId}</span>
                        </div>
                        <strong>{title}</strong>
                        {description && <span style={{ fontSize: '0.85rem' }}>{description}</span>}
                        {reference && (
                          <span style={metaTextStyle}>Ref: {reference}</span>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
