'use client';

import { useEffect, useMemo, useState, type KeyboardEvent } from 'react';
import useEmblaCarousel from 'embla-carousel-react';
import Autoplay from 'embla-carousel-autoplay';
import Lightbox, {
  ImageSlide,
  type RenderSlideProps,
  type SlideImage
} from 'yet-another-react-lightbox';
import Zoom from 'yet-another-react-lightbox/plugins/zoom';
import Rotate from 'yet-another-react-lightbox/plugins/rotate';
import VerificationSeal from './VerificationSeal';
import SafeMediaImage from './SafeMediaImage';
import { useResolvedMedia } from './useMediaSource';
import {
  evidenceDescription,
  evidenceKindLabel,
  evidenceTitle,
  confidenceBadgeText,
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
  const resolvedItems = useResolvedMedia(items);
  const lightboxItems = resolvedItems.filter((item) => item.src.length > 0);
  const count = items.length + records.length;
  const plugins = useMemo(
    () => (autoPlay ? [Autoplay({ delay: 3600, stopOnInteraction: false })] : []),
    [autoPlay]
  );
  const [emblaRef, emblaApi] = useEmblaCarousel(
    { loop: count > 1, align: 'start', dragFree: true },
    plugins
  );
  const [selectedSlide, setSelectedSlide] = useState(0);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  useEffect(() => {
    if (!emblaApi) return;
    const onSelect = () => setSelectedSlide(emblaApi.selectedScrollSnap());
    emblaApi.on('select', onSelect);
    onSelect();
    return () => {
      emblaApi.off('select', onSelect);
    };
  }, [emblaApi]);

  function mediaForSlide(slide: SlideImage): AtlasMediaItem | undefined {
    return lightboxItems.find((item) => item.src === slide.src);
  }

  function handleKeyboard(event: KeyboardEvent<HTMLDivElement>): void {
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      emblaApi?.scrollPrev();
    }
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      emblaApi?.scrollNext();
    }
  }

  function openLightbox(item: AtlasMediaItem): void {
    const index = lightboxItems.findIndex((candidate) => candidate.id === item.id);
    if (index >= 0) setLightboxIndex(index);
  }

  return (
    <div className={`atlas-carousel${compact ? ' atlas-carousel-compact' : ''}`}>
      <div
        className="atlas-carousel-viewport"
        ref={emblaRef}
        role="region"
        aria-roledescription="carousel"
        aria-label={label}
        tabIndex={0}
        onKeyDown={handleKeyboard}
      >
        <div className="atlas-carousel-container">
          {resolvedItems.map((item, index) => (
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
                  onClick={() => openLightbox(item)}
                  aria-label={`Otvori ${item.title} u Lightboxu`}
                  disabled={!item.src}
                >
                  <SafeMediaImage
                    item={item}
                    alt={item.title}
                    className="atlas-media-image"
                    fallback={<span className="atlas-media-fallback">Slika nije dostupna</span>}
                  />
                </button>
              ) : item.src ? (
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
              ) : (
                <span className="atlas-media-fallback">Dokument nije dostupan</span>
              )}
              <div className="atlas-carousel-caption">
                <strong>{item.title}</strong>
                {item.evidence ? <p>{evidenceDescription(item.evidence)}</p> : null}
                <span className="atlas-mono">
                  {[item.date, item.location, item.sourceType].filter(Boolean).join(' · ')}
                </span>
                <button
                  type="button"
                  className="atlas-lightbox-open"
                  onClick={() => openLightbox(item)}
                  disabled={!item.src}
                >
                  Otvori Lightbox
                </button>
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
                {record.confidenceLabel ? <span className="atlas-badge atlas-badge-confidence">{confidenceBadgeText(record.confidenceLabel)}</span> : null}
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
          <div className="atlas-carousel-dots" role="group" aria-label="Izbor priloga">
            {Array.from({ length: count }, (_, index) => (
              <button
                type="button"
                key={index}
                className={selectedSlide === index ? 'atlas-carousel-dot atlas-carousel-dot-active' : 'atlas-carousel-dot'}
                aria-label={`Idi na prilog ${index + 1}`}
                aria-current={selectedSlide === index ? 'true' : undefined}
                onClick={() => emblaApi?.scrollTo(index)}
              />
            ))}
          </div>
          <span className="atlas-mono">{selectedSlide + 1} / {count}</span>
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
        carousel={{ finite: false, padding: 0 }}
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
          slideContainer: ({ children, slide }) => {
            const item = mediaForSlide(slide as SlideImage);
            return (
              <div className="atlas-lightbox-stage">
                <div className="atlas-lightbox-image">{children}</div>
                {item ? (
                  <aside className="atlas-lightbox-meta" aria-label="Metapodaci dokumenta">
                    <VerificationSeal compact />
                    <strong>{item.title}</strong>
                    <span className="atlas-mono">{item.date || 'Datum nije zapisan'}</span>
                    <span>{item.location || 'Lokacija nije zapisana'}</span>
                    <span>{item.sourceType}</span>
                    <span className="atlas-verification-note">Izvor se provjerava · Acta non verba</span>
                  </aside>
                ) : null}
              </div>
            );
          }
        }}
      />
    </div>
  );
}
