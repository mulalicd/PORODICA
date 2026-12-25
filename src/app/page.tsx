'use client';
import SubmissionPanel from '../components/SubmissionPanel';

import { useEffect, useState, type FormEvent } from 'react';
import {
  onAuthStateChanged,
  signInAnonymously,
  signInWithEmailAndPassword,
  signOut,
  type User
} from 'firebase/auth';
import FamilyTree from '../components/FamilyTree';
import { auth } from '../lib/firebase';
import { friendlyError } from '../lib/ui';
import {
  getExportScope,
  searchPeople,
  writeEvidence,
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

function recordText(
  record: Record<string, unknown>,
  ...keys: string[]
): string {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === 'string' && value.length > 0) {
      return value;
    }
  }
  return '';
}

function personOptionLabel(person: Record<string, unknown>): string {
  const name = recordText(person, 'displayName', 'name') || 'Unresolved Placeholder';
  return `${name} (${recordText(person, 'personId')})`;
}

function relationshipOptionLabel(
  relationship: Record<string, unknown>
): string {
  const from =
    recordText(relationship, 'fromPersonId', 'fromId') || 'unknown';
  const to = recordText(relationship, 'toPersonId', 'toId') || 'unknown';
  return `${recordText(relationship, 'relationshipId')} (${from} → ${to})`;
}

function evidenceTitle(evidence: Record<string, unknown>): string {
  return (
    recordText(evidence, 'title', 'reference', 'recordReference', 'claim') ||
    recordText(evidence, 'evidenceId') ||
    'Synthetic evidence'
  );
}

