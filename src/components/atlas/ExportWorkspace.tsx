'use client';

import type { CanonicalScope } from '../../export/bundle';
import CountUp from '../admin/CountUp';
import RevealText from './RevealText';

export interface ExportWorkspaceProps {
  scope: CanonicalScope;
  canExport: boolean;
  onDownloadExport: (kind: 'bundle' | 'gedcom') => void | Promise<void>;
  onBack: () => void;
}

export default function ExportWorkspace({
  scope,
  canExport,
  onDownloadExport,
  onBack
}: ExportWorkspaceProps) {
  return (
    <main className="atlas-export-workspace" aria-label="Izvoz i štampa alati">
      <div className="atlas-section-heading">
        <div><span className="atlas-eyebrow">OD-16A · Arhivski izlaz</span><h1><RevealText>Izvoz / Štampa</RevealText></h1></div>
        <button type="button" className="atlas-button atlas-button-ghost" onClick={onBack}>Povratak na Atlas</button>
      </div>
      <section className="atlas-card atlas-export-workspace-card">
        <h2>Kanonski bundle bez gubitaka</h2>
        <p>Deterministički JSON bundle sa manifestom, brojačima i SHA-256 kontrolnim zbirom.</p>
        <button type="button" className="atlas-button atlas-button-primary" disabled={!canExport} onClick={() => void onDownloadExport('bundle')}>Preuzmi JSON bundle bez gubitaka</button>
      </section>
      <section className="atlas-card atlas-export-workspace-card">
        <h2>GEDCOM + loss-report</h2>
        <p>Sekundarni GEDCOM izvoz uz manifest svih neprenosivih polja.</p>
        <button type="button" className="atlas-button atlas-button-ghost" disabled={!canExport} onClick={() => void onDownloadExport('gedcom')}>Preuzmi GEDCOM + loss-report.json</button>
      </section>
      <section className="atlas-card atlas-export-workspace-card">
        <h2>Štampa stabla</h2>
        <p>Vodoravni štampani prikaz bez alatne trake, mini-mape i inspectora.</p>
        <button type="button" className="atlas-button atlas-button-ghost" onClick={() => window.print()}>Štampaj atlas</button>
      </section>
      <dl className="atlas-metadata-list">
        <div><dt>Osobe</dt><dd className="atlas-mono"><CountUp value={scope.persons.length} /></dd></div>
        <div><dt>Veze</dt><dd className="atlas-mono"><CountUp value={scope.relationships.length} /></dd></div>
        <div><dt>Dokazi</dt><dd className="atlas-mono"><CountUp value={scope.evidence.length} /></dd></div>
        <div><dt>Projekcije pretrage</dt><dd className="atlas-mono"><CountUp value={scope.searchProjections.length} /></dd></div>
      </dl>
    </main>
  );
}
