'use client';
import SubmissionPanel from '../components/SubmissionPanel';
import AtlasHome from '../components/atlas/AtlasHome';

import { useEffect, useState, type FormEvent } from 'react';
import {
  onAuthStateChanged,
  signInAnonymously,
  signInWithEmailAndPassword,
  signOut,
  type User
} from 'firebase/auth';
import { auth } from '../lib/firebase';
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
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPassword, setAdminPassword] = useState('');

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
    try {
      const nextScope = await getExportScope(activeUser.uid);
      setScope(nextScope);
      setResults(await searchPeople(''));
      setMessage('');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to load data');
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
      setMessage(error instanceof Error ? error.message : 'Sign-in failed');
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
      setMessage(error instanceof Error ? error.message : 'Sign-in failed');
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
      setMessage(error instanceof Error ? error.message : 'Unable to add evidence');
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

  const submissionPanel = (
    <SubmissionPanel
      persons={scope.persons.map((p) => ({
        personId: String(p.personId ?? ''),
        displayName: String(p.displayName ?? p.name ?? p.personId ?? '')
      }))}
      currentUserUid={user?.uid ?? ''}
      isAdmin={mode === 'owner'}
      onPromoted={() => { if (user) void refreshData(user); }}
    />
  );

  return (
    <AtlasHome
      scope={scope}
      user={user}
      mode={mode}
      message={message}
      adminEmail={adminEmail}
      adminPassword={adminPassword}
      setAdminEmail={setAdminEmail}
      setAdminPassword={setAdminPassword}
      query={query}
      setQuery={setQuery}
      results={results}
      submissionPanel={submissionPanel}
      onSignInAsAdmin={signInAsAdmin}
      onDemoViewer={demoSignInAsViewer}
      onSignOut={signOutDemo}
      onAddPerson={addPerson}
      onAddRelationship={addRelationship}
      onAddEvidence={addEvidence}
      onSearch={runSearch}
      onDownloadExport={downloadExport}
    />
  );
}