export default function Home() {
  const [user, setUser] = useState<User | null>(null);
  const [mode, setMode] = useState<'owner' | 'unauthorized'>('unauthorized');
  const [scope, setScope] = useState<CanonicalScope>(emptyScope);
  const [results, setResults] = useState<Array<Record<string, unknown>>>([]);
  const [query, setQuery] = useState('');
  const [message, setMessage] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const roleLabel = !user
    ? 'Unauthorized Viewer'
    : mode === 'owner'
      ? 'Owner / Admin'
      : 'Active Member';
  const roleClassName = !user
    ? ''
    : mode === 'owner'
      ? 'roots-role-owner'
      : 'roots-role-member';

  useEffect(() => {
    return onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      if (currentUser) {
        const savedMode = sessionStorage.getItem('roots_demo_mode');
        if (savedMode === 'owner' || savedMode === 'unauthorized') {
          setMode(savedMode);
        }
        void refreshData(currentUser);
      } else {
        setMode('unauthorized');
      }
    });
  }, []);

  async function refreshData(activeUser: User): Promise<void> {
    setIsLoading(true);
    try {
      const nextScope = await getExportScope(activeUser.uid);
      setScope(nextScope);
      setResults(await searchPeople(''));
      setMessage('');
    } catch (error) {
      setMessage(friendlyError(error, 'Podaci trenutno nisu dostupni. Pokušajte ponovo.'));
    } finally {
      setIsLoading(false);
    }
  }

  async function signInAsAdmin(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!adminEmail || !adminPassword) {
      setMessage('Unesite admin email i lozinku.');
      return;
    }
    try {
      const credential = await signInWithEmailAndPassword(auth, adminEmail, adminPassword);
      sessionStorage.setItem('roots_demo_mode', 'owner');
      setMode('owner');
      setUser(credential.user);
      setAdminPassword('');
      await refreshData(credential.user);
    } catch (error) {
      setMessage(friendlyError(error, 'Prijava nije uspjela. Provjerite podatke i pokušajte ponovo.'));
    }
  }

  async function demoSignInAsViewer(): Promise<void> {
    try {
      const credential = await signInAnonymously(auth);
      sessionStorage.setItem('roots_demo_mode', 'unauthorized');
      setMode('unauthorized');
      setUser(credential.user);
      await refreshData(credential.user);
    } catch (error) {
      setMessage(friendlyError(error, 'Prijava nije uspjela. Provjerite podatke i pokušajte ponovo.'));
    }
  }

  async function signOutDemo(): Promise<void> {
    await signOut(auth);
    setUser(null);
    setAdminPassword('');
    sessionStorage.removeItem('roots_demo_mode');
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
      setMessage(friendlyError(error, 'Osobu trenutno nije moguće dodati.'));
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
      setMessage(friendlyError(error, 'Relaciju trenutno nije moguće dodati.'));
    }
  }

  async function addEvidence(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!user || mode !== 'owner') {
      return;
    }
    const form = event.currentTarget;
    const data = new FormData(form);
    const personId = String(data.get('personId') ?? '');
    const relationshipId = String(data.get('relationshipId') ?? '');
    const kind = String(data.get('kind'));
    const title = String(data.get('title') ?? '').trim();
    const description = String(data.get('description') ?? '').trim();
    const reference = String(data.get('reference') ?? '').trim();
    try {
      if ((!personId && !relationshipId) || (personId && relationshipId)) {
        throw new Error('Link evidence to exactly one person or relationship');
      }
      if (!title && !description && !reference) {
        throw new Error('Evidence text is required');
      }
      const input: Record<string, unknown> = {
        evidenceId: `synthetic-evidence-${Date.now()}`,
        kind,
        title: title || undefined,
        description: description || undefined,
        reference: reference || undefined,
        subjectPersonId: personId || undefined,
        subjectRelationshipId: relationshipId || undefined
      };
      if (kind === 'primary_source') {
        input.reference = reference || title || description;
      } else if (kind === 'record') {
        input.recordReference = reference || title || description;
      } else if (kind === 'unconfirmed_claim') {
        input.claim = description || reference || title;
      } else {
        throw new Error('Unsupported evidence type');
      }
      await writeEvidence(input, user.uid);
      form.reset();
      await refreshData(user);
    } catch (error) {
      setMessage(friendlyError(error, 'Dokaz trenutno nije moguće dodati.'));
    }
  }

  async function runSearch(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    try {
      setResults(await searchPeople(query));
    } catch (error) {
      setMessage(friendlyError(error, 'Pretraga trenutno nije dostupna.'));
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
      setMessage(friendlyError(error, 'Export trenutno nije uspješan. Pokušajte ponovo.'));
    }
  }

  return (
    <main className="roots-page">
      <header className="roots-header">
        <div>
          <p className="roots-eyebrow">ROOTS · Porodični arhiv</p>
          <h1>Mulalić — Porodični arhiv</h1>
          <p className="roots-header-description">
            Miran prostor za porodične priče, dokumente i dokaze — sačuvane s pažnjom.
          </p>
        </div>
        <div className="roots-header-meta">
          <span className={`roots-role-badge ${roleClassName}`}>{roleLabel}</span>
          <span>{user ? `Signed in: ${user.uid}` : 'Not signed in'}</span>
        </div>
      </header>
      <div className="roots-header-actions">
        <button onClick={demoSignInAsViewer}>Sign in as Unauthorized Viewer</button>
        <button onClick={signOutDemo} disabled={!user}>Sign out</button>
      </div>
      <section aria-label="Admin sign in" className="roots-auth-card">
        <h2>Admin sign in</h2>
        <form onSubmit={signInAsAdmin} className="roots-inline-form">
          <input
            aria-label="Admin email"
            type="email"
            autoComplete="email"
            placeholder="Admin email"
            value={adminEmail}
            onChange={(event) => setAdminEmail(event.target.value)}
            required
          />
          <input
            aria-label="Admin password"
            type="password"
            autoComplete="current-password"
            placeholder="Admin password"
            value={adminPassword}
            onChange={(event) => setAdminPassword(event.target.value)}
            required
          />
          <button type="submit">Sign in as Owner</button>
        </form>
      </section>
      <p>{user ? `Signed in: ${user.uid} (${mode})` : 'Not signed in'}</p>
      {message && <p role="alert" className="roots-alert roots-alert-error">{message}</p>}
      {isLoading && (
        <div className="roots-skeleton-grid" aria-label="Loading archive">
          <div className="roots-skeleton" />
          <div className="roots-skeleton" />
          <div className="roots-skeleton" />
        </div>
      )}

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
        <h2>Add evidence</h2>
        <form onSubmit={addEvidence} style={{ display: 'grid', gap: '0.5rem', maxWidth: '32rem' }}>
          <label>
            Evidence type
            <select name="kind" defaultValue="primary_source">
              <option value="primary_source">Primary source</option>
              <option value="record">Record</option>
              <option value="unconfirmed_claim">Unconfirmed claim</option>
            </select>
          </label>
          <label>
            Title
            <input name="title" type="text" />
          </label>
          <label>
            Description
            <textarea name="description" rows={3} />
          </label>
          <label>
            Reference / claim / record reference
            <input name="reference" type="text" />
          </label>
          <label>
            Person
            <select name="personId" defaultValue="">
              <option value="">No person</option>
              {scope.persons.map((person, index) => (
                <option
                  key={String(person.personId ?? index)}
                  value={String(person.personId ?? '')}
                >
                  {personOptionLabel(person)}
                </option>
              ))}
            </select>
          </label>
          <label>
            Relationship
            <select name="relationshipId" defaultValue="">
              <option value="">No relationship</option>
              {scope.relationships.map((relationship, index) => (
                <option
                  key={String(relationship.relationshipId ?? index)}
                  value={String(relationship.relationshipId ?? '')}
                >
                  {relationshipOptionLabel(relationship)}
                </option>
              ))}
            </select>
          </label>
          <button type="submit" disabled={!user || mode !== 'owner'}>
            Add evidence
          </button>
        </form>
      </section>

      <section>
        <h2>Evidence</h2>
        {scope.evidence.length === 0 ? (
          <p className="roots-empty">No synthetic evidence.</p>
        ) : (
          <ul style={{ display: 'grid', gap: '0.5rem', padding: 0, listStyle: 'none' }}>
            {scope.evidence.map((evidence, index) => {
              const unconfirmed = evidence.kind === 'unconfirmed_claim';
              const primary = evidence.kind === 'primary_source';
              const badge = unconfirmed
                ? 'Unconfirmed claim'
                : primary
                  ? 'Primary source'
                  : 'Record';
              const background = unconfirmed
                ? '#F1E8DC'
                : primary
                  ? '#E7EEE8'
                  : '#EEEAE3';
              const link = recordText(evidence, 'subjectPersonId')
                ? `Person: ${recordText(evidence, 'subjectPersonId')}`
                : `Relationship: ${recordText(evidence, 'subjectRelationshipId') || 'unknown'}`;
              return (
                <li
                  key={String(evidence.evidenceId ?? index)}
                  style={{
                    display: 'grid',
                    gap: '0.25rem',
                    padding: '0.5rem',
                    border: '1px solid #E6E0D6',
                    borderRadius: '0.5rem'
                  }}
                >
                  <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
                    <strong>{evidenceTitle(evidence)}</strong>
                    <span style={{ padding: '0.1rem 0.4rem', borderRadius: '0.5rem', background }}>
                      {badge}
                    </span>
                  </div>
                  <span>
                    {recordText(evidence, 'description', 'claim', 'reference', 'recordReference')}
                  </span>
                  <small>
                    {recordText(evidence, 'evidenceId')} · {link}
                  </small>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <FamilyTree
        persons={scope.persons}
        relationships={scope.relationships}
        evidence={scope.evidence}
      />
      <SubmissionPanel
        persons={scope.persons.map((p) => ({
          personId: String(p.personId ?? ''),
          displayName: String(p.displayName ?? p.name ?? p.personId ?? '')
        }))}
        currentUserUid={user?.uid ?? ''}
        isAdmin={mode === 'owner'}
        onPromoted={() => { if (user) void refreshData(user); }}
      />

      <section>
        <h2>Search</h2>
        <form onSubmit={runSearch} className="roots-inline-form" style={{ maxWidth: '32rem' }}>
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
        {query.trim().length > 0 && results.length === 0 && (
          <p className="roots-empty">No people match this search.</p>
        )}
      </section>

      <section>
        <h2>Export</h2>
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          <button type="button" onClick={() => downloadExport('bundle')} disabled={!user || mode !== 'owner'}>
            Download Lossless JSON Bundle
          </button>
          <button type="button" onClick={() => downloadExport('gedcom')} disabled={!user || mode !== 'owner'}>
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

      <footer className="roots-footer">
        <span>ROOTS · Mulalić porodični arhiv</span>
        <span className="roots-footer-links">
          <span>UI patterns adapted from</span>
          <a href="https://github.com/shadcndashboard/next-shadcn-dashboard" target="_blank" rel="noreferrer">
            Shadcn Dashboard (MIT)
          </a>
          <span>and</span>
          <a href="https://github.com/Kiranism/next-shadcn-dashboard-starter" target="_blank" rel="noreferrer">
            Kiranism starter (MIT)
          </a>
        </span>
      </footer>
    </main>
  );
}
