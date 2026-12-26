'use client';

import EvidenceCarousel from './EvidenceCarousel';
import SafeMediaImage from './SafeMediaImage';
import VerificationSeal from './VerificationSeal';
import {
  evidenceForPersonWithRelationships,
  evidenceKindLabel,
  relationshipTypeLabel,
  confidenceBadgeText,
  evidenceEventDate,
  historicalDate,
  mediaForPerson,
  partitionEvidenceForInspector,
  type AtlasPerson,
  type AtlasRecord,
  type AtlasRelationship
} from './atlasModel';

export interface PersonInspectorProps {
  person: AtlasPerson;
  people: AtlasPerson[];
  relationships: AtlasRelationship[];
  evidence: AtlasRecord[];
  closing: boolean;
  onSelectPerson: (personId: string) => void;
  onClose: () => void;
}

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.charAt(0).toLocaleUpperCase('bs'))
    .join('');
}

export default function PersonInspector({
  person,
  people,
  relationships,
  evidence,
  closing,
  onSelectPerson,
  onClose
}: PersonInspectorProps) {
  const linked = relationships.filter(
    (relationship) => relationship.fromId === person.id || relationship.toId === person.id
  );
  const personName = (id: string): string =>
    people.find((candidate) => candidate.id === id)?.name ?? id;
  const parents = linked.flatMap((relationship) =>
    relationship.kind === 'parent' && relationship.childId === person.id && relationship.parentId
      ? [{ id: relationship.parentId, relationship }]
      : []
  );
  const children = linked.flatMap((relationship) =>
    relationship.kind === 'parent' && relationship.parentId === person.id && relationship.childId
      ? [{ id: relationship.childId, relationship }]
      : []
  );
  const partners = linked.flatMap((relationship) => {
    if (relationship.kind !== 'partner') return [];
    const id = relationship.fromId === person.id ? relationship.toId : relationship.fromId;
    return [{ id, relationship }];
  });
  const linkedEvidence = evidenceForPersonWithRelationships(evidence, person, relationships);
  const { media, records: mediaRecords } = partitionEvidenceForInspector(linkedEvidence);
  const portrait = mediaForPerson(evidence, person, relationships).find((item) => item.kind === 'image');
  const timeline: Array<{ date: string; label: string }> = [];
  const timelineKeys = new Set<string>();
  function addTimeline(value: unknown, label: string): void {
    const date = historicalDate(value);
    const key = `${date}|${label}`;
    if (!date || timelineKeys.has(key)) return;
    timelineKeys.add(key);
    timeline.push({ date, label });
  }
  addTimeline(person.birth, `Rođena/rođen${person.birthPlace ? ` · ${person.birthPlace}` : ''}`);
  for (const { id, relationship } of partners) {
    addTimeline(relationship.record.marriageDate, `Brak · ${personName(id)}`);
  }
  addTimeline(person.death, `Preminula/preminuo${person.deathPlace ? ` · ${person.deathPlace}` : ''}`);
  addTimeline(person.burialDate, `Sahrana${person.burialPlot ? ` · ${person.burialPlot}` : ''}`);
  for (const item of linkedEvidence) {
    addTimeline(evidenceEventDate(item), 'Arhivski događaj');
  }
  const confirmedEvidenceCount = linkedEvidence.filter(
    (item) => item.kind === 'primary_source' || item.kind === 'record'
  ).length;
  const sourceKinds = [...new Set(linkedEvidence.map((item) => evidenceKindLabel(item)))];
  const confidenceLabels = [
    ...new Set(
      linkedEvidence
        .map((item) => (typeof item.confidenceLabel === 'string' ? item.confidenceLabel : ''))
        .filter(Boolean)
    )
  ];

  function relationshipChips(
    title: string,
    entries: Array<{ id: string; relationship: AtlasRelationship }>
  ) {
    if (entries.length === 0) return null;
    return (
      <div className="atlas-inspector-group">
        <h4>{title}</h4>
        <div className="atlas-chip-row">
          {entries.map(({ id, relationship }) => (
            <button
              type="button"
              className="atlas-person-chip"
              key={`${relationship.id}-${id}`}
              onClick={() => onSelectPerson(id)}
            >
              {personName(id)}
              <span className="atlas-mono">{relationshipTypeLabel(relationship.type)}</span>
            </button>
          ))}
        </div>
      </div>
    );
  }

  return (
    <aside className={`atlas-inspector${closing ? ' atlas-inspector-closing' : ''}`} aria-label={`Panel osobe: ${person.name}`}>
      <div className="atlas-inspector-topline">
        <span className="atlas-eyebrow">Inspektor osobe</span>
        <button type="button" className="atlas-icon-button" onClick={onClose} aria-label="Zatvori panel">×</button>
      </div>
      <section className="atlas-inspector-card atlas-inspector-profile">
        <div className="atlas-portrait" aria-hidden="true">
          <SafeMediaImage
            item={portrait}
            alt=""
            className="atlas-portrait-photo"
            fallback={initials(person.name)}
          />
        </div>
        <div>
          <h2>{person.name}</h2>
          <p className="atlas-mono">
            {[historicalDate(person.birth), historicalDate(person.death)].filter(Boolean).join(' – ') || person.id}
          </p>
          <div className="atlas-badge-row">
            <span className="atlas-badge atlas-badge-private">OD-01 · {person.private ? 'Privatno' : 'Javno'}</span>
            {person.confidenceLabel ? <span className="atlas-badge atlas-badge-confidence" title={person.confidenceLabel}>{confidenceBadgeText(person.confidenceLabel)}</span> : null}
            {person.burialPlot ? <span className="atlas-badge atlas-badge-neutral">{person.burialPlot}</span> : null}
            {person.placeholder ? <span className="atlas-badge atlas-badge-warning">OD-09 · Nerešeno</span> : null}
          </div>
        </div>
        {person.record.description || person.record.biography ? (
          <p className="atlas-inspector-description">
            {String(person.record.description ?? person.record.biography)}
          </p>
        ) : null}
      </section>
      <section className="atlas-inspector-card atlas-inspector-section">
        <h3>Porodične veze</h3>
        {relationshipChips('Roditelji', parents)}
        {relationshipChips('Partneri', partners)}
        {relationshipChips('Djeca', children)}
        {linked.length === 0 ? <p className="atlas-muted">Nema evidentiranih veza.</p> : null}
      </section>
      <section className="atlas-inspector-card atlas-inspector-section">
        <h3>Životna linija</h3>
        {timeline.length === 0 ? (
          <p className="atlas-muted">Datumi još nisu upisani.</p>
        ) : (
          <ol className="atlas-timeline">
            {timeline.map((entry, index) => (
              <li key={`${entry.date}-${index}`}>
                <span className="atlas-mono">{entry.date}</span>
                <span>{entry.label}</span>
              </li>
            ))}
          </ol>
        )}
      </section>
      <section className="atlas-inspector-card atlas-inspector-section">
        <h3>Foto i dokumentarni dokazi</h3>
        <EvidenceCarousel items={media} records={mediaRecords} label={`Dokumenti: ${person.name}`} />
      </section>
      <section className="atlas-inspector-card atlas-inspector-section">
        <h3>Izvor i verifikacija</h3>
        <div className="atlas-evidence-list">
          {linkedEvidence.length === 0 ? (
            <p className="atlas-muted">Nema evidentiranih izvora.</p>
          ) : (
            <>
              <div className="atlas-badge-row">
                <span className="atlas-badge atlas-badge-neutral">{linkedEvidence.length} dokaza</span>
                <span className="atlas-badge atlas-badge-private">{confirmedEvidenceCount} potvrđenih</span>
                {sourceKinds.map((label) => <span className="atlas-badge atlas-badge-neutral" key={label}>{label}</span>)}
                {confidenceLabels.map((label) => <span className="atlas-badge atlas-badge-confidence" title={label} key={label}>{confidenceBadgeText(label)}</span>)}
                <VerificationSeal compact />
              </div>
              <p className="atlas-muted">Puni zapisi dokaza su prikazani samo u sekciji Foto i dokumentarni dokazi.</p>
            </>
          )}
        </div>
      </section>
    </aside>
  );
}
