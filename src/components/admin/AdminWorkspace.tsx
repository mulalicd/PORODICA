'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import SubmissionPanel from '../SubmissionPanel';
import CountUp from './CountUp';
import KnowledgeBaseEditor from './KnowledgeBaseEditor';
import RevealText from '../atlas/RevealText';
import {
  getAdminOverview,
  removeAppUser,
  updateAppUser,
  type AdminOverview
} from '../../lib/admin';
import type { AppUserRecord, AppUserStatus } from '../../lib/governance';

export interface AdminWorkspaceProps {
  currentUser: User;
  appUser: AppUserRecord;
  onBack: () => void;
  onExport: () => void;
  onPromoted?: () => void | Promise<void>;
}

type UserAction = 'approve' | 'reject' | 'remove' | 'suspend' | 'reactivate';

function dateLabel(value?: string): string {
  return value ? value.slice(0, 10) : 'Datum nije zapisan';
}

function statusLabel(status: AppUserStatus): string {
  if (status === 'active') return 'aktivan';
  if (status === 'pending') return 'na čekanju';
  if (status === 'rejected') return 'odbijen';
  if (status === 'suspended') return 'suspendovan';
  return 'povučen';
}

export default function AdminWorkspace({
  currentUser,
  appUser,
  onBack,
  onExport,
  onPromoted
}: AdminWorkspaceProps) {
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyUid, setBusyUid] = useState('');
  const [knowledgeOpen, setKnowledgeOpen] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setOverview(await getAdminOverview());
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Statistike nisu učitane.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (appUser.role === 'admin' && appUser.status === 'active') void load();
  }, [load, appUser.role, appUser.status]);

  const stats = useMemo(() => {
    const users = overview?.users ?? [];
    return [
      { label: 'Osobe', value: overview?.persons.length ?? 0 },
      { label: 'Veze', value: overview?.relationships.length ?? 0 },
      { label: 'Dokazi', value: overview?.evidence.length ?? 0 },
      { label: 'Korisnici', value: users.length },
      { label: 'Zahtjevi na čekanju', value: users.filter((user) => user.status === 'pending').length, accent: true },
      { label: 'Aktivni članovi', value: users.filter((user) => user.status === 'active' && user.role === 'member').length },
      { label: 'Prijedlozi na čekanju', value: overview?.submissions.filter((submission) => submission.status === 'pending').length ?? 0 }
    ];
  }, [overview]);

  async function runUserAction(uid: string, action: UserAction): Promise<void> {
    if (uid === currentUser.uid && (action === 'remove' || action === 'suspend' || action === 'reject')) {
      setError('Ne možete ukloniti ili suspendovati vlastiti administratorski nalog.');
      return;
    }
    setBusyUid(uid);
    setError('');
    try {
      if (action === 'remove') {
        await removeAppUser(uid);
      } else if (action === 'approve' || action === 'reactivate') {
        await updateAppUser(uid, {
          status: 'active',
          grantedByUid: currentUser.uid,
          grantedAt: new Date().toISOString()
        });
      } else if (action === 'reject') {
        await updateAppUser(uid, { status: 'rejected' });
      } else {
        await updateAppUser(uid, { status: 'suspended' });
      }
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Akcija nije uspjela.');
    } finally {
      setBusyUid('');
    }
  }

  async function changeRole(uid: string, role: 'member' | 'admin'): Promise<void> {
    if (uid === currentUser.uid && role !== 'admin') {
      setError('Ne možete ukloniti vlastitu administratorsku ulogu.');
      return;
    }
    setBusyUid(uid);
    setError('');
    try {
      await updateAppUser(uid, { role });
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Uloga nije promijenjena.');
    } finally {
      setBusyUid('');
    }
  }

  const pendingUsers = overview?.users.filter((user) => user.status === 'pending') ?? [];

  if (appUser.role !== 'admin' || appUser.status !== 'active') {
    return (
      <main className="atlas-admin-workspace" aria-label="Administrativni workspace">
        <p className="atlas-muted">Nemate pristup administrativnom workspace-u.</p>
        <button type="button" className="atlas-button atlas-button-ghost" onClick={onBack}>Povratak na Atlas</button>
      </main>
    );
  }

  return (
    <main className="atlas-admin-workspace" aria-label="Administrativni workspace">
      <div className="atlas-section-heading atlas-admin-heading">
        <div>
          <span className="atlas-eyebrow">Porodica · Administrativni workspace</span>
          <h1><RevealText>Upravljanje arhivom</RevealText></h1>
          <p className="atlas-muted">Dobrodošli, {appUser.displayName || appUser.email}. Samo aktivni administrator vidi ovaj radni prostor.</p>
        </div>
        <div className="atlas-button-row">
          <button type="button" className="atlas-button atlas-button-ghost" onClick={onBack}>Povratak na Atlas</button>
          <button type="button" className="atlas-button atlas-button-primary" onClick={onExport}>Izvoz / Štampa</button>
          {appUser.role === 'admin' && appUser.status === 'active' ? (
            <button type="button" className="atlas-button atlas-button-ghost" aria-pressed={knowledgeOpen} onClick={() => setKnowledgeOpen(!knowledgeOpen)}>
              {knowledgeOpen ? 'Pregled arhiva' : 'Uređivanje baze'}
            </button>
          ) : null}
        </div>
      </div>
      {error ? <p className="atlas-message" role="alert">{error}</p> : null}
      {loading && !overview ? <div className="atlas-admin-loading" role="status">Učitavanje statistike…</div> : null}
      <section className="atlas-kpi-grid" aria-label="Pregled i statistike">
        {stats.map((stat) => (
          <article className={`atlas-kpi-card${stat.accent ? ' atlas-kpi-card-accent' : ''}`} key={stat.label}>
            <span>{stat.label}</span>
            <strong><CountUp value={stat.value} /></strong>
          </article>
        ))}
      </section>

      {knowledgeOpen && appUser.role === 'admin' && appUser.status === 'active' ? (
        <KnowledgeBaseEditor
          currentUser={currentUser}
          overview={overview ?? { users: [], persons: [], relationships: [], evidence: [], submissions: [] }}
          onChanged={load}
        />
      ) : (
        <>
      <section className="atlas-admin-section" aria-labelledby="pending-access-title">
        <div className="atlas-section-heading">
          <div><span className="atlas-eyebrow">Zahtjevi za pristup</span><h2 id="pending-access-title">Registracije na čekanju</h2></div>
          <span className="atlas-badge atlas-badge-warning"><CountUp value={pendingUsers.length} /> na čekanju</span>
        </div>
        {pendingUsers.length === 0 ? <p className="atlas-muted">Nema novih zahtjeva za pristup.</p> : (
          <div className="atlas-admin-user-list">
            {pendingUsers.map((user) => (
              <article className="atlas-admin-user-card" key={user.uid}>
                <div><strong>{user.displayName || 'Bez imena'}</strong><span className="atlas-mono">{user.email}</span><small className="atlas-mono">Zahtjev: {dateLabel(user.createdAt)}</small></div>
                <div className="atlas-button-row">
                  <button type="button" className="atlas-button atlas-button-primary" disabled={busyUid === user.uid} onClick={() => void runUserAction(user.uid, 'approve')}>Odobri</button>
                  <button type="button" className="atlas-button atlas-button-ghost" disabled={busyUid === user.uid} onClick={() => void runUserAction(user.uid, 'reject')}>Odbij</button>
                  <button type="button" className="atlas-button atlas-button-ghost" disabled={busyUid === user.uid} onClick={() => void runUserAction(user.uid, 'remove')}>Ukloni</button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="atlas-admin-section" aria-labelledby="all-users-title">
        <div className="atlas-section-heading"><div><span className="atlas-eyebrow">Korisnici</span><h2 id="all-users-title">Svi korisnici</h2></div><button type="button" className="atlas-button atlas-button-ghost" onClick={() => void load()}>Osveži</button></div>
        <div className="atlas-admin-user-list">
          {(overview?.users ?? []).map((user) => {
            const self = user.uid === currentUser.uid;
            return (
              <article className="atlas-admin-user-card" key={user.uid}>
                <div><strong>{user.displayName || user.email || user.uid}{self ? ' · Vi' : ''}</strong><span className="atlas-mono">{user.email}</span><small className="atlas-mono">{user.uid} · {statusLabel(user.status)}</small></div>
                <div className="atlas-admin-user-controls">
                  <label>Uloga<select value={user.role} disabled={self || busyUid === user.uid} onChange={(event) => void changeRole(user.uid, event.target.value as 'member' | 'admin')}><option value="member">član</option><option value="admin">administrator</option></select></label>
                  <span className={`atlas-badge ${user.status === 'active' ? 'atlas-badge-private' : 'atlas-badge-warning'}`}>{statusLabel(user.status)}</span>
                  {user.status === 'active' ? (
                    <button type="button" className="atlas-button atlas-button-ghost" disabled={self || busyUid === user.uid} onClick={() => void runUserAction(user.uid, 'suspend')}>Suspenduj</button>
                  ) : (
                    <button type="button" className="atlas-button atlas-button-ghost" disabled={self || busyUid === user.uid} onClick={() => void runUserAction(user.uid, 'reactivate')}>Reaktiviraj</button>
                  )}
                  <button type="button" className="atlas-button atlas-button-ghost" disabled={self || busyUid === user.uid} onClick={() => void runUserAction(user.uid, 'remove')}>Ukloni</button>
                </div>
                {self ? <small className="atlas-muted">Zaštita: vlastitu administrator/aktivan ulogu ne možete ukloniti.</small> : null}
              </article>
            );
          })}
        </div>
      </section>

      <section className="atlas-admin-section" aria-labelledby="moderation-title">
        <div className="atlas-section-heading"><div><span className="atlas-eyebrow">Prijedlozi</span><h2 id="moderation-title">Moderacija prijedloga</h2></div></div>
        {overview ? (
          <SubmissionPanel
            persons={overview.persons.map((person) => ({
              personId: String(person.personId ?? ''),
              displayName: String(person.displayName ?? person.name ?? person.personId ?? '')
            }))}
            currentUserUid={currentUser.uid}
            isAdmin
            onPromoted={async () => {
              await load();
              await onPromoted?.();
            }}
          />
        ) : <p className="atlas-muted">Moderacija će biti dostupna nakon učitavanja statistike.</p>}
      </section>
        </>
      )}

      <section className="atlas-admin-section atlas-admin-quick-actions" aria-label="Brze akcije">
        <button type="button" className="atlas-button atlas-button-primary" onClick={onBack}>Digitalni Porodični Atlas</button>
        <button type="button" className="atlas-button atlas-button-ghost" onClick={onExport}>Izvoz / Štampa alati</button>
        <button type="button" className="atlas-button atlas-button-ghost" onClick={() => void load()}>Pregled sistema</button>
      </section>
    </main>
  );
}
