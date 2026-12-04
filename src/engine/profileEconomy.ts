import { createBlankWorld } from '../data/defaultWorld';
import { createDefaultCareerStats, normalizeCareerStats } from '../data/normalizeWorld';
import type {
  BattleVictoryRewards,
  CardGradeRecord,
  CardKind,
  ImageRef,
  PlayerCareerStats,
  PlayerProfile,
  WorldData,
} from '../types';
import { deepClone, makeId } from '../utils/id';

export function addProfileCurrencySpent(
  careerStats: PlayerCareerStats | undefined,
  currencyId: string,
  amount: number,
  pullHistoryCount = 0
): PlayerCareerStats {
  const base = normalizeCareerStats(careerStats, pullHistoryCount);
  if (amount <= 0) return base;
  return {
    ...base,
    currencySpentById: {
      ...base.currencySpentById,
      [currencyId]: (base.currencySpentById[currencyId] ?? 0) + amount,
    },
    totalCurrencySpent: base.totalCurrencySpent + amount,
  };
}

export function getActiveProfile(world: WorldData): PlayerProfile {
  return (
    world.profiles.find((p) => p.id === world.activeProfileId) ??
    world.profiles[0]
  );
}

/**
 * Mirrors top-level `world.tcg.{collection, binders, decks, pullHistory}` and `world.ecosystem`
 * back into the active profile inside `world.profiles`, pruning any fallen Champions automatically.
 */
export function syncActiveProfileSnapshot(world: WorldData): WorldData {
  const livingIds = new Set(
    world.ecosystem.characters.filter((c) => c.alive).map((c) => c.id)
  );
  const profiles = world.profiles.map((p) => {
    if (p.id !== world.activeProfileId) return p;
    return {
      ...p,
      collection: world.tcg.collection,
      binders: world.tcg.binders,
      decks: world.tcg.decks,
      pullHistory: world.tcg.pullHistory,
      ecosystem: world.ecosystem,
      championCharacterIds: p.championCharacterIds.filter((id) => livingIds.has(id)),
    };
  });
  return { ...world, profiles };
}

export function applySwitchProfile(world: WorldData, targetProfileId: string): WorldData {
  const synced = syncActiveProfileSnapshot(world);
  const target = synced.profiles.find((p) => p.id === targetProfileId);
  if (!target) return synced;

  return {
    ...synced,
    activeProfileId: target.id,
    tcg: {
      ...synced.tcg,
      collection: target.collection,
      binders: target.binders,
      decks: target.decks,
      pullHistory: target.pullHistory,
    },
    ecosystem: target.ecosystem,
  };
}

export function applyCreateProfile(
  world: WorldData,
  name: string,
  options?: {
    avatarColor?: string;
    cloneEcosystem?: boolean;
    starterPacksCount?: number;
  }
): { world: WorldData; createdProfile: PlayerProfile } {
  const synced = syncActiveProfileSnapshot(world);
  const now = Date.now();
  const startingCurrencies: Record<string, number> = {};
  for (const c of synced.settings.currencies) {
    startingCurrencies[c.id] = c.startingAmount;
  }

  const starterCount = options?.starterPacksCount ?? 2;
  const packInventory: Record<string, number> = {};
  for (const p of synced.tcg.boosterPacks) {
    if (starterCount > 0) packInventory[p.id] = starterCount;
  }

  const freshBinder = {
    id: makeId('binder'),
    name: `${name}'s Main Binder`,
    description: 'Primary collector binder.',
    coverColor: '#1e293b',
    spineColor: options?.avatarColor ?? '#38bdf8',
    slotsPerPage: 9,
    entryIds: [],
    createdAt: now,
  };

  const baseEco = options?.cloneEcosystem
    ? deepClone(synced.ecosystem)
    : createBlankWorld().ecosystem;

  const createdProfile: PlayerProfile = {
    id: makeId('prof'),
    name: name.trim() || `Player ${synced.profiles.length + 1}`,
    avatarColor: options?.avatarColor ?? '#a855f7',
    createdAt: now,
    currencies: startingCurrencies,
    packInventory,
    boxInventory: {},
    collection: [],
    binders: [freshBinder],
    decks: [],
    pullHistory: [],
    careerStats: createDefaultCareerStats(0),
    unlockedChampionSlots: 1,
    championCharacterIds: [],
    ecosystem: baseEco,
  };

  const withProfile: WorldData = {
    ...synced,
    profiles: [...synced.profiles, createdProfile],
  };

  return {
    world: withProfile,
    createdProfile,
  };
}

