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
    <main className="atlas-export-workspace" aria-label="Export i print alati">
      <div className="atlas-section-heading">
        <div><span className="atlas-eyebrow">OD-16A · Arhivski izlaz</span><h1><RevealText>Export / Print</RevealText></h1></div>
        <button type="button" className="atlas-button atlas-button-ghost" onClick={onBack}>Povratak na Atlas</button>
      </div>
      <section className="atlas-card atlas-export-workspace-card">
        <h2>Lossless canonical bundle</h2>
        <p>Deterministički JSON bundle sa manifestom, brojačima i SHA-256 checksumom.</p>
        <button type="button" className="atlas-button atlas-button-primary" disabled={!canExport} onClick={() => void onDownloadExport('bundle')}>Download Lossless JSON Bundle</button>
      </section>
      <section className="atlas-card atlas-export-workspace-card">
        <h2>GEDCOM + loss-report</h2>
        <p>Sekundarni GEDCOM export uz manifest svih neprenosivih polja.</p>
        <button type="button" className="atlas-button atlas-button-ghost" disabled={!canExport} onClick={() => void onDownloadExport('gedcom')}>Download GEDCOM + loss-report.json</button>
      </section>
      <section className="atlas-card atlas-export-workspace-card">
        <h2>Štampa stabla</h2>
        <p>Landscape print prikaz bez toolbar-a, minimap-e i inspectora.</p>
        <button type="button" className="atlas-button atlas-button-ghost" onClick={() => window.print()}>Print atlas</button>
      </section>
      <dl className="atlas-metadata-list">
        <div><dt>persons</dt><dd className="atlas-mono"><CountUp value={scope.persons.length} /></dd></div>
        <div><dt>relationships</dt><dd className="atlas-mono"><CountUp value={scope.relationships.length} /></dd></div>
        <div><dt>evidence</dt><dd className="atlas-mono"><CountUp value={scope.evidence.length} /></dd></div>
        <div><dt>searchProjections</dt><dd className="atlas-mono"><CountUp value={scope.searchProjections.length} /></dd></div>
      </dl>
    </main>
  );
}
