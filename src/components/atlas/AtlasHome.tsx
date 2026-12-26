'use client';

import { useMemo, useState, type FormEvent, type ReactNode } from 'react';
import type { User } from 'firebase/auth';
import type { CanonicalScope } from '../../export/bundle';
import type { AppUserRecord } from '../../lib/governance';
import AdminWorkspace from '../admin/AdminWorkspace';
import CountUp from '../admin/CountUp';
import EvidenceCarousel from './EvidenceCarousel';
import RevealText from './RevealText';
import SafeMediaImage from './SafeMediaImage';
import ExportWorkspace from './ExportWorkspace';
import AtlasHeader, { type AtlasWorkspace } from './AtlasHeader';
import NavOverlay from './NavOverlay';
import VerificationSeal from './VerificationSeal';
import LegalFooter from './LegalFooter';
import FamilyAtlas, {
  type AtlasFocusRequest,
  type AtlasTheme
} from './FamilyAtlas';
import {
  evidenceDescription,
  evidenceKindLabel,
  evidenceTitle,
  confidenceBadgeText,
  filterAtlasPeople,
  getAtlasBranches,
  getOldestFamilyPersonWithDate,
  mapAtlasPeople,
  mapAtlasRelationships,
  mediaForEvidence,
  mediaForPerson,
  normalizeAtlasText,
  type AtlasRecord
} from './atlasModel';