export function applyBuyBoosterPack(
  world: WorldData,
  packId: string,
  currencyId: string,
  quantity = 1
): { world: WorldData; ok: boolean; error?: string } {
  const pack = world.tcg.boosterPacks.find((p) => p.id === packId);
  if (!pack) return { world, ok: false, error: 'Booster pack not found.' };

  const active = getActiveProfile(world);
  const priceObj = pack.prices?.find((pr) => pr.currencyId === currencyId);
  const unitPrice = priceObj?.amount ?? 0;
  const totalCost = unitPrice * Math.max(1, quantity);

  if (!world.settings.featureToggles.sandboxFreeMode && totalCost > 0) {
    const balance = active.currencies[currencyId] ?? 0;
    if (balance < totalCost) {
      const curName = world.settings.currencies.find((c) => c.id === currencyId)?.name ?? 'Currency';
      return { world, ok: false, error: `Needs ${totalCost} ${curName} (you have ${balance}).` };
    }
  }

  const nextProfiles = world.profiles.map((p) => {
    if (p.id !== active.id) return p;
    const nextCurrencies = { ...p.currencies };
    let nextCareer = normalizeCareerStats(p.careerStats, p.pullHistory.length);
    if (!world.settings.featureToggles.sandboxFreeMode && totalCost > 0) {
      nextCurrencies[currencyId] = Math.max(0, (nextCurrencies[currencyId] ?? 0) - totalCost);
      nextCareer = addProfileCurrencySpent(nextCareer, currencyId, totalCost, p.pullHistory.length);
    }
    return {
      ...p,
      currencies: nextCurrencies,
      careerStats: nextCareer,
      packInventory: {
        ...p.packInventory,
        [packId]: (p.packInventory[packId] ?? 0) + Math.max(1, quantity),
      },
    };
  });

  return { world: { ...world, profiles: nextProfiles }, ok: true };
}

export function applyConsumeBoosterPacks(
  world: WorldData,
  packId: string,
  quantity = 1
): { world: WorldData; ok: boolean; error?: string } {
  const active = getActiveProfile(world);
  if (world.settings.featureToggles.sandboxFreeMode) {
    return { world, ok: true };
  }

  const owned = active.packInventory[packId] ?? 0;
  if (owned < quantity) {
    return { world, ok: false, error: `You only have ${owned} unopened pack(s) of this type.` };
  }

  const nextProfiles = world.profiles.map((p) =>
    p.id === active.id
      ? {
          ...p,
          packInventory: {
            ...p.packInventory,
            [packId]: Math.max(0, owned - quantity),
          },
        }
      : p
  );

  return { world: { ...world, profiles: nextProfiles }, ok: true };
}

export function applyUnlockChampionSlot(
  world: WorldData
): { world: WorldData; ok: boolean; error?: string } {
  const active = getActiveProfile(world);
  if (active.unlockedChampionSlots >= 3) {
    return { world, ok: false, error: 'All 3 Champion slots are already unlocked.' };
  }

  const costCfg =
    active.unlockedChampionSlots === 1
      ? world.settings.championConfig.slot2Cost
      : world.settings.championConfig.slot3Cost;

  if (!world.settings.featureToggles.sandboxFreeMode && costCfg.amount > 0) {
    const balance = active.currencies[costCfg.currencyId] ?? 0;
    if (balance < costCfg.amount) {
      const curName =
        world.settings.currencies.find((c) => c.id === costCfg.currencyId)?.name ?? 'Currency';
      return {
        world,
        ok: false,
        error: `Needs ${costCfg.amount} ${curName} to unlock Slot ${active.unlockedChampionSlots + 1}.`,
      };
    }
  }

  const nextProfiles = world.profiles.map((p) => {
    if (p.id !== active.id) return p;
    const nextCurrencies = { ...p.currencies };
    let nextCareer = normalizeCareerStats(p.careerStats, p.pullHistory.length);
    if (!world.settings.featureToggles.sandboxFreeMode && costCfg.amount > 0) {
      nextCurrencies[costCfg.currencyId] = Math.max(
        0,
        (nextCurrencies[costCfg.currencyId] ?? 0) - costCfg.amount
      );
      nextCareer = addProfileCurrencySpent(nextCareer, costCfg.currencyId, costCfg.amount, p.pullHistory.length);
    }
    return {
      ...p,
      currencies: nextCurrencies,
      careerStats: nextCareer,
      unlockedChampionSlots: Math.min(3, p.unlockedChampionSlots + 1),
    };
  });

  return { world: { ...world, profiles: nextProfiles }, ok: true };
}

