import type { WorldData } from '../types';

export interface StoredWorldRecord {
  id: string;
  name: string;
  updatedAt: number;
  data: WorldData;
}

export interface WorldStorageAdapter {
  listWorlds: () => Promise<StoredWorldRecord[]>;
  getWorld: (worldId: string) => Promise<StoredWorldRecord | null>;
  saveWorld: (record: StoredWorldRecord) => Promise<void>;
  deleteWorld: (worldId: string) => Promise<void>;
}

const memoryMap = new Map<string, StoredWorldRecord>();

const memoryFallbackAdapter: WorldStorageAdapter = {
  async listWorlds() {
    return Array.from(memoryMap.values()).sort((a, b) => b.updatedAt - a.updatedAt);
  },
  async getWorld(worldId: string) {
    return memoryMap.get(worldId) ?? null;
  },
  async saveWorld(record: StoredWorldRecord) {
    memoryMap.set(record.id, record);
  },
  async deleteWorld(worldId: string) {
    memoryMap.delete(worldId);
  },
};

let activeAdapter: WorldStorageAdapter = memoryFallbackAdapter;

export function registerWorldStorageAdapter(adapter: WorldStorageAdapter): void {
  activeAdapter = adapter;
}

export function getWorldStorageAdapter(): WorldStorageAdapter {
  return activeAdapter;
}
