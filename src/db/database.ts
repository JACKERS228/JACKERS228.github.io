import Dexie, { type Table } from 'dexie';
import type { WorldData } from '../types';

export interface StoredWorldRow {
  id: string;
  name: string;
  updatedAt: number;
  data: WorldData;
}

export interface StoredAssetRow {
  id: string;
  worldId: string;
  mimeType: string;
  blob: Blob;
  createdAt: number;
}

class CardMakerSimDB extends Dexie {
  worlds!: Table<StoredWorldRow, string>;
  assets!: Table<StoredAssetRow, string>;

  constructor() {
    super('CardMakerSimDB');
    this.version(1).stores({
      worlds: 'id, name, updatedAt',
      assets: 'id, worldId, createdAt',
    });
  }
}

export const db = new CardMakerSimDB();
