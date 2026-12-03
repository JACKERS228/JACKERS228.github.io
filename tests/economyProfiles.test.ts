import { describe, expect, it } from 'vitest';
import { normalizeWorldData } from '../src/data/normalizeWorld';
import { createSampleUniverse } from '../src/data/sampleUniverse';
import {
  applyBuyBoosterPack,
  applyConsumeBoosterPacks,
  applyCreateProfile,
  applyDesignateChampion,
  applyGrantRewardsToProfile,
  applySwitchProfile,
  applyUnlockChampionSlot,
  getActiveProfile,
} from '../src/engine/profileEconomy';

describe('profileEconomy & champion system', () => {
  it('creates isolated profiles and switches collections, currencies, packs, and ecosystems cleanly', () => {
    const world = createSampleUniverse();
    const { world: withP2, createdProfile: p2 } = applyCreateProfile(world, 'Player Two', {
      avatarColor: '#f43f5e',
      starterPacksCount: 1,
    });

    expect(withP2.profiles).toHaveLength(2);
    const switched = applySwitchProfile(withP2, p2.id);
    expect(switched.activeProfileId).toBe(p2.id);
    expect(switched.tcg.collection).toHaveLength(0);
    expect(getActiveProfile(switched).name).toBe('Player Two');

    const backToP1 = applySwitchProfile(switched, world.profiles[0].id);
    expect(backToP1.activeProfileId).toBe(world.profiles[0].id);
    expect(backToP1.tcg.collection.length).toBeGreaterThan(0);
  });

  it('buys booster packs using currencies and enforces packInventory unless sandboxFreeMode is on', () => {
    const world = createSampleUniverse();
    const pack = world.tcg.boosterPacks[0];
    const currencyId = pack.prices[0].currencyId;
    const price = pack.prices[0].amount;
    const startGold = getActiveProfile(world).currencies[currencyId];
    const startInv = getActiveProfile(world).packInventory[pack.id] ?? 0;

    const bought = applyBuyBoosterPack(world, pack.id, currencyId, 1);
    expect(bought.ok).toBe(true);
    expect(getActiveProfile(bought.world).currencies[currencyId]).toBe(startGold - price);
    expect(getActiveProfile(bought.world).packInventory[pack.id]).toBe(startInv + 1);

    const tooExpensive = applyBuyBoosterPack(world, pack.id, currencyId, 999);
    expect(tooExpensive.ok).toBe(false);

    const consumed = applyConsumeBoosterPacks(bought.world, pack.id, startInv + 1);
    expect(consumed.ok).toBe(true);
    expect(getActiveProfile(consumed.world).packInventory[pack.id]).toBe(0);

    const blockedEmpty = applyConsumeBoosterPacks(consumed.world, pack.id, 1);
    expect(blockedEmpty.ok).toBe(false);

    // Sandbox Free Mode allows opening without owned packs
    const sandboxWorld = {
      ...consumed.world,
      settings: {
        ...consumed.world.settings,
        featureToggles: { ...consumed.world.settings.featureToggles, sandboxFreeMode: true },
      },
    };
    expect(applyConsumeBoosterPacks(sandboxWorld, pack.id, 1).ok).toBe(true);
  });

  it('unlocks Champion slots up to max 3 with configurable currency cost and handles champion designation', () => {
    const world = createSampleUniverse();
    const slot2Cost = world.settings.championConfig.slot2Cost;
    expect(getActiveProfile(world).unlockedChampionSlots).toBe(1);

    // Slot 1 is already occupied by eco_kael in sampleUniverse
    const dupFail = applyDesignateChampion(world, 'eco_vesper');
    expect(dupFail.ok).toBe(false);

    // Unlock Slot 2
    const unlocked2 = applyUnlockChampionSlot(world);
    expect(unlocked2.ok).toBe(true);
    expect(getActiveProfile(unlocked2.world).unlockedChampionSlots).toBe(2);
    expect(getActiveProfile(unlocked2.world).currencies[slot2Cost.currencyId]).toBe(
      getActiveProfile(world).currencies[slot2Cost.currencyId] - slot2Cost.amount
    );

    const designated2 = applyDesignateChampion(unlocked2.world, 'eco_vesper');
    expect(designated2.ok).toBe(true);
    expect(getActiveProfile(designated2.world).championCharacterIds).toContain('eco_vesper');

    // Give enough shards to unlock Slot 3 and verify max cap = 3
    const richForSlot3 = {
      ...designated2.world,
      profiles: designated2.world.profiles.map((p) =>
        p.id === designated2.world.activeProfileId
          ? {
              ...p,
              currencies: {
                ...p.currencies,
                [designated2.world.settings.championConfig.slot3Cost.currencyId]: 999,
              },
            }
          : p
      ),
    };
    const unlocked3 = applyUnlockChampionSlot(richForSlot3);
    expect(unlocked3.ok).toBe(true);
    expect(getActiveProfile(unlocked3.world).unlockedChampionSlots).toBe(3);

    const beyondMax = applyUnlockChampionSlot(unlocked3.world);
    expect(beyondMax.ok).toBe(false);
  });

  it('grants TCG Battle victory rewards to winning profile and migrates legacy worlds without profiles', () => {
    const world = createSampleUniverse();
    const rewarded = applyGrantRewardsToProfile(
      world,
      world.activeProfileId,
      {
        currencies: [{ currencyId: 'cur_gold', amount: 225 }],
        boosterPacks: [{ packId: world.tcg.boosterPacks[0].id, quantity: 1, chancePct: 100 }],
      },
      () => 0.1
    );
    expect(rewarded.currenciesGained.cur_gold).toBe(225);
    expect(getActiveProfile(rewarded.world).currencies.cur_gold).toBe(
      getActiveProfile(world).currencies.cur_gold + 225
    );

    // Legacy migration test
    const legacy = JSON.parse(JSON.stringify(world));
    delete legacy.profiles;
    delete legacy.activeProfileId;
    delete legacy.settings.currencies;
    delete legacy.settings.championConfig;

    const upgraded = normalizeWorldData(legacy);
    expect(upgraded.profiles).toHaveLength(1);
    expect(upgraded.activeProfileId).toBe(upgraded.profiles[0].id);
    expect(upgraded.settings.currencies.length).toBeGreaterThan(0);
    expect(upgraded.settings.championConfig.slot2Cost.amount).toBeGreaterThan(0);
  });

  it('grants Box Sets and Specific Cards in TCG Battle Victory Rewards', () => {
    const world = createSampleUniverse();
    const boxId = world.tcg.boxSets[0].id;
    const cardId = world.studio.cards[0].id;
    const varId = world.settings.variations[0].id;

    const sumQty = (col: typeof world.tcg.collection) =>
      col
        .filter((e) => e.cardKind === 'character' && e.entityId === cardId && e.variationId === varId)
        .reduce((s, e) => s + e.quantity, 0);
    const prevBoxQty = getActiveProfile(world).boxInventory[boxId] ?? 0;
    const prevCardQty = sumQty(getActiveProfile(world).collection);

    const res = applyGrantRewardsToProfile(
      world,
      world.activeProfileId,
      {
        currencies: [],
        boosterPacks: [],
        boxSets: [{ boxId, quantity: 1, chancePct: 100 }],
        cards: [{ cardKind: 'character', entityId: cardId, variationId: varId, quantity: 2, chancePct: 100 }],
      },
      () => 0.05
    );

    expect(res.boxesGained[boxId]).toBe(1);
    expect(res.cardsGained).toHaveLength(1);
    expect(res.cardsGained[0].quantity).toBe(2);
    expect(getActiveProfile(res.world).boxInventory[boxId]).toBe(prevBoxQty + 1);
    expect(sumQty(res.world.tcg.collection)).toBe(prevCardQty + 2);
  });
});
