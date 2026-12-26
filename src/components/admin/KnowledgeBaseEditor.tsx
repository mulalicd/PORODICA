'use client';

import { useState, type DragEvent, type FormEvent } from 'react';
import type { User } from 'firebase/auth';
import {
  CONFIDENCE_OPTIONS,
  diffKnowledgeBase,
  parseKnowledgeBase,
  type ConfidenceKey,
  type KnowledgeDiff,
  type KnowledgeImport
} from '../../lib/knowledgeBase';
import {
  importKnowledgeBase as applyKnowledgeImport,
  saveAdminPerson,
  saveAdminRelationship,
  uploadAdminPhoto
} from '../../lib/knowledgeBaseStore';
import type { AdminOverview } from '../../lib/admin';

interface KnowledgeBaseEditorProps {
  currentUser: User;
  overview: AdminOverview;
  onChanged: () => void | Promise<void>;
}

type EditorMode = 'person' | 'relationship' | 'import';

function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function personLabel(record: Record<string, unknown>): string {
  const name = text(record.displayName) || text(record.name) || text(record.personId);
  return `${name} (${text(record.personId)})`;
}

function confidenceLabel(key: ConfidenceKey): string {
  return CONFIDENCE_OPTIONS.find((option) => option.key === key)?.label ?? CONFIDENCE_OPTIONS[5].label;
}

function actionCount(diff: KnowledgeDiff | null, group: keyof KnowledgeDiff, action: 'create' | 'update' | 'unchanged'): number {
  return diff?.[group].filter((change) => change.action === action).length ?? 0;
}

function actionLabel(action: 'create' | 'update' | 'unchanged'): string {
  if (action === 'create') return 'Nova';
  if (action === 'update') return 'Izmjena';
  return 'Nepromijenjeno';
}

