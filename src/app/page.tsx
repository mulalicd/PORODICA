'use client';

import { useState } from 'react';

const seedPeople = [
  {
    personId: 'synthetic-person-1',
    displayName: 'Test Person A',
    recordKind: 'real',
    placeholderStatus: 'resolved',
    isLiving: true,
    visibility: 'private'
  },
  {
    personId: 'synthetic-person-2',
    displayName: undefined,
    recordKind: 'placeholder',
    placeholderStatus: 'unresolved',
    isLiving: true,
    visibility: 'private'
  }
];

const seedRelationships = [
  {
    relationshipId: 'synthetic-relationship-1',
    fromPersonId: 'synthetic-person-1',
    toPersonId: 'synthetic-person-2',
    relationshipType: 'synthetic-parent-link'
  }
];

export default function Home() {
  const [query, setQuery] = useState('');
  const normalizedQuery = query.trim().toLowerCase();
  const visiblePeople = seedPeople.filter((person) =>
    `${person.displayName ?? 'Unresolved placeholder'} ${person.personId}`
      .toLowerCase()
      .includes(normalizedQuery)
  );

  return (
    <main>
      <h1>ROOTS synthetic family tree</h1>
      <label htmlFor="person-search">Search synthetic people</label>
      <input
        id="person-search"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />
      <ul>
        {visiblePeople.map((person) => (
          <li key={person.personId}>
            {person.recordKind === 'placeholder'
              ? 'Unresolved placeholder'
              : person.displayName}{' '}
            — private by default
          </li>
        ))}
      </ul>
      <h2>Synthetic relationships</h2>
      <ul>
        {seedRelationships.map((relationship) => (
          <li key={relationship.relationshipId}>
            {relationship.fromPersonId} → {relationship.toPersonId} (
            {relationship.relationshipType})
          </li>
        ))}
      </ul>
    </main>
  );
}
