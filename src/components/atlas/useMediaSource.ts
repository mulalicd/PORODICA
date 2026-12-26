'use client';

import { useEffect, useRef, useState } from 'react';
import { getDownloadURL, ref } from 'firebase/storage';
import { auth, storage } from '../../lib/firebase';
import type { AtlasMediaItem } from './atlasModel';

const STORAGE_PREFIX = 'storage://';

function storagePathFor(item: AtlasMediaItem): string {
  if (item.src.startsWith(STORAGE_PREFIX)) return item.src.slice(STORAGE_PREFIX.length);
  return !item.src && item.storagePath ? item.storagePath : '';
}

function withoutRemoteSource(item: AtlasMediaItem): AtlasMediaItem {
  const storagePath = storagePathFor(item);
  if (storagePath || item.src.startsWith('/api/')) return { ...item, src: '' };
  return item;
}

export function useResolvedMedia(items: AtlasMediaItem[]): AtlasMediaItem[] {
  const signature = items.map((item) =>
    [item.id, item.src, item.storagePath ?? '', item.title, item.date, item.location, item.kind].join('|')
  ).join('\n');
  const itemsRef = useRef(items);
  itemsRef.current = items;
  const objectUrlsRef = useRef<string[]>([]);
  const [state, setState] = useState<{ signature: string; items: AtlasMediaItem[] }>(() => ({
    signature,
    items: items.map(withoutRemoteSource)
  }));

  useEffect(() => {
    return () => {
      objectUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
    };
  }, []);

  useEffect(() => {
    let active = true;
    const current = itemsRef.current;
    const nextObjectUrls: string[] = [];
    setState({ signature, items: current.map(withoutRemoteSource) });
    void Promise.all(current.map(async (item): Promise<AtlasMediaItem> => {
      const storagePath = storagePathFor(item);
      try {
        if (storagePath) {
          const url = await getDownloadURL(ref(storage, storagePath));
          return { ...item, src: url };
        }
        if (item.src.startsWith('/api/')) {
          const user = auth.currentUser;
          if (!user) throw new Error('Authentication required');
          const token = await user.getIdToken();
          const response = await fetch(item.src, {
            headers: { Authorization: `Bearer ${token}` }
          });
          if (!response.ok) throw new Error(`Media request failed: ${response.status}`);
          const url = URL.createObjectURL(await response.blob());
          nextObjectUrls.push(url);
          return { ...item, src: url };
        }
        return item;
      } catch {
        console.warn('[Porodica] Media resolution failed', { mediaId: item.id });
        return { ...item, src: '' };
      }
    })).then((resolved) => {
      if (!active) {
        nextObjectUrls.forEach((url) => URL.revokeObjectURL(url));
        return;
      }
      objectUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
      objectUrlsRef.current = nextObjectUrls;
      setState({ signature, items: resolved });
    });
    return () => {
      active = false;
    };
  }, [signature]);

  return state.signature === signature ? state.items : items.map(withoutRemoteSource);
}

export function useMediaSource(item: AtlasMediaItem | null | undefined): string {
  const resolved = useResolvedMedia(item ? [item] : []);
  return resolved[0]?.src ?? '';
}
