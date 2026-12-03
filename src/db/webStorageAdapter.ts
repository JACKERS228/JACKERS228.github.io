import { db } from './database';
import { deleteWorldAssets } from './imageStore';
import { registerWorldStorageAdapter, type StoredWorldRecord, type WorldStorageAdapter } from './storageAdapter';

export const webWorldStorageAdapter: WorldStorageAdapter = {
  async listWorlds(): Promise<StoredWorldRecord[]> {
    return db.worlds.orderBy('updatedAt').reverse().toArray();
  },
  async getWorld(worldId: string): Promise<StoredWorldRecord | null> {
    const row = await db.worlds.get(worldId);
    return row ?? null;
  },
  async saveWorld(record: StoredWorldRecord): Promise<void> {
    await db.worlds.put(record);
  },
  async deleteWorld(worldId: string): Promise<void> {
    await db.worlds.delete(worldId);
    await deleteWorldAssets(worldId);
  },
};

registerWorldStorageAdapter(webWorldStorageAdapter);
