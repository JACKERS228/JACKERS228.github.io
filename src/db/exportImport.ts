import JSZip from 'jszip';
import { db } from './database';
import type { WorldData } from '../types';
import { makeId } from '../utils/id';

const MIME_TO_EXT: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/svg+xml': 'svg',
};

const EXT_TO_MIME: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif',
  svg: 'image/svg+xml',
};

interface ZipManifestAsset {
  id: string;
  mimeType: string;
  path: string;
}

export async function exportWorldToZip(world: WorldData): Promise<Blob> {
  const zip = new JSZip();
  const assets = await db.assets.where('worldId').equals(world.id).toArray();
  const manifestAssets: ZipManifestAsset[] = [];

  for (const asset of assets) {
    const ext = MIME_TO_EXT[asset.mimeType] || 'bin';
    const path = `assets/${asset.id}.${ext}`;
    zip.file(path, asset.blob);
    manifestAssets.push({
      id: asset.id,
      mimeType: asset.mimeType,
      path,
    });
  }

  zip.file('world.json', JSON.stringify(world, null, 2));
  zip.file('assets-manifest.json', JSON.stringify(manifestAssets, null, 2));

  return zip.generateAsync({ type: 'blob' });
}

export async function importWorldFromZip(file: File): Promise<WorldData> {
  const zip = await JSZip.loadAsync(file);
  const worldFile = zip.file('world.json');
  if (!worldFile) {
    throw new Error('Invalid backup archive: missing world.json');
  }
  const worldText = await worldFile.async('string');
  const parsed = JSON.parse(worldText) as WorldData;

  // Assign a fresh world ID so importing never clobbers an existing world accidentally
  const newWorldId = makeId('world');
  const now = Date.now();
  const importedWorld: WorldData = {
    ...parsed,
    id: newWorldId,
    name: `${parsed.name} (Imported)`,
    updatedAt: now,
  };

  const manifestFile = zip.file('assets-manifest.json');
  if (manifestFile) {
    const manifest = JSON.parse(await manifestFile.async('string')) as ZipManifestAsset[];
    for (const item of manifest) {
      const assetEntry = zip.file(item.path);
      if (!assetEntry) continue;
      const blob = await assetEntry.async('blob');
      const ext = item.path.split('.').pop()?.toLowerCase() ?? 'png';
      const mimeType = item.mimeType || EXT_TO_MIME[ext] || 'image/png';
      await db.assets.put({
        id: item.id,
        worldId: newWorldId,
        mimeType,
        blob: new Blob([blob], { type: mimeType }),
        createdAt: now,
      });
    }
  }

  await db.worlds.put({
    id: importedWorld.id,
    name: importedWorld.name,
    updatedAt: importedWorld.updatedAt,
    data: importedWorld,
  });

  return importedWorld;
}