export default function KnowledgeBaseEditor({ currentUser, overview, onChanged }: KnowledgeBaseEditorProps) {
  const [mode, setMode] = useState<EditorMode>('person');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [photo, setPhoto] = useState<File | null>(null);
  const [person, setPerson] = useState({
    displayName: '',
    birth: '',
    death: '',
    livingStatus: 'unknown',
    confidence: 'unknown' as ConfidenceKey,
    family: '',
    biography: '',
    burialPlot: ''
  });
  const [relationship, setRelationship] = useState({
    fromPersonId: '',
    toPersonId: '',
    relationshipType: 'marriage',
    marriageDate: '',
    marriagePlace: '',
    status: '',
    confidence: 'unknown' as ConfidenceKey
  });
  const [importData, setImportData] = useState<KnowledgeImport | null>(null);
  const [diff, setDiff] = useState<KnowledgeDiff | null>(null);
  const [fileName, setFileName] = useState('');

  async function submitPerson(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const photoUrl = photo ? await uploadAdminPhoto(photo, currentUser.uid) : undefined;
      await saveAdminPerson({
        personId: `person-${Date.now()}`,
        displayName: person.displayName.trim(),
        birth: person.birth.trim() || undefined,
        death: person.death.trim() || undefined,
        isLiving: person.livingStatus === 'deceased' ? false : person.livingStatus === 'living' ? true : undefined,
        livingStatus: person.livingStatus,
        confidence: person.confidence,
        confidenceLabel: confidenceLabel(person.confidence),
        branchScope: person.family.trim() || undefined,
        family: person.family.trim() || undefined,
        biography: person.biography.trim() || undefined,
        burialPlot: person.burialPlot.trim() || undefined,
        cemetery: person.burialPlot.trim() || undefined,
        photoUrl
      }, currentUser.uid);
      setPerson({ displayName: '', birth: '', death: '', livingStatus: 'unknown', confidence: 'unknown', family: '', biography: '', burialPlot: '' });
      setPhoto(null);
      setMessage('Osoba je sačuvana i projekcija pretrage je sinkronizovana.');
      await onChanged();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Osoba nije sačuvana.');
    } finally {
      setBusy(false);
    }
  }

  async function submitRelationship(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const partner = relationship.relationshipType === 'marriage';
      await saveAdminRelationship({
        relationshipId: `relationship-${Date.now()}`,
        fromPersonId: relationship.fromPersonId,
        toPersonId: relationship.toPersonId,
        direction: 'parent_to_child',
        role: partner ? 'partner' : 'parent',
        relationshipType: relationship.relationshipType,
        cardinalityRuleId: partner ? 'one-to-one' : 'many-to-many',
        cardinalityRule: partner ? { min: 0, max: 1 } : { min: 0, max: null },
        marriageDate: relationship.marriageDate.trim() || undefined,
        marriagePlace: relationship.marriagePlace.trim() || undefined,
        status: relationship.status.trim() || undefined,
        confidence: relationship.confidence,
        confidenceLabel: confidenceLabel(relationship.confidence)
      }, currentUser.uid);
      setRelationship({ fromPersonId: '', toPersonId: '', relationshipType: 'marriage', marriageDate: '', marriagePlace: '', status: '', confidence: 'unknown' });
      setMessage('Veza je sačuvana.');
      await onChanged();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Veza nije sačuvana.');
    } finally {
      setBusy(false);
    }
  }

  async function readImport(file: File | undefined): Promise<void> {
    if (!file) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const parsed = parseKnowledgeBase(await file.text());
      setImportData(parsed);
      setDiff(diffKnowledgeBase(parsed, {
        persons: overview.persons,
        relationships: overview.relationships,
        evidence: overview.evidence
      }));
      setFileName(file.name);
    } catch (cause) {
      setImportData(null);
      setDiff(null);
      setError(cause instanceof Error ? cause.message : 'Fajl se ne može parsirati.');
    } finally {
      setBusy(false);
    }
  }

  function dropImport(event: DragEvent<HTMLDivElement>): void {
    event.preventDefault();
    void readImport(event.dataTransfer.files[0]);
  }

  async function applyImport(): Promise<void> {
    if (!importData) return;
    setBusy(true);
    setError('');
    try {
      const result = await applyKnowledgeImport(importData, currentUser.uid);
      setMessage(`Primljeno: ${result.persons} osoba, ${result.relationships} veza, ${result.evidence} dokaza. Nije bilo brisanja.`);
      if (result.projectionErrors.length > 0) setError(result.projectionErrors.join(' '));
      setImportData(null);
      setDiff(null);
      setFileName('');
      await onChanged();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Uvoz nije primijenjen.');
    } finally {
      setBusy(false);
    }
  }

  const changes = diff
    ? [...diff.persons, ...diff.relationships, ...diff.evidence]
    : [];

  return (
    <section className="atlas-knowledge-editor" aria-label="Uređivanje baze znanja">
      <div className="atlas-section-heading">
        <div><span className="atlas-eyebrow">Administrator · Baza znanja</span><h2>Uređivanje baze</h2></div>
        <p className="atlas-muted">Samo aktivni administrator. Uvoz prvo prikazuje pregled, a zatim spojeno upisuje bez brisanja.</p>
      </div>
      <div className="atlas-editor-tabs" role="tablist" aria-label="Način uređivanja">
        <button type="button" role="tab" aria-selected={mode === 'person'} className={mode === 'person' ? 'atlas-editor-tab atlas-editor-tab-active' : 'atlas-editor-tab'} onClick={() => setMode('person')}>Osoba</button>
        <button type="button" role="tab" aria-selected={mode === 'relationship'} className={mode === 'relationship' ? 'atlas-editor-tab atlas-editor-tab-active' : 'atlas-editor-tab'} onClick={() => setMode('relationship')}>Veza</button>
        <button type="button" role="tab" aria-selected={mode === 'import'} className={mode === 'import' ? 'atlas-editor-tab atlas-editor-tab-active' : 'atlas-editor-tab'} onClick={() => setMode('import')}>Uvoz Markdown / JSON</button>
      </div>
      {error ? <p className="atlas-message" role="alert">{error}</p> : null}
      {message ? <p className="atlas-notice" role="status">{message}</p> : null}

      {mode === 'person' ? (
        <form className="atlas-editor-form" onSubmit={submitPerson}>
          <div className="atlas-editor-grid">
            <label>Ime i prezime<input required value={person.displayName} onChange={(event) => setPerson({ ...person, displayName: event.target.value })} /></label>
            <label>Status života<select value={person.livingStatus} onChange={(event) => setPerson({ ...person, livingStatus: event.target.value })}><option value="unknown">Nepoznato</option><option value="living">Živa/živ</option><option value="deceased">Preminula/preminuo</option></select></label>
            <label>Datum rođenja<input value={person.birth} onChange={(event) => setPerson({ ...person, birth: event.target.value })} /></label>
            <label>Datum smrti<input value={person.death} onChange={(event) => setPerson({ ...person, death: event.target.value })} /></label>
            <label>Oznaka pouzdanosti<select value={person.confidence} onChange={(event) => setPerson({ ...person, confidence: event.target.value as ConfidenceKey })}>{CONFIDENCE_OPTIONS.map((option) => <option key={option.key} value={option.key}>{option.label}</option>)}</select></label>
            <label>Grana / porodica<input value={person.family} onChange={(event) => setPerson({ ...person, family: event.target.value })} /></label>
            <label>Groblje / parcela<input value={person.burialPlot} onChange={(event) => setPerson({ ...person, burialPlot: event.target.value })} /></label>
            <label>Fotografija<input type="file" accept="image/*" onChange={(event) => setPhoto(event.target.files?.[0] ?? null)} /></label>
          </div>
          <label>Kratka biografija<textarea rows={4} value={person.biography} onChange={(event) => setPerson({ ...person, biography: event.target.value })} /></label>
          <button type="submit" className="atlas-button atlas-button-primary" disabled={busy}>{busy ? 'Čuvanje…' : 'Sačuvaj osobu'}</button>
        </form>
      ) : null}

      {mode === 'relationship' ? (
        <form className="atlas-editor-form" onSubmit={submitRelationship}>
          <div className="atlas-editor-grid">
            <label>Prva osoba<select required value={relationship.fromPersonId} onChange={(event) => setRelationship({ ...relationship, fromPersonId: event.target.value })}><option value="">Odaberi osobu</option>{overview.persons.map((record) => <option key={text(record.personId)} value={text(record.personId)}>{personLabel(record)}</option>)}</select></label>
            <label>Druga osoba<select required value={relationship.toPersonId} onChange={(event) => setRelationship({ ...relationship, toPersonId: event.target.value })}><option value="">Odaberi osobu</option>{overview.persons.map((record) => <option key={text(record.personId)} value={text(record.personId)}>{personLabel(record)}</option>)}</select></label>
            <label>Tip veze<select value={relationship.relationshipType} onChange={(event) => setRelationship({ ...relationship, relationshipType: event.target.value })}><option value="marriage">Partneri / brak</option><option value="biological">Roditelj → dijete</option></select></label>
            <label>Datum braka<input value={relationship.marriageDate} onChange={(event) => setRelationship({ ...relationship, marriageDate: event.target.value })} /></label>
            <label>Mjesto braka<input value={relationship.marriagePlace} onChange={(event) => setRelationship({ ...relationship, marriagePlace: event.target.value })} /></label>
            <label>Status<input value={relationship.status} onChange={(event) => setRelationship({ ...relationship, status: event.target.value })} /></label>
            <label>Oznaka pouzdanosti<select value={relationship.confidence} onChange={(event) => setRelationship({ ...relationship, confidence: event.target.value as ConfidenceKey })}>{CONFIDENCE_OPTIONS.map((option) => <option key={option.key} value={option.key}>{option.label}</option>)}</select></label>
          </div>
          <button type="submit" className="atlas-button atlas-button-primary" disabled={busy}>{busy ? 'Čuvanje…' : 'Sačuvaj vezu'}</button>
        </form>
      ) : null}

      {mode === 'import' ? (
        <div className="atlas-editor-form">
          <div
            className="atlas-import-dropzone"
            onDragOver={(event) => event.preventDefault()}
            onDrop={dropImport}
          >
            <strong>Prevucite .md ili .json fajl ovdje</strong>
            <span>ili odaberite fajl s diska</span>
            <input type="file" accept=".md,.json,text/markdown,application/json" onChange={(event) => void readImport(event.target.files?.[0])} />
          </div>
          {fileName ? <p className="atlas-mono">Učitan: {fileName}</p> : null}
          {importData && diff ? (
            <div className="atlas-import-preview">
              <div className="atlas-kpi-grid">
                <article className="atlas-kpi-card"><span>Nove osobe</span><strong>{actionCount(diff, 'persons', 'create')}</strong></article>
                <article className="atlas-kpi-card"><span>Izmjene osoba</span><strong>{actionCount(diff, 'persons', 'update')}</strong></article>
                <article className="atlas-kpi-card"><span>Nove veze</span><strong>{actionCount(diff, 'relationships', 'create')}</strong></article>
                <article className="atlas-kpi-card"><span>Novi dokazi</span><strong>{actionCount(diff, 'evidence', 'create')}</strong></article>
              </div>
              <div className="atlas-import-changes">
                {changes.slice(0, 30).map((change) => <div key={`${change.action}-${change.id}`}><span className={`atlas-badge ${change.action === 'create' ? 'atlas-badge-private' : 'atlas-badge-warning'}`}>{actionLabel(change.action)}</span><span>{change.title}</span><code>{change.id}</code></div>)}
              </div>
              {importData.warnings.length > 0 ? <ul className="atlas-import-warnings">{importData.warnings.map((warning) => <li key={warning}>{warning}</li>)}</ul> : null}
              {importData.excludedFiles.length > 0 ? <p className="atlas-muted">Isključeni fajlovi: {importData.excludedFiles.join(', ')}</p> : null}
              <button type="button" className="atlas-button atlas-button-primary" disabled={busy} onClick={() => void applyImport()}>{busy ? 'Primena…' : 'Primijeni izmjene'}</button>
            </div>
          ) : <p className="atlas-muted">Nakon učitavanja vidjet ćete broj novih i izmijenjenih zapisa prije bilo kakvog upisa.</p>}
        </div>
      ) : null}
    </section>
  );
}
