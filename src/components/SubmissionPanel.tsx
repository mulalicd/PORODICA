'use client';

import { useState, type ChangeEvent, type CSSProperties, type FormEvent, useEffect } from 'react';
import {
  validateSubmissionInput,
  type SubmissionRecord,
  type SubmissionStatus
} from '../lib/governance';
import { collection,
  doc,
  getDocs,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where, writeBatch } from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { db, storage } from '../lib/firebase';
import { friendlyError } from '../lib/ui';

interface PersonOption {
  personId: string;
  displayName: string;
}

export interface SubmissionPanelProps {
  persons: PersonOption[];
  currentUserUid: string;
  isAdmin: boolean;
  initialSubmissions?: SubmissionRecord[];
  onPromoted?: () => void | Promise<void>;
}

const panelStyle: CSSProperties = {
  display: 'grid',
  gap: '1rem',
  padding: '1rem',
  border: '1px solid #E6E0D6',
  borderRadius: '0.75rem',
  background: '#F8F5F0',
  marginTop: '1.5rem'
};

const gridStyle: CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(min(280px, 100%), 1fr))',
  gap: '1rem'
};

const cardStyle: CSSProperties = {
  display: 'grid',
  gap: '0.6rem',
  padding: '0.9rem',
  border: '1px solid #E6E0D6',
  borderRadius: '0.75rem',
  background: '#FCFBF9'
};

const inputStyle: CSSProperties = {
  width: '100%',
  padding: '0.45rem 0.65rem',
  border: '1px solid #E6E0D6',
  borderRadius: '0.5rem',
  fontSize: '0.9rem',
  background: '#FCFBF9'
};

const buttonStyle: CSSProperties = {
  padding: '0.45rem 0.8rem',
  borderRadius: '0.5rem',
  border: '1px solid #2C4035',
  background: '#2C4035',
  color: '#FCFBF9',
  fontSize: '0.85rem',
  fontWeight: 500,
  cursor: 'pointer'
};

const secondaryButtonStyle: CSSProperties = {
  ...buttonStyle,
  background: '#FCFBF9',
  color: '#1C1B18',
  borderColor: '#E6E0D6'
};

const badgeBase: CSSProperties = {
  display: 'inline-block',
  padding: '0.15rem 0.5rem',
  borderRadius: '999px',
  fontSize: '0.75rem',
  fontWeight: 500
};

function statusBadgeStyle(status: SubmissionStatus): CSSProperties {
  if (status === 'approved') {
    return { ...badgeBase, background: '#E7EEE8', color: '#2C4035' };
  }
  if (status === 'rejected') {
    return { ...badgeBase, background: '#F4E4E0', color: '#8F4F47' };
  }
  return { ...badgeBase, background: '#F1E8DC', color: '#8F6F47' };
}


function buildSearchTokens(displayName: string): string[] {
  const words = displayName
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
  const tokens = new Set<string>();
  for (const w of words) {
    for (let i = 1; i <= w.length; i++) {
      tokens.add(w.slice(0, i));
    }
  }
  return Array.from(tokens);
}

