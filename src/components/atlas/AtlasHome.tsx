'use client';

import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import type { User } from 'firebase/auth';
import type { CanonicalScope } from '../../export/bundle';
import EvidenceCarousel from './EvidenceCarousel';
import VerificationSeal from './VerificationSeal';
import FamilyAtlas, {
  type AtlasFocusRequest,
  type AtlasTheme
} from './FamilyAtlas';
import {
  evidenceDescription,
  evidenceKindLabel,
  evidenceTitle,
  filterAtlasPeople,
  getAtlasBranches,
  getOldestPerson,
  mapAtlasPeople,
  mapAtlasRelationships,
  mediaForEvidence,
  normalizeAtlasText,
  type AtlasRecord
} from './atlasModel';

export interface AtlasHomeProps {
  scope: CanonicalScope;
  user: User | null;
  mode: 'owner' | 'unauthorized';
  message: string;
  adminEmail: string;
  adminPassword: string;
  setAdminEmail: (value: string) => void;
  setAdminPassword: (value: string) => void;
  query: string;
  setQuery: (value: string) => void;
  results: AtlasRecord[];
  submissionPanel: ReactNode;
  onSignInAsAdmin: (event: FormEvent<HTMLFormElement>) => void | Promise<void>;
  onDemoViewer: () => void | Promise<void>;
  onSignOut: () => void | Promise<void>;
  onAddPerson: (event: FormEvent<HTMLFormElement>) => void | Promise<void>;
  onAddRelationship: (event: FormEvent<HTMLFormElement>) => void | Promise<void>;
  onAddEvidence: (event: FormEvent<HTMLFormElement>) => void | Promise<void>;
  onSearch: (event: FormEvent<HTMLFormElement>) => void | Promise<void>;
  onDownloadExport: (kind: 'bundle' | 'gedcom') => void | Promise<void>;
}

function personInitials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.charAt(0).toLocaleUpperCase('bs'))
    .join('');
}