export function applyDesignateChampion(
  world: WorldData,
  charId: string
): { world: WorldData; ok: boolean; error?: string } {
  const active = getActiveProfile(world);
  const ch = world.ecosystem.characters.find((c) => c.id === charId);
  if (!ch || !ch.alive) {
    return { world, ok: false, error: 'Only living characters can be designated as Champions.' };
  }
  if (active.championCharacterIds.includes(charId)) {
    return { world, ok: true };
  }
  if (active.championCharacterIds.length >= active.unlockedChampionSlots) {
    return {
      world,
      ok: false,
      error: `All ${active.unlockedChampionSlots} unlocked Champion slot(s) are occupied. Remove a Champion or unlock another slot.`,
    };
  }

  const nextProfiles = world.profiles.map((p) =>
    p.id === active.id
      ? { ...p, championCharacterIds: [...p.championCharacterIds, charId] }
      : p
  );
  return { world: { ...world, profiles: nextProfiles }, ok: true };
}

export function applyGrantRewardsToProfile(
  world: WorldData,
  profileId: string,
  rewards: BattleVictoryRewards | undefined,
  rng: () => number = Math.random
): {
  world: WorldData;
  currenciesGained: Record<string, number>;
  packsGained: Record<string, number>;
  boxesGained: Record<string, number>;
  cardsGained: Array<{ cardKind: CardKind; entityId: string; variationId: string; quantity: number }>;
} {
  const currenciesGained: Record<string, number> = {};
  const packsGained: Record<string, number> = {};
  const boxesGained: Record<string, number> = {};
  const cardsGained: Array<{ cardKind: CardKind; entityId: string; variationId: string; quantity: number }> = [];
  if (!rewards) return { world, currenciesGained, packsGained, boxesGained, cardsGained };

  for (const c of rewards.currencies) {
    if (c.amount > 0) {
      currenciesGained[c.currencyId] = (currenciesGained[c.currencyId] ?? 0) + c.amount;
    }
  }
  for (const bp of rewards.boosterPacks) {
    if (bp.quantity > 0 && rng() * 100 <= bp.chancePct) {
      packsGained[bp.packId] = (packsGained[bp.packId] ?? 0) + bp.quantity;
    }
  }
  for (const bx of rewards.boxSets ?? []) {
    if (bx.quantity > 0 && rng() * 100 <= bx.chancePct) {
      boxesGained[bx.boxId] = (boxesGained[bx.boxId] ?? 0) + bx.quantity;
    }
  }
  for (const cr of rewards.cards ?? []) {
    if (cr.quantity > 0 && rng() * 100 <= cr.chancePct) {
      cardsGained.push({ ...cr });
    }
  }

  const defaultVar = world.settings.variations[0]?.id ?? 'var_std';
  let activeCollection = [...world.tcg.collection];

  const nextProfiles = world.profiles.map((p) => {
    if (p.id !== profileId) return p;
    const nextCur = { ...p.currencies };
    for (const [cid, amt] of Object.entries(currenciesGained)) {
      nextCur[cid] = (nextCur[cid] ?? 0) + amt;
    }
    const nextInv = { ...p.packInventory };
    for (const [pid, qty] of Object.entries(packsGained)) {
      nextInv[pid] = (nextInv[pid] ?? 0) + qty;
    }
    const nextBoxes = { ...p.boxInventory };
    for (const [bid, qty] of Object.entries(boxesGained)) {
      nextBoxes[bid] = (nextBoxes[bid] ?? 0) + qty;
    }
    let nextCol = profileId === world.activeProfileId ? [...activeCollection] : [...p.collection];
    for (const cr of cardsGained) {
      const def =
        cr.cardKind === 'character'
          ? world.studio.cards.find((c) => c.id === cr.entityId)
          : cr.cardKind === 'pet'
            ? world.studio.pets.find((pt) => pt.id === cr.entityId)
            : cr.cardKind === 'instant'
              ? (world.studio.instants ?? []).find((ins) => ins.id === cr.entityId)
              : world.studio.equipment.find((eq) => eq.id === cr.entityId);
      nextCol = addEntryToCollectionList(
        nextCol,
        cr.cardKind,
        cr.entityId,
        cr.variationId || defaultVar,
        def?.setId,
        cr.quantity,
        'direct'
      );
    }
    if (profileId === world.activeProfileId) {
      activeCollection = nextCol;
    }
    return {
      ...p,
      currencies: nextCur,
      packInventory: nextInv,
      boxInventory: nextBoxes,
      collection: nextCol,
    };
  });

  return {
    world: {
      ...world,
      profiles: nextProfiles,
      tcg: {
        ...world.tcg,
        collection: activeCollection,
      },
    },
    currenciesGained,
    packsGained,
    boxesGained,
    cardsGained,
  };
}

