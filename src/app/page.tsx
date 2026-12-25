'use client';

import { useEffect, useState, type FormEvent } from 'react';
import {
  onAuthStateChanged,
  signInAnonymously,
  signOut,
  type User
} from 'firebase/auth';
import { auth } from '../lib/firebase';
import {
  getExportScope,
  searchPeople,
  writePerson,
  writeRelationship
} from '../lib/repository';
import type { CanonicalScope } from '../export/bundle';

const emptyScope: CanonicalScope = {
  persons: [],
  relationships: [],
  evidence: [],
  searchProjections: []
};

export default function Home() {
  const [user, setUser] = useState<User | null>(null);
  const [mode, setMode] = useState<'owner' | 'unauthorized'>('unauthorized');
  const [scope, setScope] = useState<CanonicalScope>(emptyScope);
  const [results, setResults] = useState<Array<Record<string, unknown>>>([]);
  const [query, setQuery] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => {
    return onAuthStateChanged(auth, (currentUser) => setUser(currentUser));
  }, []);

  async function refreshData(activeUser: User): Promise<void> {
    try {
      const nextScope = await getExportScope(activeUser.uid);
      setScope(nextScope);
      setResults(await searchPeople(''));
      setMessage('');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to load data');
    }
  }

  async function demoSignIn(asOwner: boolean): Promise<void> {
    try {
      const credential = await signInAnonymously(auth);
      const nextMode = asOwner ? 'owner' : 'unauthorized';
      setMode(nextMode);
      setUser(credential.user);
      await refreshData(credential.user);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Sign-in failed');
    }
  }

  async function signOutDemo(): Promise<void> {
    await signOut(auth);
    setUser(null);
    setMode('unauthorized');
    setScope(emptyScope);
    setResults([]);
  }

  async function addPerson(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!user || mode !== 'owner') {
      return;
    }
    const form = event.currentTarget;
    const data = new FormData(form);
    const placeholder = data.get('placeholder') === 'on';
    try {
      await writePerson(
        {
          personId: `synthetic-${Date.now()}`,
          recordKind: placeholder ? 'placeholder' : 'real',
          placeholderStatus: placeholder ? 'unresolved' : 'resolved',
          isLiving: data.get('isLiving') === 'on',
          visibility: 'private',
          ownerUid: user.uid,
          displayName: placeholder ? undefined : String(data.get('displayName') ?? '')
        },
        user.uid
      );
      form.reset();
      await refreshData(user);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to add person');
    }
  }

  async function addRelationship(
    event: FormEvent<HTMLFormElement>
  ): Promise<void> {
    event.preventDefault();
    if (!user || mode !== 'owner') {
      return;
    }
    const form = event.currentTarget;
    const data = new FormData(form);
    const cardinality = String(data.get('cardinality'));
    const cardinalityRule =
      cardinality === 'one-to-one'
        ? { min: 1, max: 1 }
        : cardinality === 'one-to-many'
          ? { min: 1, max: null }
          : { min: 0, max: null };
    try {
      await writeRelationship(
        {
          relationshipId: `synthetic-relationship-${Date.now()}`,
          fromPersonId: String(data.get('fromPersonId') ?? ''),
          toPersonId: String(data.get('toPersonId') ?? ''),
          direction: String(data.get('direction')),
          role: String(data.get('role')),
          relationshipType: String(data.get('relationshipType')),
          cardinalityRuleId: cardinality,
          cardinalityRule
        },
        user.uid
      );
      form.reset();
      await refreshData(user);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to add relationship');
    }
  }

  async function runSearch(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    try {
      setResults(await searchPeople(query));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Search failed');
    }
  }

  async function downloadExport(kind: 'bundle' | 'gedcom'): Promise<void> {
    if (!user) {
      return;
    }
    try {
      const exportScope = await getExportScope(user.uid);
      const token = await user.getIdToken();
      const response = await fetch(
        kind === 'bundle' ? '/api/export/bundle' : '/api/export/gedcom',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`
          },
          body: JSON.stringify(exportScope)
        }
      );
      if (!response.ok) {
        throw new Error(await response.text());
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download =
        kind === 'bundle'
          ? 'roots-lossless-bundle.json'
          : 'roots-gedcom-loss-report.zip';
      anchor.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Export failed');
    }
  }

  return (
    <main style={{ fontFamily: 'sans-serif', maxWidth: '60rem', margin: '0 auto', padding: '1rem' }}>
      <h1>ROOTS synthetic family tree</h1>
      <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
        <button onClick={() => demoSignIn(true)}>Sign in as Owner</button>
        <button onClick={() => demoSignIn(false)}>Sign in as Unauthorized Viewer</button>
        <button onClick={signOutDemo} disabled={!user}>Sign out</button>
      </div>
      <p>{user ? `Signed in: ${user.uid} (${mode})` : 'Not signed in'}</p>
      {message && <p role="alert">{message}</p>}

      <section>
        <h2>Add synthetic person</h2>
        <form onSubmit={addPerson} style={{ display: 'grid', gap: '0.5rem', maxWidth: '32rem' }}>
          <label>
            Display name
            <input name="displayName" type="text" />
          </label>
          <label>
            <input name="isLiving" type="checkbox" defaultChecked /> isLiving
          </label>
          <label>
            <input name="placeholder" type="checkbox" /> unresolved placeholder
          </label>
          <button type="submit" disabled={!user || mode !== 'owner'}>Add person</button>
        </form>
      </section>

      <section>
        <h2>Add directed relationship</h2>
        <form onSubmit={addRelationship} style={{ display: 'grid', gap: '0.5rem', maxWidth: '32rem' }}>
          <input name="fromPersonId" placeholder="fromPersonId" required />
          <input name="toPersonId" placeholder="toPersonId" required />
          <select name="direction" defaultValue="parent_to_child">
            <option value="parent_to_child">parent_to_child</option>
            <option value="child_to_parent">child_to_parent</option>
          </select>
          <input name="role" defaultValue="parent" required />
          <input name="relationshipType" defaultValue="biological" required />
          <select name="cardinality" defaultValue="one-to-one">
            <option value="one-to-one">one-to-one</option>
            <option value="one-to-many">one-to-many</option>
            <option value="many-to-many">many-to-many</option>
          </select>
          <button type="submit" disabled={!user || mode !== 'owner'}>Add relationship</button>
        </form>
      </section>

      <section>
        <h2>Search</h2>
        <form onSubmit={runSearch} style={{ display: 'grid', gap: '0.5rem', maxWidth: '32rem' }}>
          <label htmlFor="person-search" style={{ display: 'block', marginBottom: '0.5rem' }}>
            Search synthetic people
          </label>
          <input
            id="person-search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          <button type="submit" disabled={!user}>Search</button>
        </form>
        <ul style={{ marginTop: '0.75rem' }}>
          {results.map((projection, index) => (
            <li key={String(projection.projectionId ?? index)}>
              {String(projection.normalizedName ?? projection.entityId ?? 'projection')} —{' '}
              {String(projection.privacyClass ?? 'private')}
            </li>
          ))}
        </ul>
      </section>

      <section>
        <h2>Export</h2>
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          <button onClick={() => downloadExport('bundle')} disabled={!user || mode !== 'owner'}>
            Download Lossless JSON Bundle
          </button>
          <button onClick={() => downloadExport('gedcom')} disabled={!user || mode !== 'owner'}>
            Download GEDCOM + loss-report.json
          </button>
        </div>
      </section>

      <section>
        <h2>Canonical scope counts</h2>
        <p>
          Persons: {scope.persons.length}; relationships: {scope.relationships.length};
          evidence: {scope.evidence.length}; projections: {scope.searchProjections.length}
        </p>
      </section>
    </main>
  );
}
