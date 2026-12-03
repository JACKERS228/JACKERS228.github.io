import { describe, expect, it } from 'vitest';
import { createBlankWorld } from '../src/data/defaultWorld';
import {
  getWorldStorageAdapter,
  registerWorldStorageAdapter,
  type StoredWorldRecord,
  type WorldStorageAdapter,
} from '../src/db/storageAdapter';
import { useGameStore } from '../src/store/useGameStore';

describe('WorldStorageAdapter & cross-platform store decoupling', () => {
  it('supports registering a custom storage adapter (e.g. Android SQLite) and persisting worlds through useGameStore', async () => {
    const records = new Map<string, StoredWorldRecord>();
    const customAdapter: WorldStorageAdapter = {
      async listWorlds() {
        return Array.from(records.values()).sort((a, b) => b.updatedAt - a.updatedAt);
      },
      async getWorld(worldId) {
        return records.get(worldId) ?? null;
      },
      async saveWorld(record) {
        records.set(record.id, record);
      },
      async deleteWorld(worldId) {
        records.delete(worldId);
      },
    };

    registerWorldStorageAdapter(customAdapter);
    expect(getWorldStorageAdapter()).toBe(customAdapter);

    useGameStore.setState({ initialized: false, worldsList: [], activeWorld: null });
    await useGameStore.getState().init();

    const state = useGameStore.getState();
    expect(state.initialized).toBe(true);
    expect(state.activeWorld).not.toBeNull();
    expect(records.size).toBe(1);

    await state.createNewWorld('Android Test World', false);
    expect(useGameStore.getState().activeWorld?.name).toBe('Android Test World');
    expect(records.size).toBe(2);

    const blank = createBlankWorld('Imported From Backup');
    await useGameStore.getState().importLoadedWorld(blank);
    expect(records.get(blank.id)?.name).toBe('Imported From Backup');
  });
});