export function addEntryToCollectionList(
  collection: PlayerProfile['collection'],
  cardKind: CardKind,
  entityId: string,
  variationId: string,
  setId: string | undefined,
  qty: number,
  source: 'pack' | 'direct',
  promoStatBoosts?: Record<string, number>,
  promoLabel?: string,
  grade?: CardGradeRecord
): PlayerProfile['collection'] {
  const now = Date.now();
  const hasPromo = Boolean(
    promoStatBoosts && Object.values(promoStatBoosts).some((v) => v !== 0)
  );
  const promoSuffix = hasPromo ? `:promo_${Object.entries(promoStatBoosts!).map(([k, v]) => `${k}${v}`).join('_')}` : '';
  const gradeSuffix = grade ? `:grade_${grade.certNumber}` : '';
  const baseKey = setId
    ? `${cardKind}:${entityId}:${variationId}:${setId}`
    : `${cardKind}:${entityId}:${variationId}`;
  const key = `${baseKey}${promoSuffix}${gradeSuffix}`;
  const idx = collection.findIndex((e) => e.id === key);
  const next = [...collection];
  if (idx >= 0) {
    next[idx] = {
      ...next[idx],
      quantity: Math.max(0, next[idx].quantity + qty),
      obtainedFromPacks:
        source === 'pack' ? next[idx].obtainedFromPacks + qty : next[idx].obtainedFromPacks,
      obtainedDirect:
        source === 'direct' ? next[idx].obtainedDirect + qty : next[idx].obtainedDirect,
    };
  } else if (qty > 0) {
    next.push({
      id: key,
      cardKind,
      entityId,
      variationId,
      setId,
      promoStatBoosts: hasPromo ? { ...promoStatBoosts } : undefined,
      promoLabel,
      grade: grade ? { ...grade } : undefined,
      quantity: qty,
      obtainedFromPacks: source === 'pack' ? qty : 0,
      obtainedDirect: source === 'direct' ? qty : 0,
      firstObtainedAt: now,
    });
  }
  return next;
}

