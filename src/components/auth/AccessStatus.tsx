'use client';

import type { AtlasTheme } from '../atlas/FamilyAtlas';
import RevealText from '../atlas/RevealText';

export type AccessStatusKind = 'pending' | 'rejected' | 'suspended' | 'revoked' | 'missing';

export interface AccessStatusProps {
  status: AccessStatusKind;
  displayName?: string;
  theme: AtlasTheme;
  onToggleTheme: () => void;
  onSignOut: () => Promise<void>;
  onCheckStatus?: () => Promise<void>;
}

export default function AccessStatus({
  status,
  displayName,
  theme,
  onToggleTheme,
  onSignOut,
  onCheckStatus
}: AccessStatusProps) {
  const pending = status === 'pending';
  return (
    <main className="access-status" data-theme={theme}>
      <div className="auth-gate-atmosphere" aria-hidden="true">
        <span className="auth-gate-orb auth-gate-orb-one" />
        <span className="auth-gate-orb auth-gate-orb-two" />
      </div>
      <header className="auth-gate-header">
        <div className="atlas-brand">
          <span className="atlas-brand-mark">R</span>
          <span><strong>ROOTS</strong><small>Porodica Mulalić</small></span>
        </div>
        <button type="button" className="atlas-theme-toggle" onClick={onToggleTheme}>
          {theme === 'dark' ? 'Modern Atlas' : 'Cinematic Heritage'}
        </button>
      </header>
      <section className="access-status-card">
        <span className={`access-status-seal ${pending ? 'access-status-seal-pending' : 'access-status-seal-denied'}`} aria-hidden="true">
          {pending ? '…' : '×'}
        </span>
        <span className="atlas-eyebrow">{pending ? 'Zahtjev za pristup' : 'Pristup arhivu'}</span>
        <h1><RevealText>{pending ? 'Čeka odobrenje.' : 'Pristup nije odobren.'}</RevealText></h1>
        <p>
          {pending
            ? 'Vaš zahtjev za pristup je zaprimljen i čeka odobrenje administratora.'
            : 'Pristup ovom arhivu nije odobren.'}
        </p>
        {displayName ? <p className="atlas-mono">{displayName}</p> : null}
        <div className="access-status-actions">
          {pending && onCheckStatus ? (
            <button type="button" className="atlas-button atlas-button-primary" onClick={() => void onCheckStatus()}>Provjeri status</button>
          ) : null}
          <button type="button" className="atlas-button atlas-button-ghost" onClick={() => void onSignOut()}>Odjavi se</button>
        </div>
        <p className="auth-gate-note">
          {pending
            ? 'Stablo, osobe i dokumenti su blokirani dok status ne postane active.'
            : 'Za ponovno razmatranje zahtjeva kontaktirajte administratora arhiva.'}
        </p>
      </section>
      <footer className="auth-gate-footer atlas-mono">ACTA NON VERBA · PRIVATE BY DEFAULT</footer>
    </main>
  );
}
