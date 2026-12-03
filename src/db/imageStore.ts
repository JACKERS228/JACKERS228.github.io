import { useEffect, useState } from 'react';
import { db } from './database';
import type { ImageRef } from '../types';
import { makeId } from '../utils/id';

const objectUrlCache = new Map<string, string>();

/**
 * Stores a user-uploaded File/Blob into IndexedDB `assets` table and returns an ImageRef.
 */
export async function saveImageFile(worldId: string, file: Blob): Promise<ImageRef> {
  const assetId = makeId('img');
  await db.assets.put({
    id: assetId,
    worldId,
    mimeType: file.type || 'image/png',
    blob: file,
    createdAt: Date.now(),
  });
  const url = URL.createObjectURL(file);
  objectUrlCache.set(assetId, url);
  return { kind: 'blob', value: assetId };
}

export async function getBlobObjectUrl(assetId: string): Promise<string | null> {
  const cached = objectUrlCache.get(assetId);
  if (cached) return cached;

  const row = await db.assets.get(assetId);
  if (!row) return null;
  const url = URL.createObjectURL(row.blob);
  objectUrlCache.set(assetId, url);
  return url;
}

export async function deleteWorldAssets(worldId: string): Promise<void> {
  const rows = await db.assets.where('worldId').equals(worldId).toArray();
  for (const row of rows) {
    const cached = objectUrlCache.get(row.id);
    if (cached) {
      URL.revokeObjectURL(cached);
      objectUrlCache.delete(row.id);
    }
  }
  await db.assets.where('worldId').equals(worldId).delete();
}

export function useImageUrl(ref?: ImageRef): string | null {
  const [resolved, setResolved] = useState<string | null>(() => {
    if (!ref) return null;
    if (ref.kind === 'url') return ref.value || null;
    return objectUrlCache.get(ref.value) ?? null;
  });

  useEffect(() => {
    let cancelled = false;
    if (!ref) {
      setResolved(null);
      return;
    }
    if (ref.kind === 'url') {
      setResolved(ref.value || null);
      return;
    }
    const cached = objectUrlCache.get(ref.value);
    if (cached) {
      setResolved(cached);
      return;
    }
    getBlobObjectUrl(ref.value).then((url) => {
      if (!cancelled) setResolved(url);
    });
    return () => {
      cancelled = true;
    };
  }, [ref?.kind, ref?.value]);

  return resolved;
}
