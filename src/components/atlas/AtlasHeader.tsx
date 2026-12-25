'use client';

import { useEffect, useState } from 'react';
import type { AtlasTheme } from './FamilyAtlas';

export type AtlasWorkspace = 'atlas' | 'admin' | 'exports';

export interface AtlasHeaderProps {
  roleLabel: string;
  isAdmin: boolean;
  signedIn: boolean;
  theme: AtlasTheme;
  onToggleTheme: () => void;
  onOpenNav: () => void;
  onNavigateAtlas: () => void;
  onNavigateAdmin: () => void;
  onSignOut: () => void | Promise<void>;
}

export default function AtlasHeader({
  roleLabel,
  isAdmin,
  signedIn,
  theme,
  onToggleTheme,
  onOpenNav,
  onNavigateAtlas,
  onNavigateAdmin,
  onSignOut
}: AtlasHeaderProps) {
  const [localLabel, setLocalLabel] = useState('');

  useEffect(() => {
    const update = () => {
      setLocalLabel(new Intl.DateTimeFormat('bs-BA', {
        weekday: 'short',
        day: '2-digit',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit'
      }).format(new Date()));
    };
    update();
    const timer = window.setInterval(update, 30000);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <header className="atlas-topbar no-print">
      <button type="button" className="atlas-brand" onClick={onNavigateAtlas}>
        <span className="atlas-brand-mark">R</span>
        <span><strong>ROOTS</strong><small>Porodica Mulalić</small></span>
      </button>
      <nav className="atlas-topbar-nav" aria-label="Brza navigacija">
        <button type="button" onClick={onNavigateAtlas}>Atlas</button>
        <a href="#atlas-tree">Stablo</a>
        <a href="#atlas-archive">Arhiv</a>
        {isAdmin ? <button type="button" onClick={onNavigateAdmin}>Admin</button> : null}
      </nav>
      <div className="atlas-topbar-actions">
        <span className="atlas-local-time atlas-mono" suppressHydrationWarning>{localLabel || 'Lokalno vrijeme'}</span>
        <span className={`atlas-role ${isAdmin ? 'atlas-role-owner' : ''}`}>{roleLabel}</span>
        <button type="button" className="atlas-theme-toggle" onClick={onToggleTheme} aria-label="Prekidač teme">
          {theme === 'dark' ? 'Modern Atlas' : 'Cinematic Heritage'}
        </button>
        <button type="button" className="atlas-button atlas-button-ghost" onClick={onOpenNav} aria-label="Otvori navigaciju">Meni</button>
        {signedIn ? <button type="button" className="atlas-button atlas-button-ghost" onClick={() => void onSignOut()}>Odjavi se</button> : null}
      </div>
    </header>
  );
}