export function applyBuyBoxSet(
  world: WorldData,
  boxId: string,
  currencyId: string,
  quantity = 1
): { world: WorldData; ok: boolean; error?: string } {
  const box = world.tcg.boxSets.find((b) => b.id === boxId);
  if (!box) return { world, ok: false, error: 'Collector Box Set not found.' };

  const active = getActiveProfile(world);
  const priceObj = box.prices?.find((pr) => pr.currencyId === currencyId);
  const totalCost = (priceObj?.amount ?? 0) * Math.max(1, quantity);

  if (!world.settings.featureToggles.sandboxFreeMode && totalCost > 0) {
    const balance = active.currencies[currencyId] ?? 0;
    if (balance < totalCost) {
      const curName = world.settings.currencies.find((c) => c.id === currencyId)?.name ?? 'Currency';
      return { world, ok: false, error: `Needs ${totalCost} ${curName} (you have ${balance}).` };
    }
  }

  const nextProfiles = world.profiles.map((p) => {
    if (p.id !== active.id) return p;
    const nextCurrencies = { ...p.currencies };
    let nextCareer = normalizeCareerStats(p.careerStats, p.pullHistory.length);
    if (!world.settings.featureToggles.sandboxFreeMode && totalCost > 0) {
      nextCurrencies[currencyId] = Math.max(0, (nextCurrencies[currencyId] ?? 0) - totalCost);
      nextCareer = addProfileCurrencySpent(nextCareer, currencyId, totalCost, p.pullHistory.length);
    }
    return {
      ...p,
      currencies: nextCurrencies,
      careerStats: nextCareer,
      boxInventory: {
        ...p.boxInventory,
        [boxId]: (p.boxInventory[boxId] ?? 0) + Math.max(1, quantity),
      },
    };
  });

  return { world: { ...world, profiles: nextProfiles }, ok: true };
}

export function applyOpenBoxSet(
  world: WorldData,
  boxId: string
): {
  world: WorldData;
  ok: boolean;
  error?: string;
  promoAdded?: PlayerProfile['collection'][number];
  packsAdded: Array<{ packId: string; quantity: number }>;
} {
  const box = world.tcg.boxSets.find((b) => b.id === boxId);
  if (!box) return { world, ok: false, error: 'Box Set not found.', packsAdded: [] };

  const active = getActiveProfile(world);
  const isSandbox = world.settings.featureToggles.sandboxFreeMode;
  const owned = active.boxInventory[boxId] ?? 0;
  if (!isSandbox && owned < 1) {
    return { world, ok: false, error: 'You do not own any unopened Box Sets of this type.', packsAdded: [] };
  }

  let nextCollection = [...world.tcg.collection];
  let promoAdded: PlayerProfile['collection'][number] | undefined;

  if (box.featuredPromo) {
    const { cardKind, entityId, variationId, statBoosts, badgeLabel } = box.featuredPromo;
    const entity =
      cardKind === 'character'
        ? world.studio.cards.find((c) => c.id === entityId)
        : cardKind === 'pet'
          ? world.studio.pets.find((p) => p.id === entityId)
          : cardKind === 'instant'
            ? (world.studio.instants ?? []).find((ins) => ins.id === entityId)
            : world.studio.equipment.find((e) => e.id === entityId);

    nextCollection = addEntryToCollectionList(
      nextCollection,
      cardKind,
      entityId,
      variationId,
      entity?.setId,
      1,
      'pack',
      statBoosts,
      badgeLabel ?? 'BOX PROMO'
    );
    promoAdded = nextCollection[nextCollection.length - 1];
  }

  const packsAdded = box.includedPacks.filter((ip) => ip.quantity > 0);
  const nextProfiles = world.profiles.map((p) => {
    if (p.id !== active.id) return p;
    const nextBoxInv = { ...p.boxInventory };
    if (!isSandbox) nextBoxInv[boxId] = Math.max(0, owned - 1);
    const nextPackInv = { ...p.packInventory };
    for (const ip of packsAdded) {
      nextPackInv[ip.packId] = (nextPackInv[ip.packId] ?? 0) + ip.quantity;
    }
    const career = normalizeCareerStats(p.careerStats, p.pullHistory.length);
    return {
      ...p,
      collection: nextCollection,
      boxInventory: nextBoxInv,
      packInventory: nextPackInv,
      careerStats: {
        ...career,
        boxesOpened: career.boxesOpened + 1,
      },
    };
  });

  const nextWorld = syncActiveProfileSnapshot({
    ...world,
    profiles: nextProfiles,
    tcg: { ...world.tcg, collection: nextCollection },
  });

  return { world: nextWorld, ok: true, promoAdded, packsAdded };
}

export function applyUpdateProfileMeta(
  world: WorldData,
  profileId: string,
  patch: { name?: string; avatarColor?: string; avatarImage?: ImageRef }
): WorldData {
  return {
    ...world,
    profiles: world.profiles.map((p) => (p.id === profileId ? { ...p, ...patch } : p)),
  };
}