export default function SubmissionPanel({
  persons,
  currentUserUid,
  isAdmin,
  initialSubmissions = [],
  onPromoted
}: SubmissionPanelProps) {
  const [submissions, setSubmissions] = useState<SubmissionRecord[]>(initialSubmissions);
  const [targetPersonId, setTargetPersonId] = useState('FAMILY_GENERAL');
  const [proposedPersonName, setProposedPersonName] = useState('');
  const [category, setCategory] = useState<SubmissionRecord['category']>('photo');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [fileName, setFileName] = useState('');
  const [description, setDescription] = useState('');
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!currentUserUid) { setSubmissions([]); return; }
    let active = true;

    async function loadSubmissions() {
      try {
        const colRef = collection(db, 'submission_queue');
        const q = isAdmin
          ? query(colRef, orderBy('submittedAt', 'desc'))
          : query(colRef, where('submittedByUid', '==', currentUserUid));
        const snap = await getDocs(q);
        const rows = snap.docs.map((d) => d.data() as SubmissionRecord);
        rows.sort((a, b) => (b.submittedAt || '').localeCompare(a.submittedAt || ''));
        if (active) setSubmissions(rows);
      } catch (err) {
        if (active) {
          setError(friendlyError(err, 'Prijedloge trenutno nije moguće učitati.'));
        }
      }
    }

    loadSubmissions();
    return () => {
      active = false;
    };
  }, [currentUserUid, isAdmin]);


  const personNameMap = new Map(persons.map((p) => [p.personId, p.displayName]));

  function formatTarget(item: SubmissionRecord): string {
    if (item.targetPersonId === 'FAMILY_GENERAL') return 'Cijela porodica / Grupni zapis';
    if (item.targetPersonId === 'NEW_PERSON') {
      return `Novi član: ${item.proposedPersonName || 'nije navedeno'}`;
    }
    return personNameMap.get(item.targetPersonId) ?? item.targetPersonId;
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0] ?? null;
    setSelectedFile(file);
    if (file) {
      setFileName(file.name);
    }
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setNotice(null);

    const effectiveFileName = selectedFile ? selectedFile.name : fileName;
    const validationError = validateSubmissionInput({
      targetPersonId,
      proposedPersonName,
      description,
      fileName: effectiveFileName
    });
    if (validationError) {
      setError(validationError);
      return;
    }

    let uploadedUrl: string | undefined;
    if (selectedFile) {
      setUploading(true);
      try {
        if (process.env.NEXT_PUBLIC_USE_EMULATORS === 'true') {
          const body = new FormData();
          body.append('file', selectedFile);
          const res = await fetch('/api/submissions/upload', { method: 'POST', body });
          const data = await res.json();
          if (!res.ok) {
            setError(data.error || 'Upload nije uspio.');
            return;
          }
          uploadedUrl = data.url;
        } else {
          const safeName = selectedFile.name.replace(/[^a-zA-Z0-9._-]/g, '_');
          const fileRef = ref(
            storage,
            `submissions/${currentUserUid}/${Date.now()}_${safeName}`
          );
          await uploadBytes(fileRef, selectedFile, {
            contentType: selectedFile.type || 'application/octet-stream'
          });
          uploadedUrl = await getDownloadURL(fileRef);
        }
      } catch (err) {
        setError(friendlyError(err, 'Greška pri uploadu fajla.'));
        return;
      } finally {
        setUploading(false);
      }
    }

    const newRecord: SubmissionRecord = {
      submissionId: `sub-${Date.now()}`,
      submittedByUid: currentUserUid,
      targetPersonId: targetPersonId.trim(),
      proposedPersonName: targetPersonId === 'NEW_PERSON' ? proposedPersonName.trim() : undefined,
      description: description.trim(),
      fileName: effectiveFileName.trim(),
      fileRef: uploadedUrl,
      category,
      status: 'pending',
      createdAt: new Date().toISOString()
    };

    const cleanRecord = {
      ...newRecord,
      submittedAt: newRecord.submittedAt || new Date().toISOString()
    };
    if (cleanRecord.proposedPersonName === undefined) delete cleanRecord.proposedPersonName;
    if (cleanRecord.fileRef === undefined) delete cleanRecord.fileRef;

    try {
      await setDoc(doc(db, 'submission_queue', newRecord.submissionId), cleanRecord);
      setSubmissions((prev) => [cleanRecord, ...prev]);
    } catch (err) {
      setError(friendlyError(err, 'Prijedlog trenutno nije moguće sačuvati.'));
      return;
    }
    setSelectedFile(null);
    setFileName('');
    setDescription('');
    setProposedPersonName('');
    setNotice('Prijedlog i prilog su poslani i čekaju odobrenje administratora (status: pending).');
  }

  async function handleReview(submissionId: string, decision: 'approved' | 'rejected') {
    if (!isAdmin) return;
    const item = submissions.find((s) => s.submissionId === submissionId);
    if (!item) return;

    const now = new Date().toISOString();
    try {
      const batch = writeBatch(db);
      const subRef = doc(db, 'submission_queue', submissionId);

      if (decision === 'approved') {
        const suffix = submissionId.replace(/^sub-/, '');
        if (item.targetPersonId === 'NEW_PERSON' && item.proposedPersonName) {
          const personId = `p-sub-${suffix}`;
          const displayName = item.proposedPersonName.trim();
          const normalizedName = displayName
            .toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '');

          batch.set(doc(db, 'persons', personId), {
            personId,
            name: displayName,
            displayName,
            living: true,
            isLiving: true,
            visibility: 'private',
            placeholder: false,
            recordKind: 'person',
            ownerUid: currentUserUid,
            sourceSubmissionId: submissionId,
            updatedAt: now
          });

          batch.set(doc(db, 'searchProjections', personId), {
            projectionId: personId,
            entityId: personId,
            personId,
            ownerUid: currentUserUid,
            displayName,
            normalizedName,
            living: true,
            privacyClass: 'private',
            tokens: buildSearchTokens(displayName),
            updatedAt: now
          });

          batch.update(subRef, {
            status: 'approved',
            reviewedByUid: currentUserUid,
            reviewedAt: now,
            promotedEntityType: 'person',
            promotedEntityId: personId
          });
        } else {
          const evidenceId = `ev-sub-${suffix}`;
          const evData: Record<string, unknown> = {
            evidenceId,
            kind: 'unconfirmed_claim',
            type: 'unconfirmed_claim',
            evidenceType: 'unconfirmed_claim',
            title: item.fileName || item.description.slice(0, 60),
            description: item.description,
            reference: item.fileRef || '',
            ownerUid: currentUserUid,
            sourceSubmissionId: submissionId,
            createdAt: now
          };
          if (item.targetPersonId && item.targetPersonId !== 'FAMILY_GENERAL' && item.targetPersonId !== 'NEW_PERSON') {
            evData.personId = item.targetPersonId;
            evData.subjectPersonId = item.targetPersonId;
          }
          batch.set(doc(db, 'evidence', evidenceId), evData);

          batch.update(subRef, {
            status: 'approved',
            reviewedByUid: currentUserUid,
            reviewedAt: now,
            promotedEntityType: 'evidence',
            promotedEntityId: evidenceId
          });
        }
      } else {
        batch.update(subRef, {
          status: 'rejected',
          reviewedByUid: currentUserUid,
          reviewedAt: now
        });
      }

      await batch.commit();
      if (decision === 'approved') {
        await onPromoted?.();
      }
      setNotice(
        decision === 'approved'
          ? 'Prijedlog odobren i automatski upisan u kanonsku kolekciju.'
          : 'Prijedlog odbijen.'
      );
    } catch (err) {
      setError(friendlyError(err, 'Status prijedloga trenutno nije moguće ažurirati.'));
      return;
    }

    setSubmissions((prev) =>
      prev.map((s) =>
        s.submissionId === submissionId
          ? { ...s, status: decision, reviewedByUid: currentUserUid, reviewedAt: now }
          : s
      )
    );
  }

  const pendingCount = submissions.filter((s) => s.status === 'pending').length;

  return (
    <section aria-label="Moderation and submissions" style={panelStyle}>
      <div>
        <h2 style={{ margin: 0 }}>Prijedlozi i moderacija (OD-17)</h2>
        <p style={{ margin: '0.25rem 0 0', fontSize: '0.85rem', color: '#5C5852' }}>
          Uloga: <strong>{isAdmin ? 'Administrator (Davor Mulalić)' : 'Član'}</strong> · Prijedloga na čekanju: <strong>{pendingCount}</strong>
        </p>
      </div>

      <div style={gridStyle}>
        <form onSubmit={handleSubmit} style={cardStyle}>
          <h3 style={{ margin: 0, fontSize: '1rem' }}>Predloži sliku, dokument ili novog člana</h3>

          <label style={{ display: 'grid', gap: '0.25rem', fontSize: '0.85rem' }}>
            <span>Na koga se odnosi *</span>
            <select
              value={targetPersonId}
              onChange={(e) => setTargetPersonId(e.target.value)}
              style={inputStyle}
            >
              <option value="FAMILY_GENERAL">Cijela porodica / Grupna slika ili dokument</option>
              <option value="NEW_PERSON">Novi član porodice (nije još u stablu)</option>
              <optgroup label="Postojeće osobe u stablu">
                {persons.map((p) => (
                  <option key={p.personId} value={p.personId}>
                    {p.displayName} ({p.personId})
                  </option>
                ))}
              </optgroup>
            </select>
          </label>

          {targetPersonId === 'NEW_PERSON' && (
            <label style={{ display: 'grid', gap: '0.25rem', fontSize: '0.85rem' }}>
              <span>Ime i prezime predloženog novog člana *</span>
              <input
                type="text"
                value={proposedPersonName}
                onChange={(e) => setProposedPersonName(e.target.value)}
                placeholder="npr. Mustafa Mulalić (rođ. oko 1890)"
                style={inputStyle}
              />
            </label>
          )}

          <label style={{ display: 'grid', gap: '0.25rem', fontSize: '0.85rem' }}>
            <span>Kategorija</span>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as SubmissionRecord['category'])}
              style={inputStyle}
            >
              <option value="photo">Slika (photo)</option>
              <option value="document">Dokument (document)</option>
              <option value="correction">Ispravka podatka (correction)</option>
              <option value="other">Ostalo (other)</option>
            </select>
          </label>

          <label className="roots-dropzone" style={{ display: 'grid', gap: '0.25rem', fontSize: '0.85rem' }}>
            <span>Odaberi fajl (slika, PDF, dokument — maks. 20 MB)</span>
            <input
              type="file"
              accept=".jpg,.jpeg,.png,.gif,.webp,.pdf,.doc,.docx,.txt"
              onChange={handleFileChange}
              style={inputStyle}
            />
            {selectedFile && (
              <span style={{ fontSize: '0.78rem', color: '#5C5852' }}>
                Odabrano: {selectedFile.name} ({Math.round(selectedFile.size / 1024)} KB)
              </span>
            )}
          </label>

          <label style={{ display: 'grid', gap: '0.25rem', fontSize: '0.85rem' }}>
            <span>Naziv fajla / dokumenta *</span>
            <input
              type="text"
              value={fileName}
              onChange={(e) => setFileName(e.target.value)}
              placeholder="npr. MULALICI_GRUPNA_1955.jpg"
              style={inputStyle}
            />
          </label>

          <label style={{ display: 'grid', gap: '0.25rem', fontSize: '0.85rem' }}>
            <span>Opis (kontekst, izvor, veza sa porodicom) *</span>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
              placeholder="Navedite ko je na slici / dokumentu, približan datum i izvor..."
              style={inputStyle}
            />
          </label>

          {uploading && (
            <div className="roots-skeleton-grid" aria-label="Uploading submission">
              <div className="roots-skeleton" />
              <div className="roots-skeleton" />
            </div>
          )}
          {error && (
            <p role="alert" className="roots-alert roots-alert-error" style={{ margin: 0, fontSize: '0.85rem' }}>
              {error}
            </p>
          )}
          {notice && (
            <p role="status" className="roots-alert roots-alert-success" style={{ margin: 0, fontSize: '0.85rem' }}>
              {notice}
            </p>
          )}

          <button type="submit" disabled={uploading} style={buttonStyle}>
            {uploading ? 'Uploadujem...' : 'Pošalji prijedlog na odobrenje'}
          </button>
        </form>

        <div style={cardStyle}>
          <h3 style={{ margin: 0, fontSize: '1rem' }}>Admin Moderation Queue ({submissions.length})</h3>
          {submissions.length === 0 ? (
            <p className="roots-empty" style={{ margin: 0, fontSize: '0.85rem' }}>
              Trenutno nema poslanih prijedloga u redu čekanja.
            </p>
          ) : (
            <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: '0.6rem' }}>
              {submissions.map((item) => {
                const isImg = item.fileRef && /\.(jpg|jpeg|png|gif|webp)$/i.test(item.fileName);
                return (
                  <li
                    key={item.submissionId}
                    style={{
                      padding: '0.65rem',
                      border: '1px solid #E6E0D6',
                      borderRadius: '0.5rem',
                      display: 'grid',
                      gap: '0.3rem',
                      fontSize: '0.85rem'
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
                      <strong>{item.fileName}</strong>
                      <span style={statusBadgeStyle(item.status)}>{item.status}</span>
                    </div>
                    <span style={{ color: '#5C5852' }}>
                      Odnosi se na: <strong>{formatTarget(item)}</strong> · Kategorija: {item.category}
                    </span>
                    <span>{item.description}</span>
                    {isImg && item.fileRef && (
                      <a href={item.fileRef} target="_blank" rel="noreferrer">
                        <img
                          src={item.fileRef}
                          alt={item.fileName}
                          style={{
                            maxWidth: '100%',
                            maxHeight: '160px',
                            objectFit: 'cover',
                            borderRadius: '0.5rem',
                            border: '1px solid #E6E0D6'
                          }}
                        />
                      </a>
                    )}
                    {item.fileRef && (
                      <a
                        href={item.fileRef}
                        target="_blank"
                        rel="noreferrer"
                        style={{ color: '#8F6F47', textDecoration: 'underline', fontSize: '0.8rem' }}
                      >
                        Otvori priloženi fajl
                      </a>
                    )}
                    {isAdmin && item.status === 'pending' && (
                      <div style={{ display: 'flex', gap: '0.4rem', marginTop: '0.25rem' }}>
                        <button
                          type="button"
                          onClick={() => handleReview(item.submissionId, 'approved')}
                          style={buttonStyle}
                        >
                          Odobri
                        </button>
                        <button
                          type="button"
                          onClick={() => handleReview(item.submissionId, 'rejected')}
                          style={secondaryButtonStyle}
                        >
                          Odbij
                        </button>
                      </div>
                    )}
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
