'use client';

import { useEffect, useRef, useState } from 'react';

export default function CinematicLoader({ onComplete }: { onComplete?: () => void }) {
  const [progress, setProgress] = useState(0);
  const [leaving, setLeaving] = useState(false);
  const callbackRef = useRef(onComplete);
  const completedRef = useRef(false);
  callbackRef.current = onComplete;

  useEffect(() => {
    let frame = 0;
    let curtainTimeout = 0;
    const complete = () => {
      if (completedRef.current) return;
      completedRef.current = true;
      setProgress(100);
      setLeaving(true);
      curtainTimeout = window.setTimeout(() => callbackRef.current?.(), 650);
    };
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setProgress(100);
      completedRef.current = true;
      callbackRef.current?.();
      return;
    }
    const startedAt = performance.now();
    const tick = (now: number) => {
      const elapsed = Math.min(1, (now - startedAt) / 1100);
      const eased = elapsed < 0.5
        ? 4 * elapsed * elapsed * elapsed
        : 1 - Math.pow(-2 * elapsed + 2, 3) / 2;
      setProgress(Math.min(100, Math.floor(eased * 100)));
      if (elapsed >= 1) {
        complete();
        return;
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(curtainTimeout);
    };
  }, []);

  return (
    <div
      className={`cinematic-loader${leaving ? ' cinematic-loader-leaving' : ''}`}
      role="status"
      aria-live="polite"
      aria-label="Učitavanje ROOTS arhiva"
    >
      <div className="cinematic-loader-atmosphere" aria-hidden="true" />
      <div className="cinematic-loader-content">
        <span className="cinematic-loader-brand">ROOTS</span>
        <span className="cinematic-loader-kicker">Porodica Mulalić · Digitalni arhiv</span>
        <strong className="cinematic-loader-count">{String(progress).padStart(3, '0')}</strong>
        <div className="cinematic-loader-track" aria-hidden="true">
          <span style={{ width: `${progress}%` }} />
        </div>
        <span className="cinematic-loader-caption">Otvara se arhivska soba</span>
      </div>
    </div>
  );
}
