'use client';

import { useEffect, useState, type ReactNode } from 'react';
import type { AtlasMediaItem } from './atlasModel';
import { useMediaSource } from './useMediaSource';

export interface SafeMediaImageProps {
  item?: AtlasMediaItem | null;
  src?: string;
  alt: string;
  className?: string;
  fallback?: ReactNode;
}

export default function SafeMediaImage({
  item,
  src,
  alt,
  className,
  fallback = null
}: SafeMediaImageProps) {
  const itemSource = useMediaSource(item);
  const resolvedSource = src ?? itemSource;
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [resolvedSource]);

  if (!resolvedSource || failed) return <>{fallback}</>;
  return (
    <img
      src={resolvedSource}
      alt={alt}
      className={className}
      onError={() => {
        console.warn('[Porodica] Media image failed to load', { mediaId: item?.id ?? 'unknown' });
        setFailed(true);
      }}
    />
  );
}
