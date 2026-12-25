'use client';

import { useState, type FormEvent } from 'react';
import type { AtlasTheme } from '../atlas/FamilyAtlas';
import RevealText from '../atlas/RevealText';

export interface SignupInput {
  displayName: string;
  email: string;
  password: string;
}

export interface AuthGateProps {
  theme: AtlasTheme;
  onToggleTheme: () => void;
  onLogin: (email: string, password: string) => Promise<void>;
  onSignup: (input: SignupInput) => Promise<void>;
}

function friendlyAuthError(error: unknown): string {
  const code = typeof error === 'object' && error !== null && 'code' in error
    ? String(error.code)
    : '';
  if (code.includes('invalid-credential') || code.includes('wrong-password') || code.includes('user-not-found')) {
    return 'Email ili lozinka nisu tačni.';
  }
  if (code.includes('email-already-in-use')) return 'Nalog sa ovom email adresom već postoji.';
  if (code.includes('weak-password')) return 'Lozinka mora imati najmanje 6 karaktera.';
  if (code.includes('invalid-email')) return 'Unesite ispravnu email adresu.';
  if (code.includes('network-request-failed')) return 'Mrežna greška. Pokušajte ponovo.';
  return error instanceof Error && error.message.length < 140
    ? error.message
    : 'Akcija nije uspjela. Provjerite unos i pokušajte ponovo.';
}

export default function AuthGate({ theme, onToggleTheme, onLogin, onSignup }: AuthGateProps) {
  const [tab, setTab] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submitLogin(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      await onLogin(email.trim(), password);
    } catch (cause) {
      setError(friendlyAuthError(cause));
    } finally {
      setBusy(false);
    }
  }

  async function submitSignup(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setError('');
    if (displayName.trim().length < 2) {
      setError('Unesite ime i prezime.');
      return;
    }
    if (password.length < 6) {
      setError('Lozinka mora imati najmanje 6 karaktera.');
      return;
    }
    if (password !== confirmation) {
      setError('Lozinke se ne podudaraju.');
      return;
    }
    setBusy(true);
    try {
      await onSignup({ displayName: displayName.trim(), email: email.trim(), password });
    } catch (cause) {
      setError(friendlyAuthError(cause));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth-gate" data-theme={theme}>
      <div className="auth-gate-atmosphere" aria-hidden="true">
        <span className="auth-gate-orb auth-gate-orb-one" />
        <span className="auth-gate-orb auth-gate-orb-two" />
        <span className="auth-gate-line" />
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
      <section className="auth-gate-card" aria-label="Pristup arhivu">
        <div className="auth-gate-intro">
          <span className="atlas-eyebrow">Privatni porodični arhiv</span>
          <h1><RevealText>Uđite u arhivsku sobu.</RevealText></h1>
          <p>Stablo, osobe i dokumenti vidljivi su samo nakon odobrenog pristupa.</p>
        </div>
        <div className="auth-gate-tabs" role="tablist" aria-label="Prijava i registracija">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'login'}
            className={tab === 'login' ? 'auth-gate-tab auth-gate-tab-active' : 'auth-gate-tab'}
            onClick={() => { setTab('login'); setError(''); }}
          >Prijava</button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'signup'}
            className={tab === 'signup' ? 'auth-gate-tab auth-gate-tab-active' : 'auth-gate-tab'}
            onClick={() => { setTab('signup'); setError(''); }}
          >Registracija</button>
        </div>
        {tab === 'login' ? (
          <form className="auth-gate-form" onSubmit={submitLogin} role="tabpanel" aria-label="Prijava">
            <label>Email<input type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required /></label>
            <label>Lozinka<input type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required /></label>
            <button type="submit" className="atlas-button atlas-button-primary" disabled={busy}>{busy ? 'Prijava…' : 'Prijavi se'}</button>
          </form>
        ) : (
          <form className="auth-gate-form" onSubmit={submitSignup} role="tabpanel" aria-label="Registracija">
            <label>Ime i prezime<input type="text" autoComplete="name" value={displayName} onChange={(event) => setDisplayName(event.target.value)} required /></label>
            <label>Email<input type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required /></label>
            <div className="auth-gate-password-grid">
              <label>Lozinka<input type="password" autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} required /></label>
              <label>Potvrda lozinke<input type="password" autoComplete="new-password" value={confirmation} onChange={(event) => setConfirmation(event.target.value)} required /></label>
            </div>
            <button type="submit" className="atlas-button atlas-button-primary" disabled={busy}>{busy ? 'Slanje…' : 'Pošalji zahtjev za pristup'}</button>
          </form>
        )}
        {error ? <p className="auth-gate-error" role="alert">{error}</p> : null}
        <p className="auth-gate-note">Registracijom se kreira zahtjev sa statusom <span className="atlas-mono">pending</span>. Pristup odobrava administrator.</p>
      </section>
      <footer className="auth-gate-footer atlas-mono">ACTA NON VERBA · PRIVATE BY DEFAULT</footer>
    </main>
  );
}
