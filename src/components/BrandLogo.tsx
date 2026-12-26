'use client';

import { useState } from 'react';

const logoSources = ['/logo.png', '/Favicon.png', '/favicon.svg'];

export default function BrandLogo({ className = '' }: { className?: string }) {
  const [sourceIndex, setSourceIndex] = useState(0);
  const [failed, setFailed] = useState(false);

  if (failed || sourceIndex >= logoSources.length) {
    return <span className={`brand-logo-fallback ${className}`.trim()} aria-hidden="true">P</span>;
  }
  return (
    <img
      src={logoSources[sourceIndex]}
      alt=""
      className={className}
      aria-hidden="true"
      onError={() => {
        if (sourceIndex + 1 < logoSources.length) setSourceIndex(sourceIndex + 1);
        else setFailed(true);
      }}
    />
  );
}
