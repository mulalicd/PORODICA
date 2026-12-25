'use client';

import { useMemo, useState } from 'react';
import useEmblaCarousel from 'embla-carousel-react';
import Autoplay from 'embla-carousel-autoplay';
import Lightbox, {
  ImageSlide,
  type RenderSlideProps,
  type SlideImage
} from 'yet-another-react-lightbox';
import Zoom from 'yet-another-react-lightbox/plugins/zoom';
import Rotate from 'yet-another-react-lightbox/plugins/rotate';
import {
  evidenceDescription,
  evidenceKindLabel,
  evidenceTitle,
  type AtlasMediaItem,
  type AtlasRecord
} from './atlasModel';

export interface EvidenceCarouselProps {
  items?: AtlasMediaItem[];
  records?: AtlasRecord[];
  compact?: boolean;
  autoPlay?: boolean;
  label?: string;
}

export default function EvidenceCarousel({
  items = [],
  records = [],
  compact = false,
  autoPlay = false,
  label = 'Arhivski dokumenti'
}: EvidenceCarouselProps) {
  const plugins = useMemo(
    () => (autoPlay ? [Autoplay({ delay: 3600, stopOnInteraction: false })] : []),
    [autoPlay]
  );
  const [emblaRef, emblaApi] = useEmblaCarousel(
    { loop: items.length + records.length > 1, align: 'start' },
    plugins
  );
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const count = items.length + records.length;
  const lightboxItems = items;

  function mediaForSlide(slide: SlideImage): AtlasMediaItem | undefined {
    return lightboxItems.find((item) => item.src === slide.src);
  }

  return (
    <div className={`atlas-carousel${compact ? ' atlas-carousel-compact' : ''}`}>
      <div
        className="atlas-carousel-viewport"
        ref={emblaRef}
        role="region"
        aria-roledescription="carousel"
        aria-label={label}
      >
        <div className="atlas-carousel-container">
          {items.map((item, index) => (
            <div
              className="atlas-carousel-slide"
              role="group"
              aria-roledescription="slide"
              aria-label={`${index + 1} od ${count}`}
              key={item.id}
            >
              {item.kind === 'image' ? (
                <button
                  type="button"
                  className="atlas-media-button"
                  onClick={() => setLightboxIndex(index)}
                  aria-label={`Otvori ${item.title}`}
                >
                  <img src={item.src} alt={item.title} className="atlas-media-image" />
                </button>
              ) : (
                <a
                  className="atlas-document-card"
                  href={item.src}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={`Otvori dokument ${item.title}`}
                >
                  <span className="atlas-document-icon" aria-hidden="true">DOC</span>
                  <span>{item.title}</span>
                </a>
              )}
              <div className="atlas-carousel-caption">
                <strong>{item.title}</strong>
                <span className="atlas-mono">
                  {[item.date, item.location, item.sourceType].filter(Boolean).join(' · ')}
                </span>
              </div>
            </div>
          ))}
          {records.map((record, index) => (
            <div
              className="atlas-carousel-slide atlas-record-slide"
              role="group"
              aria-roledescription="slide"
              aria-label={`${items.length + index + 1} od ${count}`}
              key={String(record.evidenceId ?? index)}
            >
              <div className="atlas-record-card">
                <span className={`atlas-badge atlas-badge-${record.kind === 'unconfirmed_claim' ? 'warning' : 'neutral'}`}>
                  {evidenceKindLabel(record)}
                </span>
                <strong>{evidenceTitle(record)}</strong>
                <p>{evidenceDescription(record)}</p>
              </div>
              <div className="atlas-carousel-caption">
                <span className="atlas-mono">{String(record.evidenceId ?? '')}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
      {count === 0 ? (
        <div className="atlas-empty atlas-empty-compact">Nema arhivskih priloga.</div>
      ) : null}
      {count > 1 ? (
        <div className="atlas-carousel-controls">
          <button type="button" onClick={() => emblaApi?.scrollPrev()} aria-label="Prethodni prilog">←</button>
          <span className="atlas-mono">{count} priloga</span>
          <button type="button" onClick={() => emblaApi?.scrollNext()} aria-label="Sljedeći prilog">→</button>
        </div>
      ) : null}
      <Lightbox
        open={lightboxIndex !== null}
        close={() => setLightboxIndex(null)}
        index={lightboxIndex ?? 0}
        slides={lightboxItems.map((item) => ({ src: item.src, alt: item.title }))}
        plugins={[Zoom, Rotate]}
        zoom={{ maxZoomPixelRatio: 3 }}
        rotate={{ buttons: 'both' }}
        labels={{
          Previous: 'Prethodno',
          Next: 'Sljedeće',
          Close: 'Zatvori',
          'Zoom in': 'Uvećaj',
          'Zoom out': 'Smanji',
          'Rotate clockwise': 'Rotiraj udesno',
          'Rotate counterclockwise': 'Rotiraj ulijevo'
        }}
        render={{
          slide: (props: RenderSlideProps) => {
            const item = mediaForSlide(props.slide as SlideImage);
            if (item?.kind === 'document') {
              return (
                <div className="atlas-lightbox-document">
                  <iframe src={item.src} title={item.title} />
                  <a href={item.src} target="_blank" rel="noreferrer">Otvori dokument u novoj kartici</a>
                </div>
              );
            }
            return <ImageSlide {...props} slide={props.slide as SlideImage} />;
          },
          slideFooter: ({ slide }) => {
            const item = mediaForSlide(slide as SlideImage);
            if (!item) return null;
            return (
              <aside className="atlas-lightbox-meta" aria-label="Metapodaci dokumenta">
                <strong>{item.title}</strong>
                <span className="atlas-mono">{item.date || 'Datum nije zapisan'}</span>
                <span>{item.location || 'Lokacija nije zapisana'}</span>
                <span>{item.sourceType}</span>
                <span className="atlas-verification-note">Acta non verba · izvor se provjerava</span>
              </aside>
            );
          }
        }}
      />
    </div>
  );
}
