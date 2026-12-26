'use client';

import { useEffect, type CSSProperties } from 'react';
import BrandLogo from '../BrandLogo';
import type { AtlasTheme } from './FamilyAtlas';
import type { AtlasWorkspace } from './AtlasHeader';

export type AtlasNavSection = 'home' | 'tree' | 'archive' | 'gallery';

export interface NavOverlayProps {
  open: boolean;
  isAdmin: boolean;
  theme: AtlasTheme;
  onClose: () => void;
  onToggleTheme: () => void;
  onNavigate: (workspace: AtlasWorkspace, section?: AtlasNavSection) => void;
  onSignOut: () => void | Promise<void>;
}

export default function NavOverlay({
  open,
  isAdmin,
  theme,
  onClose,
  onToggleTheme,
  onNavigate,
  onSignOut
}: NavOverlayProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;
  const items: Array<{
    number: string;
    label: string;
    description: string;
    workspace: AtlasWorkspace;
    section?: AtlasNavSection;
  }> = [
    { number: '01', label: 'Početna', description: 'Bento atlas i najstariji predak', workspace: 'atlas', section: 'home' },
    { number: '02', label: 'Stablo', description: 'Interaktivni porodični atlas', workspace: 'atlas', section: 'tree' },
    { number: '03', label: 'Arhiv', description: 'Osobe, veze i dokumentarni zapisi', workspace: 'atlas', section: 'archive' },
    { number: '04', label: 'Galerija', description: 'Fotografije i arhivski dokumenti', workspace: 'atlas', section: 'gallery' },
    ...(isAdmin ? [{
      number: '05',
      label: 'Admin',
      description: 'Korisnici, zahtjevi i moderacija',
      workspace: 'admin' as const
    }] : [])
  ];

  return (
    <div className="atlas-nav-overlay" role="dialog" aria-modal="true" aria-label="Navigacija arhivom">
      <div className="atlas-nav-overlay-topline">
        <span className="atlas-eyebrow atlas-nav-brand"><BrandLogo className="atlas-brand-mark atlas-brand-mark-small" /> Porodica</span>
        <button type="button" className="atlas-icon-button" onClick={onClose} aria-label="Zatvori navigaciju" autoFocus>×</button>
      </div>
      <nav className="atlas-nav-overlay-links" aria-label="Glavna navigacija">
        {items.map((item, index) => (
          <button
            type="button"
            key={item.number}
            style={{ '--nav-index': index } as CSSProperties}
            onClick={() => onNavigate(item.workspace, item.section)}
          >
            <span>{item.number}</span>
            <strong>{item.label}</strong>
            <small>{item.description}</small>
          </button>
        ))}
      </nav>
      <div className="atlas-nav-overlay-footer">
        {isAdmin ? <button type="button" className="atlas-button atlas-button-ghost" onClick={() => onNavigate('exports')}>Izvoz / Štampa</button> : null}
        <button type="button" className="atlas-button atlas-button-ghost" onClick={onToggleTheme}>Tamna / Svijetla</button>
        <button type="button" className="atlas-button atlas-button-ghost" onClick={() => void onSignOut()}>Odjavi se</button>
      </div>
    </div>
  );
}
