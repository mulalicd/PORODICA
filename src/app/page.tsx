'use client';

import SubmissionPanel from '../components/SubmissionPanel';
import BrandLogo from '../components/BrandLogo';
import AtlasHome from '../components/atlas/AtlasHome';
import AuthGate, { type SignupInput } from '../components/auth/AuthGate';
import AccessStatus from '../components/auth/AccessStatus';
import CinematicLoader from '../components/auth/CinematicLoader';
import type { AtlasTheme } from '../components/atlas/FamilyAtlas';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  type User
} from 'firebase/auth';
import { auth } from '../lib/firebase';
import {
  createPendingAppUser,
  getAppUser,
  subscribeToAppUser
} from '../lib/appUsers';
import type { AppUserRecord } from '../lib/governance';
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

export default function Home() {
  const [user, setUser] = useState<User | null>(null);
  const [appUser, setAppUser] = useState<AppUserRecord | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [profileLoading, setProfileLoading] = useState(true);
  const [authActionLoading, setAuthActionLoading] = useState(false);
  const [booting, setBooting] = useState(true);
  const [scope, setScope] = useState<CanonicalScope>(emptyScope);
  const [results, setResults] = useState<Array<Record<string, unknown>>>([]);
  const [query, setQuery] = useState('');
  const [message, setMessage] = useState('');
  const [theme, setTheme] = useState<AtlasTheme>('dark');
  const profileUnsubscribeRef = useRef<(() => void) | null>(null);
  const authGenerationRef = useRef(0);
  const dataGenerationRef = useRef(0);
  const authActionRef = useRef(false);
  const pendingProfileRef = useRef<AppUserRecord | null>(null);
  const isAdmin = appUser?.role === 'admin' && appUser.status === 'active';

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  useEffect(() => {
    let active = true;
    const unsubscribeAuth = onAuthStateChanged(auth, (currentUser) => {
      const generation = ++authGenerationRef.current;
      dataGenerationRef.current += 1;
      if (pendingProfileRef.current?.uid !== currentUser?.uid) {
        pendingProfileRef.current = null;
      }
      profileUnsubscribeRef.current?.();
      profileUnsubscribeRef.current = null;
      setUser(currentUser);
      setScope(emptyScope);
      setResults([]);
      if (!currentUser) {
        authActionRef.current = false;
        setAuthActionLoading(false);
        setAppUser(null);
        setAuthLoading(false);
        setProfileLoading(false);
        setMessage('');
        return;
      }
      setProfileLoading(true);
      profileUnsubscribeRef.current = subscribeToAppUser(
        currentUser.uid,
        (snapshot) => {
          if (!active || generation !== authGenerationRef.current) return;
          const dataGeneration = ++dataGenerationRef.current;
          const profile = snapshot ?? (
            pendingProfileRef.current?.uid === currentUser.uid
              ? pendingProfileRef.current
              : null
          );
          if (snapshot && pendingProfileRef.current?.uid === currentUser.uid) {
            pendingProfileRef.current = null;
          }
          if (authActionRef.current && !profile) {
            setAppUser(null);
            setAuthLoading(false);
            return;
          }
          authActionRef.current = false;
          setAuthActionLoading(false);
          setAppUser(profile);
          setAuthLoading(false);
          setProfileLoading(false);
          if (profile?.status === 'active') {
            void refreshData(currentUser, profile, dataGeneration);
          } else {
            setScope(emptyScope);
            setResults([]);
          }
        },
        (error) => {
          if (!active || generation !== authGenerationRef.current) return;
          dataGenerationRef.current += 1;
          authActionRef.current = false;
          setAuthActionLoading(false);
          setAppUser(null);
          setAuthLoading(false);
          setProfileLoading(false);
          setScope(emptyScope);
          setResults([]);
          setMessage(error.message || 'Profil nije dostupan.');
        }
      );
    });
    return () => {
      active = false;
      authGenerationRef.current += 1;
      unsubscribeAuth();
      profileUnsubscribeRef.current?.();
    };
  }, []);

  async function refreshData(
    activeUser: User,
    profile?: AppUserRecord | null,
    dataGeneration = dataGenerationRef.current
  ): Promise<void> {
    if (auth.currentUser?.uid !== activeUser.uid || dataGeneration !== dataGenerationRef.current) return;
    try {
      const initialProfile = profile ?? await getAppUser(activeUser.uid);
      if (
        auth.currentUser?.uid !== activeUser.uid ||
        dataGeneration !== dataGenerationRef.current ||
        initialProfile?.status !== 'active'
      ) {
        setScope(emptyScope);
        setResults([]);
        return;
      }
      const nextScope = await getExportScope(activeUser.uid);
      if (auth.currentUser?.uid !== activeUser.uid || dataGeneration !== dataGenerationRef.current) return;
      const nextResults = await searchPeople('');
      if (auth.currentUser?.uid !== activeUser.uid || dataGeneration !== dataGenerationRef.current) return;
      const latestProfile = await getAppUser(activeUser.uid);
      if (
        auth.currentUser?.uid !== activeUser.uid ||
        dataGeneration !== dataGenerationRef.current ||
        latestProfile?.status !== 'active'
      ) {
        setScope(emptyScope);
        setResults([]);
        return;
      }
      setScope(nextScope);
      setResults(nextResults);
      setMessage('');
    } catch (error) {
      if (auth.currentUser?.uid !== activeUser.uid || dataGeneration !== dataGenerationRef.current) return;
      setScope(emptyScope);
      setResults([]);
      setMessage(error instanceof Error ? error.message : 'Podaci se ne mogu učitati');
    }
  }

  async function login(email: string, password: string): Promise<void> {
    setMessage('');
    pendingProfileRef.current = null;
    await signInWithEmailAndPassword(auth, email, password);
  }

  async function signup(input: SignupInput): Promise<void> {
    setMessage('');
    authActionRef.current = true;
    dataGenerationRef.current += 1;
    pendingProfileRef.current = null;
    setScope(emptyScope);
    setResults([]);
    setAuthActionLoading(true);
    setProfileLoading(true);
    try {
      const credential = await createUserWithEmailAndPassword(auth, input.email, input.password);
      await credential.user.getIdToken();
      const profile = await createPendingAppUser(
        credential.user.uid,
        credential.user.email ?? input.email,
        input.displayName
      );
      pendingProfileRef.current = profile;
      if (auth.currentUser?.uid === credential.user.uid) {
        authActionRef.current = false;
        setAuthActionLoading(false);
        setAppUser(profile);
        setAuthLoading(false);
        setProfileLoading(false);
      }
    } catch (error) {
      pendingProfileRef.current = null;
      if (auth.currentUser) await signOut(auth).catch(() => undefined);
      authActionRef.current = false;
      setAuthActionLoading(false);
      setProfileLoading(false);
      throw error;
    }
  }

  async function signOutUser(): Promise<void> {
    dataGenerationRef.current += 1;
    await signOut(auth);
    authActionRef.current = false;
    pendingProfileRef.current = null;
    setAuthActionLoading(false);
    setUser(null);
    setAppUser(null);
    setScope(emptyScope);
    setResults([]);
    setMessage('');
    sessionStorage.removeItem('roots_demo_mode');
  }

  async function checkStatus(): Promise<void> {
    if (!user) return;
    setProfileLoading(true);
    try {
      const profile = await getAppUser(user.uid);
      if (auth.currentUser?.uid !== user.uid) return;
      setAppUser(profile);
      if (profile?.status === 'active') await refreshData(user, profile);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Status nije dostupan.');
    } finally {
      setProfileLoading(false);
    }
  }

  async function addPerson(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!user || !isAdmin) return;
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
      await refreshData(user, appUser);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Osoba se ne može dodati');
    }
  }

  async function addRelationship(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!user || !isAdmin) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const cardinality = String(data.get('cardinality'));
    const cardinalityRule = cardinality === 'one-to-one'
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
      await refreshData(user, appUser);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Veza se ne može dodati');
    }
  }

  async function addEvidence(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!user || !isAdmin) return;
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
        throw new Error('Povežite dokaz tačno s jednom osobom ili vezom');
      }
      if (!title && !description && !reference) throw new Error('Tekst dokaza je obavezan');
      const input: Record<string, unknown> = {
        evidenceId: `synthetic-evidence-${Date.now()}`,
        kind,
        title: title || undefined,
        description: description || undefined,
        reference: reference || undefined,
        subjectPersonId: personId || undefined,
        subjectRelationshipId: relationshipId || undefined
      };
      if (kind === 'primary_source') input.reference = reference || title || description;
      else if (kind === 'record') input.recordReference = reference || title || description;
      else if (kind === 'unconfirmed_claim') input.claim = description || reference || title;
      else throw new Error('Tip dokaza nije podržan');
      await writeEvidence(input, user.uid);
      form.reset();
      await refreshData(user, appUser);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Dokaz se ne može dodati');
    }
  }

  async function runSearch(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!isAdmin && appUser?.status !== 'active') return;
    try {
      setResults(await searchPeople(query));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Pretraga nije uspjela');
    }
  }

  async function downloadExport(kind: 'bundle' | 'gedcom'): Promise<void> {
    if (!user || !isAdmin) return;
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
      if (!response.ok) throw new Error(await response.text());
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = kind === 'bundle'
        ? 'roots-lossless-bundle.json'
        : 'roots-gedcom-loss-report.zip';
      anchor.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Izvoz nije uspio');
    }
  }

  const submissionPanel = (
    <SubmissionPanel
      persons={scope.persons.map((person) => ({
        personId: String(person.personId ?? ''),
        displayName: String(person.displayName ?? person.name ?? person.personId ?? '')
      }))}
      currentUserUid={user?.uid ?? ''}
      isAdmin={isAdmin}
      onPromoted={() => { if (user && appUser) void refreshData(user, appUser); }}
    />
  );

  if (booting) {
    return <CinematicLoader onComplete={() => setBooting(false)} />;
  }
  if (authLoading || profileLoading || authActionLoading) {
    return (
      <main className="atlas-auth-loading" role="status" aria-live="polite">
        <BrandLogo className="atlas-brand-mark" />
        <strong>Porodica</strong>
        <span>Učitavanje arhivskog pristupa…</span>
      </main>
    );
  }
  if (!user) {
    return (
      <AuthGate
        theme={theme}
        onToggleTheme={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
        onLogin={login}
        onSignup={signup}
      />
    );
  }
  if (!appUser) {
    return (
      <AccessStatus
        status="missing"
        theme={theme}
        onToggleTheme={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
        onSignOut={signOutUser}
      />
    );
  }
  if (appUser.status === 'pending') {
    return (
      <AccessStatus
        status="pending"
        displayName={appUser.displayName}
        theme={theme}
        onToggleTheme={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
        onSignOut={signOutUser}
        onCheckStatus={checkStatus}
      />
    );
  }
  if (appUser.status !== 'active') {
    return (
      <AccessStatus
        status={appUser.status}
        displayName={appUser.displayName}
        theme={theme}
        onToggleTheme={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
        onSignOut={signOutUser}
      />
    );
  }

  return (
    <AtlasHome
      scope={scope}
      user={user}
      appUser={appUser}
      theme={theme}
      onToggleTheme={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
      message={message}
      query={query}
      setQuery={setQuery}
      results={results}
      submissionPanel={submissionPanel}
      onSignOut={signOutUser}
      onAddPerson={addPerson}
      onAddRelationship={addRelationship}
      onAddEvidence={addEvidence}
      onSearch={runSearch}
      onDownloadExport={downloadExport}
      onPromoted={() => { if (user && appUser) void refreshData(user, appUser); }}
    />
  );
}