export interface AtlasHomeProps {
  scope: CanonicalScope;
  user: User | null;
  appUser: AppUserRecord;
  theme: AtlasTheme;
  onToggleTheme: () => void;
  message: string;
  query: string;
  setQuery: (value: string) => void;
  results: AtlasRecord[];
  submissionPanel: ReactNode;
  onSignOut: () => void | Promise<void>;
  onAddPerson: (event: FormEvent<HTMLFormElement>) => void | Promise<void>;
  onAddRelationship: (event: FormEvent<HTMLFormElement>) => void | Promise<void>;
  onAddEvidence: (event: FormEvent<HTMLFormElement>) => void | Promise<void>;
  onSearch: (event: FormEvent<HTMLFormElement>) => void | Promise<void>;
  onDownloadExport: (kind: 'bundle' | 'gedcom') => void | Promise<void>;
  onPromoted: () => void | Promise<void>;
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
  appUser,
  theme,
  onToggleTheme,
  message,
  query,
  setQuery,
  results,
  submissionPanel,
  onSignOut,
  onAddPerson,
  onAddRelationship,
  onAddEvidence,
  onSearch,
  onDownloadExport,
  onPromoted
}: AtlasHomeProps) {
  const [workspace, setWorkspace] = useState<AtlasWorkspace>('atlas');
  const [navOpen, setNavOpen] = useState(false);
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
  const oldestEntry = useMemo(
    () => getOldestFamilyPersonWithDate(people, scope.evidence, atlasRelationships),
    [people, scope.evidence, atlasRelationships]
  );
  const oldestPerson = oldestEntry?.person ?? null;
  const oldestDate = oldestEntry?.date.date ?? '';
  const oldestPortrait = useMemo(
    () => oldestPerson
      ? mediaForPerson(scope.evidence, oldestPerson, atlasRelationships).find((item) => item.kind === 'image') ?? null
      : null,
    [atlasRelationships, oldestPerson, scope.evidence]
  );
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
  const isAdmin = appUser.role === 'admin' && appUser.status === 'active';
  const roleLabel = isAdmin ? 'Vlasnik / Administrator' : 'Aktivni član';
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

  function requestTree(request: Omit<AtlasFocusRequest, 'requestId'>): void {
    setFocusRequest({ ...request, requestId: Date.now() });
    window.setTimeout(() => {
      document.getElementById('atlas-tree')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 0);
  }

  function navigateFromOverlay(workspace: AtlasWorkspace, section?: 'home' | 'tree' | 'archive' | 'gallery'): void {
    setWorkspace(workspace);
    setNavOpen(false);
    if (workspace !== 'atlas') return;
    const target = section === 'tree'
      ? 'atlas-tree'
      : section === 'archive'
        ? 'atlas-archive'
        : section === 'gallery'
          ? 'atlas-gallery'
          : 'atlas-home';
    window.setTimeout(() => {
      document.getElementById(target)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 0);
  }

  function personOptionLabel(person: AtlasRecord): string {
    return `${String(person.displayName ?? person.name ?? 'Nerešena osoba')} (${String(person.personId ?? '')})`;
  }

  function relationshipOptionLabel(relationship: AtlasRecord): string {
    const from = String(relationship.fromPersonId ?? relationship.fromId ?? 'nepoznato');
    const to = String(relationship.toPersonId ?? relationship.toId ?? 'nepoznato');
    return `${String(relationship.relationshipId ?? '')} (${from} → ${to})`;
  }

  return (
    <div className="atlas-app" data-theme={theme}>
      <AtlasHeader
        roleLabel={roleLabel}
        isAdmin={isAdmin}
        signedIn={Boolean(user)}
        theme={theme}
        onToggleTheme={onToggleTheme}
        onOpenNav={() => setNavOpen(true)}
        onNavigateAtlas={() => navigateFromOverlay('atlas', 'home')}
        onNavigateAdmin={() => setWorkspace('admin')}
        onSignOut={onSignOut}
      />
      <NavOverlay
        open={navOpen}
        isAdmin={isAdmin}
        theme={theme}
        onClose={() => setNavOpen(false)}
        onToggleTheme={onToggleTheme}
        onNavigate={navigateFromOverlay}
        onSignOut={onSignOut}
      />
      {friendlyMessage ? <p className="atlas-message no-print" role="alert">{friendlyMessage}</p> : null}

      {workspace === 'admin' && isAdmin ? (
        <AdminWorkspace
          currentUser={user!}
          appUser={appUser}
          onBack={() => setWorkspace('atlas')}
          onExport={() => setWorkspace('exports')}
          onPromoted={onPromoted}
        />
      ) : workspace === 'exports' && isAdmin ? (
        <ExportWorkspace
          scope={scope}
          canExport={isAdmin}
          onDownloadExport={onDownloadExport}
          onBack={() => setWorkspace('atlas')}
        />
      ) : (
        <>
      <main className="atlas-bento" id="atlas-home">
        <section className="atlas-card atlas-hero atlas-span-7">
          <div className="atlas-hero-grid">
            <div className="atlas-hero-copy-block">
              <span className="atlas-eyebrow">Porodični arhiv · Digitalni muzej</span>
              <h1><RevealText>{oldestPerson ? oldestPerson.name : 'Priče koje ostaju'}</RevealText></h1>
              <p className="atlas-hero-lead">
                {oldestPerson
                  ? `${oldestDate || oldestPerson.birth || 'Nepoznat datum'} · ${oldestPerson.birthPlace || 'Nepoznata lokacija'}`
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
                Otvori Atlas
              </button>
            </div>
            <div className="atlas-hero-portrait-wrap" aria-label="Monogram najstarijeg pretka">
              <div className="atlas-hero-portrait" aria-hidden="true">
                <SafeMediaImage
                  item={oldestPortrait}
                  alt=""
                  className="atlas-hero-photo"
                  fallback={oldestPerson ? personInitials(oldestPerson.name) : 'P'}
                />
              </div>
              <span className="atlas-mono">Najstariji potvrđeni član · Burger / Mulalić</span>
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
              <option value="placeholder">Nerešene osobe</option>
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
            <p className="atlas-muted"><CountUp value={results.length} /> projekcija · <CountUp value={filteredPeople.length} /> osoba u trenutnom pogledu</p>
          )}
        </section>

        <section className="atlas-card atlas-branches atlas-span-4">
          <span className="atlas-eyebrow">Istaknute grane</span>
          <h2>Porodične linije</h2>
          {atlasBranches.length === 0 ? <p className="atlas-muted">Grane će se pojaviti nakon prvih veza.</p> : (
            <div className="atlas-branch-list">
              {atlasBranches.slice(0, 4).map((branch) => (
                <button type="button" key={branch.id} onClick={() => requestTree({ branchId: branch.id })}>
                  <span>{branch.label}</span><small className="atlas-mono"><CountUp value={branch.personIds.length} /> osoba</small>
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
            <div><dt>Osobe</dt><dd className="atlas-mono"><CountUp value={scope.persons.length} /></dd></div>
            <div><dt>Veze</dt><dd className="atlas-mono"><CountUp value={scope.relationships.length} /></dd></div>
            <div><dt>Dokazi</dt><dd className="atlas-mono"><CountUp value={scope.evidence.length} /></dd></div>
            <div><dt>Projekcije pretrage</dt><dd className="atlas-mono"><CountUp value={scope.searchProjections.length} /></dd></div>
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
          onToggleTheme={onToggleTheme}
          focusRequest={focusRequest}
        />
      </div>

      <section className="atlas-archive no-print" id="atlas-archive" aria-label="Arhiv i dokumenti">
        <div className="atlas-section-heading">
          <div><span className="atlas-eyebrow">Arhiv i dokumenti</span><h2>Pregled zapisa</h2></div>
          <p>Sintetički podaci · bez produkcijske Firebase zavisnosti u PoC okruženju</p>
        </div>
        {isAdmin ? (
        <div className="atlas-tool-grid">
          <details className="atlas-tool-card">
            <summary>Dodaj sintetičku osobu</summary>
            <form onSubmit={onAddPerson} className="atlas-form">
              <label>Ime i prezime<input name="displayName" type="text" /></label>
              <label className="atlas-check"><input name="isLiving" type="checkbox" defaultChecked /> Status života</label>
              <label className="atlas-check"><input name="placeholder" type="checkbox" /> neriješena osoba</label>
              <button type="submit" className="atlas-button atlas-button-primary" disabled={!isAdmin}>Dodaj osobu</button>
            </form>
          </details>
          <details className="atlas-tool-card">
            <summary>Dodaj usmjerenu vezu</summary>
            <form onSubmit={onAddRelationship} className="atlas-form">
              <input name="fromPersonId" placeholder="ID prve osobe" required />
              <input name="toPersonId" placeholder="ID druge osobe" required />
              <select name="direction" defaultValue="parent_to_child">
                <option value="parent_to_child">roditelj → dijete</option>
                <option value="child_to_parent">dijete → roditelj</option>
              </select>
              <input name="role" defaultValue="parent" required />
              <input name="relationshipType" defaultValue="biological" required />
              <select name="cardinality" defaultValue="one-to-one">
                <option value="one-to-one">jedan-na-jedan</option>
                <option value="one-to-many">jedan-na-više</option>
                <option value="many-to-many">više-na-više</option>
              </select>
              <button type="submit" className="atlas-button atlas-button-primary" disabled={!isAdmin}>Dodaj vezu</button>
            </form>
          </details>
          <details className="atlas-tool-card">
            <summary>Dodaj dokaz</summary>
            <form onSubmit={onAddEvidence} className="atlas-form">
              <label>Tip dokaza
                <select name="kind" defaultValue="primary_source">
                  <option value="primary_source">Primarni izvor</option>
                  <option value="record">Dokumentarni zapis</option>
                  <option value="unconfirmed_claim">Nepotvrđena tvrdnja</option>
                </select>
              </label>
              <label>Naslov<input name="title" type="text" /></label>
              <label>Opis<textarea name="description" rows={3} /></label>
              <label>Referenca / tvrdnja / referenca zapisa<input name="reference" type="text" /></label>
              <label>Person
                <select name="personId" defaultValue="">
                  <option value="">Bez osobe</option>
                  {scope.persons.map((person, index) => <option key={String(person.personId ?? index)} value={String(person.personId ?? '')}>{personOptionLabel(person)}</option>)}
                </select>
              </label>
              <label>Relationship
                <select name="relationshipId" defaultValue="">
                  <option value="">Bez veze</option>
                  {scope.relationships.map((relationship, index) => <option key={String(relationship.relationshipId ?? index)} value={String(relationship.relationshipId ?? '')}>{relationshipOptionLabel(relationship)}</option>)}
                </select>
              </label>
              <button type="submit" className="atlas-button atlas-button-primary" disabled={!isAdmin}>Dodaj dokaz</button>
            </form>
          </details>
        </div>
        ) : null}

        <div className={`atlas-archive-columns${isAdmin ? '' : ' atlas-archive-columns-single'}`}>
          <section className="atlas-tool-card" id="atlas-gallery">
            <div className="atlas-section-heading"><h3>Arhiv dokaza</h3><span className="atlas-mono">{scope.evidence.length} zapisa</span></div>
            {scope.evidence.length === 0 ? <p className="atlas-muted">Nema sintetičkih dokaza.</p> : (
              <div className="atlas-evidence-list">
                {scope.evidence.map((item, index) => (
                  <article className="atlas-evidence-row" key={String(item.evidenceId ?? index)}>
                    <div className="atlas-badge-row">
                      <span className={`atlas-badge ${item.kind === 'unconfirmed_claim' ? 'atlas-badge-warning' : 'atlas-badge-neutral'}`}>{evidenceKindLabel(item)}</span>
                      {item.confidenceLabel ? <span className="atlas-badge atlas-badge-confidence">{confidenceBadgeText(item.confidenceLabel)}</span> : null}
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
          {isAdmin ? (
          <section className="atlas-tool-card atlas-export-card">
            <div className="atlas-section-heading"><h3>Izvoz</h3><span className="atlas-eyebrow">OD-16A</span></div>
            <p>Kanonski JSON bundle bez gubitaka i sekundarni GEDCOM izvoz sa loss-report manifestom.</p>
            <div className="atlas-button-row">
              <button type="button" className="atlas-button atlas-button-primary" onClick={() => void onDownloadExport('bundle')} disabled={!isAdmin}>Preuzmi JSON bundle bez gubitaka</button>
              <button type="button" className="atlas-button atlas-button-ghost" onClick={() => void onDownloadExport('gedcom')} disabled={!isAdmin}>Preuzmi GEDCOM + loss-report.json</button>
            </div>
            <div className="atlas-canonical-counts">
              <span className="atlas-eyebrow">Brojači kanonskog opsega</span>
              <p className="atlas-mono">Osobe: {scope.persons.length}; veze: {scope.relationships.length}; dokazi: {scope.evidence.length}; projekcije: {scope.searchProjections.length}</p>
            </div>
          </section>
          ) : null}
        </div>
        <div className="atlas-submissions">{submissionPanel}</div>
      </section>
        </>
      )}

      <LegalFooter />
    </div>
  );
}
