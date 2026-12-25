import type { CSSProperties } from 'react';

type TreeRecord = Record<string, unknown>;

export interface FamilyTreeProps {
  persons: TreeRecord[];
  relationships: TreeRecord[];
  evidence: TreeRecord[];
}

const listStyle: CSSProperties = {
  listStyle: 'none',
  margin: 0,
  padding: 0,
  display: 'grid',
  gap: '0.75rem'
};

const cardStyle: CSSProperties = {
  display: 'grid',
  gap: '0.25rem',
  padding: '0.75rem',
  border: '1px solid #cbd5e1',
  borderRadius: '0.5rem',
  background: '#ffffff'
};

const badgeStyle: CSSProperties = {
  display: 'inline-block',
  width: 'fit-content',
  padding: '0.1rem 0.4rem',
  borderRadius: '0.25rem',
  background: '#e2e8f0',
  fontSize: '0.8rem'
};

function text(value: unknown, fallback = ''): string {
  return typeof value === 'string' && value.length > 0 ? value : fallback;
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

function evidenceSummary(records: TreeRecord[]): string {
  const unconfirmed = records.filter(
    (record) => record.kind === 'unconfirmed_claim'
  ).length;
  const sourced = records.filter(
    (record) => record.kind === 'primary_source' || record.kind === 'record'
  ).length;
  return `${records.length} evidence · ${sourced} source/record · ${unconfirmed} unconfirmed`;
}

export default function FamilyTree({
  persons,
  relationships,
  evidence
}: FamilyTreeProps) {
  const names = new Map(
    persons.map((person) => [personId(person), personName(person)])
  );

  return (
    <section aria-label="Synthetic family tree">
      <h2>Family tree</h2>
      <div style={{ display: 'grid', gap: '1rem' }}>
        <div>
          <h3>Persons</h3>
          {persons.length === 0 ? (
            <p>No synthetic persons.</p>
          ) : (
            <ul style={listStyle}>
              {persons.map((person) => {
                const id = personId(person);
                const placeholder = isPlaceholder(person);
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
                    <strong>{personName(person)}</strong>
                    <span>Person ID: {id}</span>
                    <span>
                      <span style={badgeStyle}>
                        {placeholder
                          ? 'Unresolved placeholder'
                          : isPrivate(person)
                            ? 'Private'
                            : 'Public'}
                      </span>{' '}
                      {isLiving(person) ? 'Living' : 'Deceased'}
                    </span>
                    <span>{evidenceSummary(linked)}</span>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div>
          <h3>Directed relationships</h3>
          {relationships.length === 0 ? (
            <p>No synthetic relationships.</p>
          ) : (
            <ul style={listStyle}>
              {relationships.map((relationship) => {
                const id = relationshipId(relationship);
                const fromId =
                  text(relationship.fromPersonId) ||
                  text(relationship.fromId) ||
                  'unknown-person';
                const toId =
                  text(relationship.toPersonId) ||
                  text(relationship.toId) ||
                  'unknown-person';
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
                    <span>Type: {type}</span>
                    <span>{evidenceSummary(linked)}</span>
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