export default function AtlasHome({
  scope,
  user,
  mode,
  message,
  adminEmail,
  adminPassword,
  setAdminEmail,
  setAdminPassword,
  query,
  setQuery,
  results,
  submissionPanel,
  onSignInAsAdmin,
  onDemoViewer,
  onSignOut,
  onAddPerson,
  onAddRelationship,
  onAddEvidence,
  onSearch,
  onDownloadExport
}: AtlasHomeProps) {
  const [theme, setTheme] = useState<AtlasTheme>('dark');
  const [filter, setFilter] = useState<'all' | 'living' | 'placeholder' | 'private'>('all');
  const [focusRequest, setFocusRequest] = useState<AtlasFocusRequest | null>(null);
  const people = useMemo(() => mapAtlasPeople(scope.persons), [scope.persons]);
  const atlasRelationships = useMemo(
    () => mapAtlasRelationships(scope.relationships),
    [scope.relationships]
  );
  const atlasBranches = useMemo(
    () => getAtlasBranches(people, atlasRelationships),
    [people, atlasRelationships]
  );
  const oldestPerson = useMemo(() => getOldestPerson(people), [people]);
  const filteredPeople = useMemo(
    () => filterAtlasPeople(people, query, filter),
    [people, query, filter]
  );
  const recentEvidence = useMemo(() => [...scope.evidence].reverse(), [scope.evidence]);
  const recentMedia = useMemo(() => mediaForEvidence(recentEvidence).slice(0, 6), [recentEvidence]);
  const recentRecords = useMemo(
    () => recentEvidence.filter((item) => mediaForEvidence([item]).length === 0),
    [recentEvidence]
  );
  const roleLabel = mode === 'owner'
    ? 'Owner / Admin'
    : user?.isAnonymous
      ? 'Unauthorized Viewer'
      : user
        ? 'Active Member'
        : 'Unauthorized Viewer';
  const friendlyMessage = message.length > 180
    ? 'Došlo je do greške. Provjerite unos i pokušajte ponovo.'
    : message;
  const evidenceMatches = useMemo(() => {
    const needle = normalizeAtlasText(query.trim());
    if (!needle) return [];
    return scope.evidence.filter((item) =>
      normalizeAtlasText(
        [evidenceTitle(item), evidenceDescription(item), String(item.location ?? ''), String(item.reference ?? '')].join(' ')
      ).includes(needle)
    );
  }, [query, scope.evidence]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  function requestTree(request: Omit<AtlasFocusRequest, 'requestId'>): void {
    setFocusRequest({ ...request, requestId: Date.now() });
    window.setTimeout(() => {
      document.getElementById('atlas-tree')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 0);
  }

  function personOptionLabel(person: AtlasRecord): string {
    return `${String(person.displayName ?? person.name ?? 'Unresolved Placeholder')} (${String(person.personId ?? '')})`;
  }

  function relationshipOptionLabel(relationship: AtlasRecord): string {
    const from = String(relationship.fromPersonId ?? relationship.fromId ?? 'unknown');
    const to = String(relationship.toPersonId ?? relationship.toId ?? 'unknown');
    return `${String(relationship.relationshipId ?? '')} (${from} → ${to})`;
  }

  return (
    <div className="atlas-app" data-theme={theme}>
      <header className="atlas-topbar no-print">
        <button type="button" className="atlas-brand" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}>
          <span className="atlas-brand-mark">R</span>
          <span><strong>ROOTS</strong><small>Porodica Mulalić</small></span>
        </button>
        <div className="atlas-topbar-actions">
          <span className={`atlas-role atlas-role-${mode}`}>{roleLabel}</span>
          <button type="button" className="atlas-theme-toggle" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>
            {theme === 'dark' ? 'Svijetla tema' : 'Tamna tema'}
          </button>
        </div>
        <form className="atlas-login" onSubmit={onSignInAsAdmin} aria-label="Prijava vlasnika">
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
            placeholder="Lozinka"
            value={adminPassword}
            onChange={(event) => setAdminPassword(event.target.value)}
            required
          />
          <button type="submit" className="atlas-button atlas-button-primary">Sign in as Owner</button>
        </form>
        <div className="atlas-demo-actions">
          <button type="button" className="atlas-button atlas-button-ghost" onClick={() => void onDemoViewer()}>Sign in as Unauthorized Viewer</button>
          <button type="button" className="atlas-button atlas-button-ghost" onClick={() => void onSignOut()} disabled={!user}>Sign out</button>
        </div>
      </header>
      {friendlyMessage ? <p className="atlas-message no-print" role="alert">{friendlyMessage}</p> : null}

      <main className="atlas-bento">
        <section className="atlas-card atlas-hero atlas-span-7">
          <div className="atlas-hero-grid">
            <div className="atlas-hero-copy-block">
              <span className="atlas-eyebrow">Porodični arhiv · Digitalni muzej</span>
              <h1>{oldestPerson ? oldestPerson.name : 'Priče koje ostaju'}</h1>
              <p className="atlas-hero-lead">
                {oldestPerson
                  ? `${oldestPerson.birth || 'Nepoznat datum'} · ${oldestPerson.birthPlace || 'Nepoznata lokacija'}`
                  : 'Mjesto za najstarijeg pretka, dok se arhiv postepeno popunjava.'}
              </p>
              <p className="atlas-hero-copy">
                {oldestPerson && (oldestPerson.record.description || oldestPerson.record.biography)
                  ? String(oldestPerson.record.description ?? oldestPerson.record.biography)
                  : 'Miran, arhivski pogled na porodične veze, dokumente i izvore. Svaki zapis zadržava svoju provenijenciju.'}
              </p>
              <button
                type="button"
                className="atlas-button atlas-button-primary atlas-hero-cta"
                disabled={atlasBranches.length === 0}
                onClick={() => requestTree(atlasBranches[0] ? { branchId: atlasBranches[0].id } : {})}
              >
                Otvori Atlas →
              </button>
            </div>
            <div className="atlas-hero-portrait-wrap" aria-label="Monogram najstarijeg pretka">
              <div className="atlas-hero-portrait" aria-hidden="true">
                {oldestPerson ? personInitials(oldestPerson.name) : 'R'}
              </div>
              <span className="atlas-mono">Najstariji zapis · Porodica Mulalić</span>
            </div>
          </div>
        </section>

        <section className="atlas-card atlas-quick-search atlas-span-5">
          <span className="atlas-eyebrow">Brza pretraga</span>
          <h2>Pronađi zapis</h2>
          <form onSubmit={onSearch} className="atlas-search-form">
            <label htmlFor="atlas-person-search">Ime, mjesto ili dokument</label>
            <div className="atlas-search-row">
              <input
                id="atlas-person-search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Pretraži arhiv…"
              />
              <button type="submit" className="atlas-button atlas-button-primary" disabled={!user}>Pretraži</button>
            </div>
            <select aria-label="Filter osoba" value={filter} onChange={(event) => setFilter(event.target.value as typeof filter)}>
              <option value="all">Sve osobe</option>
              <option value="living">Žive osobe</option>
              <option value="placeholder">Unresolved placeholderi</option>
              <option value="private">Privatni zapisi</option>
            </select>
          </form>
          {query ? (
            <div className="atlas-search-results">
              {filteredPeople.slice(0, 4).map((person) => (
                <button type="button" key={person.id} onClick={() => requestTree({ personId: person.id })}>
                  <strong>{person.name}</strong><span className="atlas-mono">{person.id}</span>
                </button>
              ))}
              {evidenceMatches.slice(0, 3).map((item, index) => (
                <div className="atlas-search-evidence" key={String(item.evidenceId ?? index)}>
                  <span className="atlas-badge atlas-badge-neutral">{evidenceKindLabel(item)}</span>
                  <span>{evidenceTitle(item)}</span>
                </div>
              ))}
              {filteredPeople.length === 0 && evidenceMatches.length === 0 ? <p className="atlas-muted">Nema podudaranja.</p> : null}
            </div>
          ) : (
            <p className="atlas-muted">{results.length} projekcija · {filteredPeople.length} osoba u trenutnom pogledu</p>
          )}
        </section>

        <section className="atlas-card atlas-branches atlas-span-4">
          <span className="atlas-eyebrow">Istaknute grane</span>
          <h2>Porodične linije</h2>
          {atlasBranches.length === 0 ? <p className="atlas-muted">Grane će se pojaviti nakon prvih veza.</p> : (
            <div className="atlas-branch-list">
              {atlasBranches.slice(0, 4).map((branch) => (
                <button type="button" key={branch.id} onClick={() => requestTree({ branchId: branch.id })}>
                  <span>{branch.label}</span><small className="atlas-mono">{branch.personIds.length} osoba</small>
                </button>
              ))}
            </div>
          )}
        </section>

        <section className="atlas-card atlas-recent atlas-span-4">
          <span className="atlas-eyebrow">Nedavno dodati dokazi</span>
          <h2>Arhivska polica</h2>
          <EvidenceCarousel records={recentRecords} items={recentMedia} compact autoPlay label="Nedavno dodati dokazi" />
        </section>

        <section className="atlas-card atlas-metadata atlas-span-4">
          <span className="atlas-eyebrow">Arhivski metapodaci</span>
          <h2>Kanonski opseg</h2>
          <dl className="atlas-metadata-list">
            <div><dt>persons</dt><dd className="atlas-mono">{scope.persons.length}</dd></div>
            <div><dt>relationships</dt><dd className="atlas-mono">{scope.relationships.length}</dd></div>
            <div><dt>evidence</dt><dd className="atlas-mono">{scope.evidence.length}</dd></div>
            <div><dt>searchProjections</dt><dd className="atlas-mono">{scope.searchProjections.length}</dd></div>
          </dl>
          <p className="atlas-mono atlas-metadata-foot">ACTA NON VERBA · OD-01 · OD-09 · OD-10 · OD-12 · OD-16A</p>
        </section>
      </main>

      <div id="atlas-tree" className="atlas-tree-anchor">
        <FamilyAtlas
          persons={scope.persons}
          relationships={scope.relationships}
          evidence={scope.evidence}
          theme={theme}
          onToggleTheme={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
          focusRequest={focusRequest}
        />
      </div>

      <section className="atlas-archive no-print" aria-label="Arhivski alati">
        <div className="atlas-section-heading">
          <div><span className="atlas-eyebrow">Arhivski alati</span><h2>Upravljanje zapisima</h2></div>
          <p>Sintetički podaci · bez live Firebase zavisnosti u PoC okruženju</p>
        </div>
        <div className="atlas-tool-grid">
          <details className="atlas-tool-card">
            <summary>Add synthetic person</summary>
            <form onSubmit={onAddPerson} className="atlas-form">
              <label>Display name<input name="displayName" type="text" /></label>
              <label className="atlas-check"><input name="isLiving" type="checkbox" defaultChecked /> isLiving</label>
              <label className="atlas-check"><input name="placeholder" type="checkbox" /> unresolved placeholder</label>
              <button type="submit" className="atlas-button atlas-button-primary" disabled={!user || mode !== 'owner'}>Add person</button>
            </form>
          </details>
          <details className="atlas-tool-card">
            <summary>Add directed relationship</summary>
            <form onSubmit={onAddRelationship} className="atlas-form">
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
              <button type="submit" className="atlas-button atlas-button-primary" disabled={!user || mode !== 'owner'}>Add relationship</button>
            </form>
          </details>
          <details className="atlas-tool-card">
            <summary>Add evidence</summary>
            <form onSubmit={onAddEvidence} className="atlas-form">
              <label>Evidence type
                <select name="kind" defaultValue="primary_source">
                  <option value="primary_source">Primary source</option>
                  <option value="record">Record</option>
                  <option value="unconfirmed_claim">Unconfirmed claim</option>
                </select>
              </label>
              <label>Title<input name="title" type="text" /></label>
              <label>Description<textarea name="description" rows={3} /></label>
              <label>Reference / claim / record reference<input name="reference" type="text" /></label>
              <label>Person
                <select name="personId" defaultValue="">
                  <option value="">No person</option>
                  {scope.persons.map((person, index) => <option key={String(person.personId ?? index)} value={String(person.personId ?? '')}>{personOptionLabel(person)}</option>)}
                </select>
              </label>
              <label>Relationship
                <select name="relationshipId" defaultValue="">
                  <option value="">No relationship</option>
                  {scope.relationships.map((relationship, index) => <option key={String(relationship.relationshipId ?? index)} value={String(relationship.relationshipId ?? '')}>{relationshipOptionLabel(relationship)}</option>)}
                </select>
              </label>
              <button type="submit" className="atlas-button atlas-button-primary" disabled={!user || mode !== 'owner'}>Add evidence</button>
            </form>
          </details>
        </div>

        <div className="atlas-archive-columns">
          <section className="atlas-tool-card">
            <div className="atlas-section-heading"><h3>Evidence arhiv</h3><span className="atlas-mono">{scope.evidence.length} zapisa</span></div>
            {scope.evidence.length === 0 ? <p className="atlas-muted">Nema sintetičkih dokaza.</p> : (
              <div className="atlas-evidence-list">
                {scope.evidence.map((item, index) => (
                  <article className="atlas-evidence-row" key={String(item.evidenceId ?? index)}>
                    <div className="atlas-badge-row">
                      <span className={`atlas-badge ${item.kind === 'unconfirmed_claim' ? 'atlas-badge-warning' : 'atlas-badge-neutral'}`}>{evidenceKindLabel(item)}</span>
                      <VerificationSeal compact />
                    </div>
                    <strong>{evidenceTitle(item)}</strong>
                    <p>{evidenceDescription(item)}</p>
                    <small className="atlas-mono">{String(item.subjectPersonId ?? item.subjectRelationshipId ?? '')}</small>
                  </article>
                ))}
              </div>
            )}
          </section>
          <section className="atlas-tool-card atlas-export-card">
            <div className="atlas-section-heading"><h3>Export</h3><span className="atlas-eyebrow">OD-16A</span></div>
            <p>Lossless canonical bundle i sekundarni GEDCOM export sa loss-report manifestom.</p>
            <div className="atlas-button-row">
              <button type="button" className="atlas-button atlas-button-primary" onClick={() => void onDownloadExport('bundle')} disabled={!user || mode !== 'owner'}>Download Lossless JSON Bundle</button>
              <button type="button" className="atlas-button atlas-button-ghost" onClick={() => void onDownloadExport('gedcom')} disabled={!user || mode !== 'owner'}>Download GEDCOM + loss-report.json</button>
            </div>
            <div className="atlas-canonical-counts">
              <span className="atlas-eyebrow">Canonical scope counts</span>
              <p className="atlas-mono">Persons: {scope.persons.length}; relationships: {scope.relationships.length}; evidence: {scope.evidence.length}; projections: {scope.searchProjections.length}</p>
            </div>
          </section>
        </div>
        <div className="atlas-submissions">{submissionPanel}</div>
      </section>

      <footer className="atlas-footer no-print">
        <span>ROOTS · Digitalni porodični atlas</span>
        <span className="atlas-mono">Porodica Mulalić · Acta non verba</span>
      </footer>
    </div>
  );
}
