import { useEffect, useState } from 'react';
import { getMediaObjectUrl } from '../db/indexedDb';
import { requestB2ViewUrl, type MediaStorageProvider } from '../services/mediaStorage';

/**
 * Resolves a media source preferring inline URL/dataUrl when present,
 * otherwise lazily hydrating the binary Blob from IndexedDB as an Object URL,
 * or minting a short-lived B2 view URL for provider-backed media.
 */
export function useResolvedMediaUrl(
  inlineSrc?: string,
  blobKey?: string,
  storageKey?: string,
  storageProvider?: MediaStorageProvider
): string | undefined {
  const [resolved, setResolved] = useState<string | undefined>(inlineSrc);

  useEffect(() => {
    if (inlineSrc) {
      setResolved(inlineSrc);
      return;
    }

    if (storageProvider === 'b2' && storageKey) {
      let cancelled = false;
      setResolved(undefined);
      void requestB2ViewUrl(storageKey)
        .then((url) => {
          if (!cancelled) setResolved(url);
        })
        .catch(() => {
          if (!cancelled) setResolved(undefined);
        });
      return () => {
        cancelled = true;
      };
    }

    if (!blobKey) {
      setResolved(undefined);
      return;
    }

    let cancelled = false;
    void getMediaObjectUrl(blobKey).then((url) => {
      if (!cancelled) setResolved(url);
    });
    return () => {
      cancelled = true;
    };
  }, [inlineSrc, blobKey, storageKey, storageProvider]);

  return resolved;
}
