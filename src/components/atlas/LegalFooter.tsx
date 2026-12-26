'use client';

import { useEffect, useState } from 'react';

type LegalDocument = 'terms' | 'privacy' | 'security';

const documents: Record<LegalDocument, { title: string; paragraphs: string[] }> = {
  terms: {
    title: 'Terms',
    paragraphs: [
      'Ovi uslovi opisuju korištenje privatnog porodičnog arhiva. Nacrt zahtijeva pravnu provjeru prije objave.',
      'Pristup je namijenjen ovlaštenim članovima. Administrativne izmjene kanonskih zapisa vrši administrator.',
      'Korisnici su dužni provjeriti tačnost unesenih podataka i priložiti izvor kada je dostupan.'
    ]
  },
  privacy: {
    title: 'Privacy',
    paragraphs: [
      'Arhiv može sadržavati podatke o osobama, porodičnim vezama, fotografijama, dokumentima i korisničkim nalozima.',
      'Podaci se koriste za prikaz porodičnog stabla, pretrage, dokaza i upravljanje pristupom.',
      'Tehnička implementacija koristi Firebase Authentication, Firestore i Storage. Pravni osnov, rokovi čuvanja i postupak brisanja zahtijevaju posebnu potvrdu.'
    ]
  },
  security: {
    title: 'Security',
    paragraphs: [
      'Prijava koristi Firebase Authentication. Pristup zavisi od statusa i uloge korisničkog profila.',
      'Administrativne API rute i kanonski upisi su ograničeni na aktivne administratore; prijedlozi i mediji imaju provjere vlasnika resursa.',
      'Sigurnosne kopije, postupak oporavka i postupak odgovora na incidente nisu implementirani u ovom izdanju i zahtijevaju vlasničku proceduru.'
    ]
  }
};

export default function LegalFooter() {
  const [openDocument, setOpenDocument] = useState<LegalDocument | null>(null);

  useEffect(() => {
    if (!openDocument) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpenDocument(null);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [openDocument]);

  const active = openDocument ? documents[openDocument] : null;
  return (
    <footer className="atlas-footer no-print">
      <div className="atlas-footer-identity">
        <strong>Porodica</strong>
        <a href="mailto:mulalic.davor@outlook.com">mulalic.davor@outlook.com</a>
      </div>
      <div className="atlas-footer-documents" aria-label="Pravni i sigurnosni dokumenti">
        {(Object.keys(documents) as LegalDocument[]).map((key) => (
          <button type="button" key={key} onClick={() => setOpenDocument(key)}>
            {documents[key].title}
          </button>
        ))}
      </div>
      <span className="atlas-footer-review-note">Nacrti dokumenata zahtijevaju pravnu provjeru prije objave.</span>
      {active && openDocument ? (
        <div className="atlas-legal-modal-backdrop" onClick={() => setOpenDocument(null)}>
          <section
            className="atlas-legal-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="legal-document-title"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="atlas-legal-modal-heading">
              <h2 id="legal-document-title">{active.title}</h2>
              <button type="button" className="atlas-icon-button" aria-label="Zatvori (X)" onClick={() => setOpenDocument(null)}>×</button>
            </div>
            <p className="atlas-legal-review-note">Nacrt za internu provjeru — zahtijeva pravnu provjeru prije objave.</p>
            {active.paragraphs.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
            <button type="button" className="atlas-button atlas-button-ghost" onClick={() => setOpenDocument(null)}>Zatvori</button>
          </section>
        </div>
      ) : null}
    </footer>
  );
}
