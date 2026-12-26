'use client';

import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { auth } from '../lib/firebase';
import { useResolvedMedia } from './atlas/useMediaSource';
import { relationshipTypeLabel, type AtlasMediaItem } from './atlas/atlasModel';

type TreeRecord = Record<string, unknown>;
type EvidenceFilter = 'all' | 'sourced' | 'unconfirmed';
type ViewMode = 'graph' | 'cards';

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

const graphWrapperStyle: CSSProperties = {
  overflowX: 'auto',
  border: '1px solid #cbd5e1',
  borderRadius: '0.5rem',
  background: '#f8fafc',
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

const backdropStyle: CSSProperties = {
  position: 'fixed',
  inset: 0,
  background: 'rgba(15, 23, 42, 0.45)',
  display: 'flex',
  justifyContent: 'flex-end',
  zIndex: 50
};

const drawerStyle: CSSProperties = {
  width: 'min(480px, 100vw)',
  height: '100vh',
  overflowY: 'auto',
  background: '#ffffff',
  padding: '1.25rem',
  boxShadow: '-8px 0 24px rgba(15, 23, 42, 0.18)',
  display: 'grid',
  gap: '1rem',
  alignContent: 'start'
};

const linkButtonStyle: CSSProperties = {
  background: 'none',
  border: 'none',
  padding: 0,
  color: '#1d4ed8',
  textDecoration: 'underline',
  cursor: 'pointer',
  font: 'inherit',
  textAlign: 'left'
};

function text(value: unknown, fallback = ''): string {
  return typeof value === 'string' && value.length > 0 ? value : fallback;
}

function livingStatusLabel(person: TreeRecord): string {
  const status = text(person.livingStatus);
  if (status === 'living') return 'Živa/živ';
  if (status === 'deceased') return 'Preminula/preminuo';
  if (status === 'unknown') return 'Nepoznato';
  if (person.living === true || person.isLiving === true) return 'Živa/živ';
  if (person.living === false || person.isLiving === false) return 'Preminula/preminuo';
  return 'Nepoznato';
}

function evidenceTypeLabel(value: string): string {
  const labels: Record<string, string> = {
    primary_source: 'Primarni izvor',
    record: 'Dokumentarni zapis',
    unconfirmed_claim: 'Nepotvrđena tvrdnja',
    photo: 'Fotografija',
    document: 'Dokument'
  };
  return labels[value.toLowerCase()] ?? (value || 'Dokaz');
}

function mediaCategoryLabel(value: string): string {
  const labels: Record<string, string> = {
    photo: 'Fotografija',
    document: 'Dokument',
    correction: 'Ispravka',
    other: 'Ostalo'
  };
  return labels[value.toLowerCase()] ?? (value || 'Prilog');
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
  return text(person.displayName) || text(person.name) || 'Nerešena osoba';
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
    person.livingStatus === 'unknown' ||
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
      <span style={badgeNeutral}>{records.length} dokaza</span>
      {sourced > 0 && <span style={badgeSourced}>{sourced} izvor/zapis</span>}
      {unconfirmed > 0 && (
        <span style={badgeUnconfirmed}>{unconfirmed} nepotvrđeno</span>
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
      <svg width={width} height={height} role="img" aria-label="SVG porodično stablo po generacijama">
        {edges.map((edge) => {
          const midY = (edge.y1 + edge.y2) / 2;
          return (
            <path
              key={edge.id}
              d={`M ${edge.x1} ${edge.y1} C ${edge.x1} ${midY}, ${edge.x2} ${midY}, ${edge.x2} ${edge.y2}`}
              fill="none"
              stroke="#94a3b8"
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
                rx={8}
                fill={placeholder ? '#fef3c7' : isSelected ? '#e0f2fe' : '#ffffff'}
                stroke={isSelected ? '#0f172a' : placeholder ? '#9a6700' : '#64748b'}
                strokeWidth={isSelected ? 2.5 : 1.25}
                strokeDasharray={placeholder ? '4 3' : undefined}
              />
              <text
                x={x + nodeWidth / 2}
                y={y + 22}
                textAnchor="middle"
                fontSize="12"
                fontWeight="600"
                fill="#0f172a"
              >
                {label}
              </text>
              <text
                x={x + nodeWidth / 2}
                y={y + 39}
                textAnchor="middle"
                fontSize="10"
                fill="#475569"
              >
                {birthYear !== null ? `rođ. ${birthYear}` : placeholder ? 'neriješeno' : id}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function FamilyTreeMedia({ item }: { item: MediaItem }) {
  const isImage = ['.jpg', '.jpeg', '.png', '.gif', '.webp'].includes(item.extension);
  const mediaItem = useMemo<AtlasMediaItem>(() => ({
    id: item.relativePath,
    src: `/api/local-media?file=${encodeURIComponent(item.relativePath)}`,
    title: item.fileName,
    date: '',
    location: '',
    sourceType: item.category,
    kind: isImage ? 'image' : 'document',
    evidence: {}
  }), [isImage, item]);
  const resolvedItems = useResolvedMedia([mediaItem]);
  const url = resolvedItems[0]?.src ?? '';
  if (!url) return <span style={metaTextStyle}>Prilog nije dostupan</span>;
  return (
    <>
      {isImage ? (
        <a href={url} target="_blank" rel="noreferrer">
          <img
            src={url}
            alt={item.fileName}
            style={{
              width: '100%',
              maxHeight: '220px',
              objectFit: 'cover',
              borderRadius: '0.375rem',
              border: '1px solid #cbd5e1'
            }}
          />
        </a>
      ) : null}
      <a href={url} target="_blank" rel="noreferrer" style={{ fontSize: '0.85rem', color: '#1d4ed8' }}>
        {item.fileName}
      </a>
    </>
  );
}

export default function FamilyTree({
  persons,
  relationships,
  evidence
}: FamilyTreeProps) {
  const [query, setQuery] = useState('');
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
    const loadMedia = async (): Promise<void> => {
      try {
        const token = await auth.currentUser?.getIdToken();
        const response = await fetch(`/api/local-media?personId=${encodeURIComponent(selectedPersonId)}`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {}
        });
        const data = response.ok ? await response.json() : { items: [] };
        if (active) setMediaItems(Array.isArray(data.items) ? data.items : []);
      } catch {
        if (active) setMediaItems([]);
      }
    };
    void loadMedia();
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
    <section aria-label="Sintetičko porodično stablo">
      <h2>Porodično stablo</h2>
      <div style={sectionGridStyle}>
        <div style={controlsStyle}>
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Pretraga po imenu, ID-u osobe ili ID-u veze..."
            aria-label="Pretraga osoba i veza"
            style={searchInputStyle}
          />
          <div style={filterGroupStyle} role="group" aria-label="Režim prikaza">
            <button
              type="button"
              onClick={() => setViewMode('graph')}
              style={viewMode === 'graph' ? filterButtonActive : filterButtonBase}
            >
              SVG graf
            </button>
            <button
              type="button"
              onClick={() => setViewMode('cards')}
              style={viewMode === 'cards' ? filterButtonActive : filterButtonBase}
            >
              Kartice
            </button>
          </div>
          <div style={filterGroupStyle} role="group" aria-label="Filter dokaza">
            <button
              type="button"
              onClick={() => setEvidenceFilter('all')}
              style={evidenceFilter === 'all' ? filterButtonActive : filterButtonBase}
            >
              Sve ({persons.length})
            </button>
            <button
              type="button"
              onClick={() => setEvidenceFilter('sourced')}
              style={evidenceFilter === 'sourced' ? filterButtonActive : filterButtonBase}
            >
              Primarni izvor
            </button>
            <button
              type="button"
              onClick={() => setEvidenceFilter('unconfirmed')}
              style={evidenceFilter === 'unconfirmed' ? filterButtonActive : filterButtonBase}
            >
              Nepotvrđeno
            </button>
          </div>
          <span style={metaTextStyle}>
            Prikazano {visibleCount}/{persons.length} osoba · {filteredRelationships.length}/{relationships.length} veza
          </span>
        </div>

        <div style={sectionGridStyle}>
          <h3 style={{ margin: 0 }}>Osobe po generacijama</h3>
          {persons.length === 0 ? (
            <p style={{ margin: 0 }}>Nema sintetičkih osoba.</p>
          ) : filteredGenerations.length === 0 ? (
            <p style={{ margin: 0 }}>Nijedna osoba ne odgovara trenutnoj pretrazi ili filteru.</p>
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
                <h4 style={generationTitleStyle}>Generacija {level + 1}</h4>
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
                              ? '1px dashed #9a6700'
                              : selectedPersonId === id
                                ? '2px solid #0f172a'
                                : '1px solid #cbd5e1'
                          }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.5rem', alignItems: 'baseline', width: '100%' }}>
                            <strong>{personName(person)}</strong>
                            {birthYear !== null && (
                              <span style={metaTextStyle}>rođ. {birthYear}</span>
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
                                ? 'Nerešena osoba'
                                : isPrivate(person)
                                  ? 'Privatno'
                                  : 'Javno'}
                            </span>
                            <span style={badgeNeutral}>
                              {livingStatusLabel(person)}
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
          <h3 style={{ margin: 0 }}>Usmjerene veze</h3>
          {relationships.length === 0 ? (
            <p style={{ margin: 0 }}>Nema sintetičkih veza.</p>
          ) : filteredRelationships.length === 0 ? (
            <p style={{ margin: 0 }}>Nijedna veza ne odgovara trenutnoj pretrazi ili filteru.</p>
          ) : (
            <ul style={relListStyle}>
              {filteredRelationships.map((relationship) => {
                const id = relationshipId(relationship);
                const fromId = fromPerson(relationship);
                const toId = toPerson(relationship);
                const fromName = names.get(fromId) ?? fromId;
                const toName = names.get(toId) ?? toId;
                const type = relationshipTypeLabel(
                  text(relationship.relationshipType) || text(relationship.role) || 'relationship'
                );
                const linked = evidenceForRelationship(evidence, id);
                return (
                  <li key={id} style={cardStyle}>
                    <strong>
                      <button
                        type="button"
                        onClick={() => setSelectedPersonId(fromId)}
                        style={linkButtonStyle}
                      >
                        {fromName}
                      </button>{' '}
                      ({fromId}) →{' '}
                      <button
                        type="button"
                        onClick={() => setSelectedPersonId(toId)}
                        style={linkButtonStyle}
                      >
                        {toName}
                      </button>{' '}
                      ({toId})
                    </strong>
                    <div style={badgeRowStyle}>
                      <span style={badgeNeutral}>Tip: {type}</span>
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
          aria-label={`Detalji za ${personName(selectedPerson)}`}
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
                Zatvori
              </button>
            </div>

            <div style={badgeRowStyle}>
              {numberOrNull(selectedPerson.birthYear) !== null && (
                <span style={badgeNeutral}>rođ. {numberOrNull(selectedPerson.birthYear)}</span>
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
                  ? 'Nerešena osoba'
                  : isPrivate(selectedPerson)
                    ? 'Privatno'
                    : 'Javno'}
              </span>
              <span style={badgeNeutral}>
                {livingStatusLabel(selectedPerson)}
              </span>
            </div>

            <div style={generationGroupStyle}>
              <h4 style={{ margin: 0 }}>Veze ({selectedRelationships.length})</h4>
              {selectedRelationships.length === 0 ? (
                <p style={{ margin: 0, ...metaTextStyle }}>Nema povezanih veza.</p>
              ) : (
                <ul style={relListStyle}>
                  {selectedRelationships.map((rel) => {
                    const id = relationshipId(rel);
                    const fromId = fromPerson(rel);
                    const toId = toPerson(rel);
                    const otherId = fromId === selectedPersonId ? toId : fromId;
                    const directionLabel = fromId === selectedPersonId ? 'Odlazno →' : '← Dolazno';
                    const type = relationshipTypeLabel(text(rel.relationshipType) || text(rel.role) || 'relationship');
                    return (
                      <li key={id} style={cardStyle}>
                        <span style={metaTextStyle}>
                          {directionLabel} {type}
                        </span>
                        <button
                          type="button"
                          onClick={() => setSelectedPersonId(otherId)}
                          style={linkButtonStyle}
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
              <h4 style={{ margin: 0 }}>Dokumenti i fotografije ({mediaItems.length})</h4>
              {mediaItems.length === 0 ? (
                <p style={{ margin: 0, ...metaTextStyle }}>Nema povezanih lokalnih arhivskih fajlova.</p>
              ) : (
                <ul style={relListStyle}>
                  {mediaItems.map((item) => (
                    <li key={item.relativePath} style={cardStyle}>
                      <div style={badgeRowStyle}>
                        <span style={badgeNeutral}>{mediaCategoryLabel(item.category)}</span>
                        <span style={metaTextStyle}>{item.extension}</span>
                      </div>
                      <FamilyTreeMedia item={item} />
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div style={generationGroupStyle}>
              <h4 style={{ margin: 0 }}>Dokazi i tvrdnje ({selectedEvidence.length})</h4>
              {selectedEvidence.length === 0 ? (
                <p style={{ margin: 0, ...metaTextStyle }}>Nema povezanih zapisa dokaza.</p>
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
                            {evidenceTypeLabel(kind)}
                          </span>
                          <span style={metaTextStyle}>{evId}</span>
                        </div>
                        <strong>{title}</strong>
                        {description && <span style={{ fontSize: '0.85rem' }}>{description}</span>}
                        {reference && (
                          <span style={metaTextStyle}>Referenca: {reference}</span>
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
