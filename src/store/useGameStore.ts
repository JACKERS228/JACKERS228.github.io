import { create } from 'zustand';
import { getWorldStorageAdapter } from '../db/storageAdapter';
import { createBlankWorld } from '../data/defaultWorld';
import { normalizeCareerStats, normalizeWorldData } from '../data/normalizeWorld';
import { createSampleUniverse } from '../data/sampleUniverse';
import {
  evaluateHaggleOffer,
  estimateCardValue,
  generateNpcMarketListings,
  generateNpcTradeRequests,
  simulateNpcAuctionRound,
  simulateNpcTradeFills,
} from '../engine/marketEngine';
import { calculateGradingCost, getGradingConfig, rollCardGrade } from '../engine/gradingEngine';
import {
  addEntryToCollectionList,
  addProfileCurrencySpent,
  applyBuyBoosterPack,
  applyBuyBoxSet,
  applyConsumeBoosterPacks,
  applyCreateProfile,
  applyDesignateChampion,
  applyGrantRewardsToProfile,
  applyOpenBoxSet,
  applySwitchProfile,
  applyUnlockChampionSlot,
  applyUpdateProfileMeta,
  getActiveProfile,
  syncActiveProfileSnapshot,
} from '../engine/profileEconomy';
import type {
  BattleRuleset,
  BattleVictoryRewards,
  BoardMode,
  BoosterPackDef,
  BoxSetDef,
  CardGradeRecord,
  CardKind,
  CharacterCard,
  ChronicleEntry,
  CollectionBinderDef,
  CollectionEntry,
  DeckDef,
  EcosystemCharacter,
  EcosystemState,
  EquipmentDef,
  Faction,
  FactionWarDef,
  ImageRef,
  InstantDef,
  MarketAssetSpec,
  MarketListing,
  MarketTradeRequest,
  PackPullItem,
  PetDef,
  Relationship,
  SynergyDef,
  TournamentDef,
  WorldBossDef,
  WorldData,
  WorldSettings,
} from '../types';
import { makeId } from '../utils/id';

export interface WorldSummary {
  id: string;
  name: string;
  updatedAt: number;
}

export type ActiveRealm = 'studio' | 'ecosystem' | 'tcg' | 'settings';

interface GameStoreState {
  initialized: boolean;
  worldsList: WorldSummary[];
  activeWorld: WorldData | null;
  activeRealm: ActiveRealm;
  activeSubTab: string;

  init: () => Promise<void>;
  setRealm: (realm: ActiveRealm, subTab?: string) => void;
  setSubTab: (subTab: string) => void;

  // World management
  switchWorld: (worldId: string) => Promise<void>;
  createNewWorld: (name: string, useSample?: boolean) => Promise<void>;
  importLoadedWorld: (world: WorldData) => Promise<void>;
  deleteWorld: (worldId: string) => Promise<void>;
  renameActiveWorld: (name: string, description?: string) => void;

  // Generic mutator (updates updatedAt + schedules save)
  updateWorld: (updater: (world: WorldData) => WorldData) => void;
  updateSettings: (updater: (settings: WorldSettings) => WorldSettings) => void;

  // Studio actions
  upsertCard: (card: CharacterCard) => void;
  deleteCard: (cardId: string) => void;
  upsertPet: (pet: PetDef) => void;
  deletePet: (petId: string) => void;
  upsertEquipment: (eq: EquipmentDef) => void;
  deleteEquipment: (eqId: string) => void;
  upsertInstant: (instant: InstantDef) => void;
  deleteInstant: (instantId: string) => void;
  upsertSynergy: (synergy: SynergyDef) => void;
  deleteSynergy: (synergyId: string) => void;

  // Profile, Economy & Champion actions
  switchProfile: (profileId: string) => void;
  createProfile: (
    name: string,
    options?: { avatarColor?: string; cloneEcosystem?: boolean; starterPacksCount?: number }
  ) => string | null;
  updateProfileMeta: (
    profileId: string,
    patch: { name?: string; avatarColor?: string; avatarImage?: ImageRef }
  ) => void;
  deleteProfile: (profileId: string) => void;
  adjustProfileCurrency: (profileId: string, currencyId: string, delta: number) => void;
  addProfilePacks: (profileId: string, packId: string, quantity: number) => void;
  addProfileBoxes: (profileId: string, boxId: string, quantity: number) => void;
  buyBoosterPack: (packId: string, currencyId: string, quantity?: number) => { ok: boolean; error?: string };
  consumeBoosterPacks: (packId: string, quantity?: number) => { ok: boolean; error?: string };
  buyBoxSet: (boxId: string, currencyId: string, quantity?: number) => { ok: boolean; error?: string };
  openOwnedBoxSet: (boxId: string) => {
    ok: boolean;
    error?: string;
    packsAdded: Array<{ packId: string; quantity: number }>;
  };
  unlockNextChampionSlot: () => { ok: boolean; error?: string };
  designateChampion: (charId: string) => { ok: boolean; error?: string };
  removeChampion: (charId: string) => void;
  grantBattleRewardsToProfile: (
    profileId: string,
    rewards: BattleVictoryRewards | undefined
  ) => {
    currenciesGained: Record<string, number>;
    packsGained: Record<string, number>;
    boxesGained: Record<string, number>;
    cardsGained: Array<{ cardKind: CardKind; entityId: string; variationId: string; quantity: number }>;
  };

  // TCG actions (strictly separate from Ecosystem)
  upsertBoosterPack: (pack: BoosterPackDef) => void;
  deleteBoosterPack: (packId: string) => void;
  upsertBoxSet: (box: BoxSetDef) => void;
  deleteBoxSet: (boxId: string) => void;
  recordPackPulls: (packId: string, packName: string, pulls: PackPullItem[], packsCount?: number) => void;
  recordMatchResult: (
    profileId: string,
    boardMode: BoardMode,
    battleMode: 'ai' | 'hotseat',
    won: boolean
  ) => void;
  addDirectToCollection: (
    cardKind: CardKind,
    entityId: string,
    variationId: string,
    qty?: number,
    setId?: string,
    promoStatBoosts?: Record<string, number>,
    promoLabel?: string
  ) => void;
  setCollectionQuantity: (entryId: string, qty: number) => void;
  gradeCollectionCard: (entryId: string) => {
    ok: boolean;
    error?: string;
    gradedEntry?: CollectionEntry;
    grade?: CardGradeRecord;
    costPaid?: number;
    currencyId?: string;
    deteriorationSteps?: number;
  };
  upsertBinder: (binder: CollectionBinderDef) => void;
  deleteBinder: (binderId: string) => void;
  upsertDeck: (deck: DeckDef) => void;
  deleteDeck: (deckId: string) => void;
  upsertRuleset: (ruleset: BattleRuleset) => void;
  deleteRuleset: (rulesetId: string) => void;

  // Auction House & Market
  refreshMarketListings: (count?: number, force?: boolean) => { ok: boolean; remainingSec?: number };
  buyMarketListing: (listingId: string) => { ok: boolean; error?: string };
  submitHaggleOffer: (
    listingId: string,
    offerAmount: number
  ) => { ok: boolean; accepted: boolean; walkedAway: boolean; message: string };
  placeMarketBid: (listingId: string, bidAmount: number) => { ok: boolean; error?: string };
  createPlayerMarketListing: (
    input: Omit<MarketListing, 'id' | 'sellerType' | 'sellerId' | 'sellerName' | 'createdAt'>
  ) => { ok: boolean; error?: string };
  cancelPlayerMarketListing: (listingId: string) => void;
  advanceAuctionRound: () => {
    ok: boolean;
    remainingSec?: number;
    events: string[];
    revenueByCurrency?: Record<string, number>;
    wonCount?: number;
  };
  createPlayerTradeRequest: (
    input: Omit<MarketTradeRequest, 'id' | 'posterType' | 'posterId' | 'posterName' | 'createdAt'>
  ) => { ok: boolean; error?: string };
  cancelPlayerTradeRequest: (tradeId: string) => void;
  fulfillTradeRequest: (tradeId: string) => { ok: boolean; error?: string };

  // Ecosystem actions (player-directed God Mode, strictly separate from TCG)
  updateEcosystem: (updater: (eco: EcosystemState) => EcosystemState) => void;
  addCharacterToEcosystem: (char: EcosystemCharacter, chronicleNote?: string) => void;
  upsertEcosystemCharacter: (char: EcosystemCharacter) => void;
  deleteEcosystemCharacter: (charId: string) => void;
  upsertRelationship: (rel: Relationship, chronicleNote?: string) => void;
  deleteRelationship: (relId: string) => void;
  upsertFaction: (faction: Faction) => void;
  deleteFaction: (factionId: string) => void;
  upsertWorldBoss: (boss: WorldBossDef) => void;
  deleteWorldBoss: (bossId: string) => void;
  upsertTournament: (tournament: TournamentDef) => void;
  deleteTournament: (tournamentId: string) => void;
  upsertWar: (war: FactionWarDef) => void;
  deleteWar: (warId: string) => void;
  addChronicleEntry: (entry: Omit<ChronicleEntry, 'id' | 'createdAt'>) => void;
}

let saveTimer: ReturnType<typeof setTimeout> | null = null;

function scheduleSave(world: WorldData) {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    void getWorldStorageAdapter().saveWorld({
      id: world.id,
      name: world.name,
      updatedAt: world.updatedAt,
      data: world,
    });
  }, 250);
}

async function flushSave(world: WorldData | null) {
  if (saveTimer) {
    clearTimeout(saveTimer);
    saveTimer = null;
  }
  if (world) {
    await getWorldStorageAdapter().saveWorld({
      id: world.id,
      name: world.name,
      updatedAt: world.updatedAt,
      data: world,
    });
  }
}

function getListingLabel(listing: MarketListing, world: WorldData): string {
  if (listing.itemType === 'bundle') {
    if (listing.bundleTitle) return listing.bundleTitle;
    const total = (listing.bundleItems ?? []).reduce((sum, x) => sum + x.quantity, 0);
    return `Bundle Lot (${total} items)`;
  }
  if (listing.itemType === 'booster_pack') {
    return world.tcg.boosterPacks.find((p) => p.id === listing.packId)?.name ?? 'Booster Pack';
  }
  if (listing.itemType === 'box_set') {
    return world.tcg.boxSets.find((b) => b.id === listing.boxId)?.name ?? 'Box Set';
  }
  if (listing.cardKind === 'character') {
    return world.studio.cards.find((c) => c.id === listing.entityId)?.name ?? 'Card';
  }
  if (listing.cardKind === 'pet') {
    return world.studio.pets.find((p) => p.id === listing.entityId)?.name ?? 'Companion Card';
  }
  if (listing.cardKind === 'instant') {
    return (world.studio.instants ?? []).find((i) => i.id === listing.entityId)?.name ?? 'Instant Card';
  }
  return world.studio.equipment.find((e) => e.id === listing.entityId)?.name ?? 'Equipment Card';
}

function matchCollectionEntry(
  entry: CollectionEntry,
  spec: MarketAssetSpec,
  defaultVarId: string
): boolean {
  if (entry.cardKind !== spec.cardKind || entry.entityId !== spec.entityId) return false;
  if (entry.variationId !== (spec.variationId ?? defaultVarId)) return false;
  if ((entry.setId ?? '') !== (spec.setId ?? '')) return false;
  if ((entry.promoLabel ?? '') !== (spec.promoLabel ?? '')) return false;
  if ((entry.grade?.certNumber ?? '') !== (spec.grade?.certNumber ?? '')) return false;
  return true;
}

function hasAssetsInProfile(
  world: WorldData,
  profileId: string,
  specs: MarketAssetSpec[],
  currencyId?: string,
  currencyAmount?: number
): { ok: boolean; error?: string } {
  const profile = world.profiles.find((p) => p.id === profileId);
  if (!profile) return { ok: false, error: 'Active profile not found.' };
  const isActive = profileId === world.activeProfileId;
  const collection = isActive ? world.tcg.collection : profile.collection;
  const defaultVarId = world.settings.variations[0]?.id ?? 'var_std';

  // Aggregate quantities across specs in case the same asset appears twice
  const cardNeed = new Map<string, { spec: MarketAssetSpec; qty: number }>();
  const packNeed = new Map<string, number>();
  const boxNeed = new Map<string, number>();

  for (const s of specs) {
    const qty = Math.max(1, s.quantity);
    if (s.itemType === 'card' && s.cardKind && s.entityId) {
      const k = `${s.cardKind}:${s.entityId}:${s.variationId ?? defaultVarId}:${s.setId ?? ''}:${s.promoLabel ?? ''}:${s.grade?.certNumber ?? ''}`;
      const existing = cardNeed.get(k);
      if (existing) existing.qty += qty;
      else cardNeed.set(k, { spec: s, qty });
    } else if (s.itemType === 'booster_pack' && s.packId) {
      packNeed.set(s.packId, (packNeed.get(s.packId) ?? 0) + qty);
    } else if (s.itemType === 'box_set' && s.boxId) {
      boxNeed.set(s.boxId, (boxNeed.get(s.boxId) ?? 0) + qty);
    }
  }

  for (const { spec, qty } of cardNeed.values()) {
    const entry = collection.find((e) => matchCollectionEntry(e, spec, defaultVarId));
    if (!entry || entry.quantity < qty) {
      return { ok: false, error: 'Not enough owned copies of a selected card.' };
    }
  }
  for (const [packId, qty] of packNeed.entries()) {
    if ((profile.packInventory[packId] ?? 0) < qty) {
      return { ok: false, error: 'Not enough unopened Booster Packs.' };
    }
  }
  for (const [boxId, qty] of boxNeed.entries()) {
    if ((profile.boxInventory[boxId] ?? 0) < qty) {
      return { ok: false, error: 'Not enough unopened Box Sets.' };
    }
  }

  if (currencyId && currencyAmount && currencyAmount > 0 && !world.settings.featureToggles.sandboxFreeMode) {
    const bal = profile.currencies[currencyId] ?? 0;
    if (bal < currencyAmount) {
      const cName = world.settings.currencies.find((c) => c.id === currencyId)?.name ?? 'Currency';
      return { ok: false, error: `Needs ${currencyAmount} ${cName} (you have ${bal}).` };
    }
  }

  return { ok: true };
}

function consumeAssetSpecsFromProfile(
  world: WorldData,
  profileId: string,
  specs: MarketAssetSpec[],
  currencyId?: string,
  currencyAmount?: number
): WorldData {
  const isActive = profileId === world.activeProfileId;
  const defaultVarId = world.settings.variations[0]?.id ?? 'var_std';
  let nextActiveCollection = [...world.tcg.collection];

  const nextProfiles = world.profiles.map((p) => {
    if (p.id !== profileId) return p;
    let nextCol = [...(isActive ? nextActiveCollection : p.collection)];
    const nextPacks = { ...p.packInventory };
    const nextBoxes = { ...p.boxInventory };
    const nextCurrencies = { ...p.currencies };

    for (const s of specs) {
      const qty = Math.max(1, s.quantity);
      if (s.itemType === 'card' && s.cardKind && s.entityId) {
        nextCol = nextCol
          .map((e) =>
            matchCollectionEntry(e, s, defaultVarId) ? { ...e, quantity: e.quantity - qty } : e
          )
          .filter((e) => e.quantity > 0);
      } else if (s.itemType === 'booster_pack' && s.packId) {
        nextPacks[s.packId] = Math.max(0, (nextPacks[s.packId] ?? 0) - qty);
      } else if (s.itemType === 'box_set' && s.boxId) {
        nextBoxes[s.boxId] = Math.max(0, (nextBoxes[s.boxId] ?? 0) - qty);
      }
    }

    let nextCareer = p.careerStats;
    if (currencyId && currencyAmount && currencyAmount > 0 && !world.settings.featureToggles.sandboxFreeMode) {
      nextCurrencies[currencyId] = Math.max(0, (nextCurrencies[currencyId] ?? 0) - currencyAmount);
      nextCareer = addProfileCurrencySpent(nextCareer, currencyId, currencyAmount, p.pullHistory.length);
    }

    if (isActive) nextActiveCollection = nextCol;
    return {
      ...p,
      collection: nextCol,
      packInventory: nextPacks,
      boxInventory: nextBoxes,
      currencies: nextCurrencies,
      careerStats: normalizeCareerStats(nextCareer, p.pullHistory.length),
    };
  });

  return {
    ...world,
    profiles: nextProfiles,
    tcg: isActive ? { ...world.tcg, collection: nextActiveCollection } : world.tcg,
  };
}

function deliverAssetSpecsToProfile(
  world: WorldData,
  profileId: string,
  specs: MarketAssetSpec[],
  currencyId?: string,
  currencyAmount?: number
): WorldData {
  const isActive = profileId === world.activeProfileId;
  const defaultVarId = world.settings.variations[0]?.id ?? 'var_std';
  let nextActiveCollection = [...world.tcg.collection];

  const nextProfiles = world.profiles.map((p) => {
    if (p.id !== profileId) return p;
    let nextCol = [...(isActive ? nextActiveCollection : p.collection)];
    const nextPacks = { ...p.packInventory };
    const nextBoxes = { ...p.boxInventory };
    const nextCurrencies = { ...p.currencies };

    for (const s of specs) {
      const qty = Math.max(1, s.quantity);
      if (s.itemType === 'booster_pack' && s.packId) {
        nextPacks[s.packId] = (nextPacks[s.packId] ?? 0) + qty;
      } else if (s.itemType === 'box_set' && s.boxId) {
        nextBoxes[s.boxId] = (nextBoxes[s.boxId] ?? 0) + qty;
      } else if (s.itemType === 'card' && s.cardKind && s.entityId) {
        nextCol = addEntryToCollectionList(
          nextCol,
          s.cardKind,
          s.entityId,
          s.variationId ?? defaultVarId,
          s.setId,
          qty,
          'direct',
          s.promoStatBoosts,
          s.promoLabel,
          s.grade
        );
      }
    }

    if (currencyId && currencyAmount && currencyAmount > 0) {
      nextCurrencies[currencyId] = (nextCurrencies[currencyId] ?? 0) + currencyAmount;
    }

    if (isActive) nextActiveCollection = nextCol;
    return {
      ...p,
      collection: nextCol,
      packInventory: nextPacks,
      boxInventory: nextBoxes,
      currencies: nextCurrencies,
    };
  });

  return {
    ...world,
    profiles: nextProfiles,
    tcg: isActive ? { ...world.tcg, collection: nextActiveCollection } : world.tcg,
  };
}

function listingToAssetSpecs(listing: MarketListing): MarketAssetSpec[] {
  if (listing.itemType === 'bundle') {
    return (listing.bundleItems ?? []).map((item) => ({
      ...item,
      quantity: Math.max(1, item.quantity) * Math.max(1, listing.quantity),
    }));
  }
  return [
    {
      itemType: listing.itemType,
      cardKind: listing.cardKind,
      entityId: listing.entityId,
      variationId: listing.variationId,
      setId: listing.setId,
      promoStatBoosts: listing.promoStatBoosts,
      promoLabel: listing.promoLabel,
      grade: listing.grade,
      packId: listing.packId,
      boxId: listing.boxId,
      quantity: Math.max(1, listing.quantity),
    },
  ];
}

function deliverListingItemOnly(
  world: WorldData,
  profileId: string,
  listing: MarketListing
): WorldData {
  return deliverAssetSpecsToProfile(world, profileId, listingToAssetSpecs(listing));
}

function deliverListingAndCharge(
  world: WorldData,
  buyerProfileId: string,
  listing: MarketListing,
  totalCost: number,
  isSandbox: boolean,
  customNote?: string
): WorldData {
  const withItem = deliverListingItemOnly(world, buyerProfileId, listing);
  const nextProfiles = withItem.profiles.map((p) => {
    if (p.id !== buyerProfileId) return p;
    const nextCur = { ...p.currencies };
    let nextCareer = normalizeCareerStats(p.careerStats, p.pullHistory.length);
    if (!isSandbox && totalCost > 0) {
      nextCur[listing.currencyId] = Math.max(0, (nextCur[listing.currencyId] ?? 0) - totalCost);
      nextCareer = addProfileCurrencySpent(nextCareer, listing.currencyId, totalCost, p.pullHistory.length);
    }
    return { ...p, currencies: nextCur, careerStats: nextCareer };
  });

  const label = getListingLabel(listing, world);
  const logText =
    customNote
      ? `Purchased ${listing.quantity}× ${label} from ${listing.sellerName} for ${totalCost} (${customNote}).`
      : `Purchased ${listing.quantity}× ${label} from ${listing.sellerName} for ${totalCost}.`;

  return {
    ...withItem,
    profiles: nextProfiles,
    tcg: {
      ...withItem.tcg,
      market: {
        ...(withItem.tcg.market ?? { listings: [], activityLog: [] }),
        listings: (withItem.tcg.market?.listings ?? []).filter((l) => l.id !== listing.id),
        activityLog: [
          { id: makeId('mlog'), text: logText, createdAt: Date.now() },
          ...(withItem.tcg.market?.activityLog ?? []),
        ].slice(0, 40),
      },
    },
  };
}

const DEFAULT_SUBTAB_BY_REALM: Record<ActiveRealm, string> = {
  studio: 'cards',
  tcg: 'packs_open',
  ecosystem: 'roster',
  settings: 'toggles',
};

export const useGameStore = create<GameStoreState>((set, get) => ({
  initialized: false,
  worldsList: [],
  activeWorld: null,
  activeRealm: 'studio',
  activeSubTab: 'cards',

  init: async () => {
    if (get().initialized) return;
    const storage = getWorldStorageAdapter();
    const rows = await storage.listWorlds();
    if (rows.length === 0) {
      const sample = createSampleUniverse();
      await storage.saveWorld({
        id: sample.id,
        name: sample.name,
        updatedAt: sample.updatedAt,
        data: sample,
      });
      set({
        initialized: true,
        worldsList: [{ id: sample.id, name: sample.name, updatedAt: sample.updatedAt }],
        activeWorld: sample,
      });
      return;
    }

    set({
      initialized: true,
      worldsList: rows.map((r) => ({ id: r.id, name: r.name, updatedAt: r.updatedAt })),
      activeWorld: normalizeWorldData(rows[0].data),
    });
  },

  setRealm: (realm, subTab) => {
    set({
      activeRealm: realm,
      activeSubTab: subTab ?? DEFAULT_SUBTAB_BY_REALM[realm],
    });
  },

  setSubTab: (subTab) => set({ activeSubTab: subTab }),

  switchWorld: async (worldId) => {
    await flushSave(get().activeWorld);
    const row = await getWorldStorageAdapter().getWorld(worldId);
    if (!row) return;
    set({ activeWorld: normalizeWorldData(row.data) });
  },

  createNewWorld: async (name, useSample = false) => {
    await flushSave(get().activeWorld);
    const created = useSample
      ? { ...createSampleUniverse(), id: makeId('world'), name, updatedAt: Date.now() }
      : createBlankWorld(name);
    await getWorldStorageAdapter().saveWorld({
      id: created.id,
      name: created.name,
      updatedAt: created.updatedAt,
      data: created,
    });
    set((s) => ({
      activeWorld: created,
      worldsList: [{ id: created.id, name: created.name, updatedAt: created.updatedAt }, ...s.worldsList],
    }));
  },

  importLoadedWorld: async (world) => {
    await flushSave(get().activeWorld);
    const normalized = normalizeWorldData(world);
    await getWorldStorageAdapter().saveWorld({
      id: normalized.id,
      name: normalized.name,
      updatedAt: normalized.updatedAt,
      data: normalized,
    });
    set((s) => ({
      activeWorld: normalized,
      worldsList: [{ id: normalized.id, name: normalized.name, updatedAt: normalized.updatedAt }, ...s.worldsList.filter((w) => w.id !== normalized.id)],
    }));
  },

  deleteWorld: async (worldId) => {
    const storage = getWorldStorageAdapter();
    await storage.deleteWorld(worldId);
    const remaining = get().worldsList.filter((w) => w.id !== worldId);
    if (remaining.length === 0) {
      const fresh = createBlankWorld('My New Universe');
      await storage.saveWorld({
        id: fresh.id,
        name: fresh.name,
        updatedAt: fresh.updatedAt,
        data: fresh,
      });
      set({
        worldsList: [{ id: fresh.id, name: fresh.name, updatedAt: fresh.updatedAt }],
        activeWorld: fresh,
      });
      return;
    }
    const nextId = get().activeWorld?.id === worldId ? remaining[0].id : get().activeWorld?.id;
    const nextRow = nextId ? await storage.getWorld(nextId) : null;
    set({
      worldsList: remaining,
      activeWorld: nextRow?.data ?? get().activeWorld,
    });
  },

  renameActiveWorld: (name, description) => {
    get().updateWorld((w) => ({
      ...w,
      name,
      description: description ?? w.description,
    }));
  },

  updateWorld: (updater) => {
    const current = get().activeWorld;
    if (!current) return;
    const next = syncActiveProfileSnapshot(updater(current));
    const stamped: WorldData = { ...next, updatedAt: Date.now() };
    scheduleSave(stamped);
    set((s) => ({
      activeWorld: stamped,
      worldsList: s.worldsList.map((w) =>
        w.id === stamped.id ? { id: stamped.id, name: stamped.name, updatedAt: stamped.updatedAt } : w
      ),
    }));
  },

  updateSettings: (updater) => {
    get().updateWorld((w) => {
      const nextSettings = updater(w.settings);
      const validStatIds = new Set(nextSettings.stats.map((s) => s.id));
      const prunedTraits = nextSettings.traits.map((tr) => {
        if (!tr.statModifiers) return tr;
        const cleaned: Record<string, number> = {};
        for (const [k, v] of Object.entries(tr.statModifiers)) {
          if (validStatIds.has(k) && v !== 0) cleaned[k] = v;
        }
        return { ...tr, statModifiers: cleaned };
      });
      const cleanedFlat: Record<string, number> = {};
      for (const [k, v] of Object.entries(nextSettings.levelingConfig.flatGrowthPerLevel)) {
        if (validStatIds.has(k)) cleanedFlat[k] = v;
      }
      return {
        ...w,
        settings: {
          ...nextSettings,
          traits: prunedTraits,
          levelingConfig: {
            ...nextSettings.levelingConfig,
            flatGrowthPerLevel: cleanedFlat,
          },
        },
      };
    });
  },

  // Studio
  upsertCard: (card) => {
    get().updateWorld((w) => {
      const exists = w.studio.cards.some((c) => c.id === card.id);
      return {
        ...w,
        studio: {
          ...w.studio,
          cards: exists ? w.studio.cards.map((c) => (c.id === card.id ? card : c)) : [...w.studio.cards, card],
        },
      };
    });
  },

  deleteCard: (cardId) => {
    get().updateWorld((w) => ({
      ...w,
      studio: {
        ...w.studio,
        cards: w.studio.cards
          .filter((c) => c.id !== cardId)
          .map((c) => (c.evolvesFromId === cardId ? { ...c, evolvesFromId: undefined } : c)),
      },
    }));
  },

  upsertPet: (pet) => {
    get().updateWorld((w) => {
      const exists = w.studio.pets.some((p) => p.id === pet.id);
      return {
        ...w,
        studio: {
          ...w.studio,
          pets: exists ? w.studio.pets.map((p) => (p.id === pet.id ? pet : p)) : [...w.studio.pets, pet],
        },
      };
    });
  },

  deletePet: (petId) => {
    get().updateWorld((w) => ({
      ...w,
      studio: {
        ...w.studio,
        pets: w.studio.pets.filter((p) => p.id !== petId),
      },
    }));
  },

  upsertEquipment: (eq) => {
    get().updateWorld((w) => {
      const exists = w.studio.equipment.some((e) => e.id === eq.id);
      return {
        ...w,
        studio: {
          ...w.studio,
          equipment: exists ? w.studio.equipment.map((e) => (e.id === eq.id ? eq : e)) : [...w.studio.equipment, eq],
        },
      };
    });
  },

  deleteEquipment: (eqId) => {
    get().updateWorld((w) => ({
      ...w,
      studio: {
        ...w.studio,
        equipment: w.studio.equipment.filter((e) => e.id !== eqId),
      },
    }));
  },

  upsertInstant: (instant) => {
    get().updateWorld((w) => {
      const list = w.studio.instants ?? [];
      const exists = list.some((i) => i.id === instant.id);
      return {
        ...w,
        studio: {
          ...w.studio,
          instants: exists ? list.map((i) => (i.id === instant.id ? instant : i)) : [...list, instant],
        },
      };
    });
  },

  deleteInstant: (instantId) => {
    get().updateWorld((w) => ({
      ...w,
      studio: {
        ...w.studio,
        instants: (w.studio.instants ?? []).filter((i) => i.id !== instantId),
      },
    }));
  },

  upsertSynergy: (synergy) => {
    get().updateWorld((w) => {
      const list = w.studio.synergies ?? [];
      const exists = list.some((s) => s.id === synergy.id);
      return {
        ...w,
        studio: {
          ...w.studio,
          synergies: exists ? list.map((s) => (s.id === synergy.id ? synergy : s)) : [...list, synergy],
        },
      };
    });
  },

  deleteSynergy: (synergyId) => {
    get().updateWorld((w) => ({
      ...w,
      studio: {
        ...w.studio,
        synergies: (w.studio.synergies ?? []).filter((s) => s.id !== synergyId),
      },
    }));
  },

  // Profiles, Economy & Champions
  switchProfile: (profileId) => {
    get().updateWorld((w) => applySwitchProfile(w, profileId));
  },

  createProfile: (name, options) => {
    const current = get().activeWorld;
    if (!current) return null;
    const res = applyCreateProfile(current, name, options);
    get().updateWorld(() => res.world);
    return res.createdProfile.id;
  },

  updateProfileMeta: (profileId, patch) => {
    get().updateWorld((w) => applyUpdateProfileMeta(w, profileId, patch));
  },

  deleteProfile: (profileId) => {
    get().updateWorld((w) => {
      if (w.profiles.length <= 1) return w;
      const remaining = w.profiles.filter((p) => p.id !== profileId);
      const nextWorld = { ...w, profiles: remaining };
      if (w.activeProfileId === profileId) {
        return applySwitchProfile({ ...nextWorld, activeProfileId: remaining[0].id }, remaining[0].id);
      }
      return nextWorld;
    });
  },

  adjustProfileCurrency: (profileId, currencyId, delta) => {
    get().updateWorld((w) => ({
      ...w,
      profiles: w.profiles.map((p) =>
        p.id === profileId
          ? {
              ...p,
              currencies: {
                ...p.currencies,
                [currencyId]: Math.max(0, (p.currencies[currencyId] ?? 0) + delta),
              },
            }
          : p
      ),
    }));
  },

  addProfilePacks: (profileId, packId, quantity) => {
    get().updateWorld((w) => ({
      ...w,
      profiles: w.profiles.map((p) =>
        p.id === profileId
          ? {
              ...p,
              packInventory: {
                ...p.packInventory,
                [packId]: Math.max(0, (p.packInventory[packId] ?? 0) + quantity),
              },
            }
          : p
      ),
    }));
  },

  addProfileBoxes: (profileId, boxId, quantity) => {
    get().updateWorld((w) => ({
      ...w,
      profiles: w.profiles.map((p) =>
        p.id === profileId
          ? {
              ...p,
              boxInventory: {
                ...p.boxInventory,
                [boxId]: Math.max(0, (p.boxInventory[boxId] ?? 0) + quantity),
              },
            }
          : p
      ),
    }));
  },

  buyBoosterPack: (packId, currencyId, quantity = 1) => {
    const current = get().activeWorld;
    if (!current) return { ok: false, error: 'No active world.' };
    const res = applyBuyBoosterPack(current, packId, currencyId, quantity);
    if (!res.ok) return { ok: false, error: res.error };
    get().updateWorld(() => res.world);
    return { ok: true };
  },

  consumeBoosterPacks: (packId, quantity = 1) => {
    const current = get().activeWorld;
    if (!current) return { ok: false, error: 'No active world.' };
    const res = applyConsumeBoosterPacks(current, packId, quantity);
    if (!res.ok) return { ok: false, error: res.error };
    get().updateWorld(() => res.world);
    return { ok: true };
  },

  buyBoxSet: (boxId, currencyId, quantity = 1) => {
    const current = get().activeWorld;
    if (!current) return { ok: false, error: 'No active world.' };
    const res = applyBuyBoxSet(current, boxId, currencyId, quantity);
    if (!res.ok) return { ok: false, error: res.error };
    get().updateWorld(() => res.world);
    return { ok: true };
  },

  openOwnedBoxSet: (boxId) => {
    const current = get().activeWorld;
    if (!current) return { ok: false, error: 'No active world.', packsAdded: [] };
    const res = applyOpenBoxSet(current, boxId);
    if (!res.ok) return { ok: false, error: res.error, packsAdded: [] };
    get().updateWorld(() => res.world);
    return { ok: true, packsAdded: res.packsAdded };
  },

  unlockNextChampionSlot: () => {
    const current = get().activeWorld;
    if (!current) return { ok: false, error: 'No active world.' };
    const res = applyUnlockChampionSlot(current);
    if (!res.ok) return { ok: false, error: res.error };
    get().updateWorld(() => res.world);
    return { ok: true };
  },

  designateChampion: (charId) => {
    const current = get().activeWorld;
    if (!current) return { ok: false, error: 'No active world.' };
    const res = applyDesignateChampion(current, charId);
    if (!res.ok) return { ok: false, error: res.error };
    get().updateWorld(() => res.world);
    return { ok: true };
  },

  removeChampion: (charId) => {
    get().updateWorld((w) => ({
      ...w,
      profiles: w.profiles.map((p) =>
        p.id === w.activeProfileId
          ? { ...p, championCharacterIds: p.championCharacterIds.filter((id) => id !== charId) }
          : p
      ),
    }));
  },

  grantBattleRewardsToProfile: (profileId, rewards) => {
    const current = get().activeWorld;
    if (!current) return { currenciesGained: {}, packsGained: {}, boxesGained: {}, cardsGained: [] };
    const res = applyGrantRewardsToProfile(current, profileId, rewards);
    get().updateWorld(() => res.world);
    return {
      currenciesGained: res.currenciesGained,
      packsGained: res.packsGained,
      boxesGained: res.boxesGained,
      cardsGained: res.cardsGained,
    };
  },

  // TCG
  upsertBoosterPack: (pack) => {
    get().updateWorld((w) => {
      const exists = w.tcg.boosterPacks.some((p) => p.id === pack.id);
      return {
        ...w,
        tcg: {
          ...w.tcg,
          boosterPacks: exists
            ? w.tcg.boosterPacks.map((p) => (p.id === pack.id ? pack : p))
            : [...w.tcg.boosterPacks, pack],
        },
      };
    });
  },

  deleteBoosterPack: (packId) => {
    get().updateWorld((w) => ({
      ...w,
      tcg: {
        ...w.tcg,
        boosterPacks: w.tcg.boosterPacks.filter((p) => p.id !== packId),
      },
    }));
  },

  upsertBoxSet: (box) => {
    get().updateWorld((w) => {
      const exists = w.tcg.boxSets.some((b) => b.id === box.id);
      return {
        ...w,
        tcg: {
          ...w.tcg,
          boxSets: exists
            ? w.tcg.boxSets.map((b) => (b.id === box.id ? box : b))
            : [...w.tcg.boxSets, box],
        },
      };
    });
  },

  deleteBoxSet: (boxId) => {
    get().updateWorld((w) => ({
      ...w,
      tcg: {
        ...w.tcg,
        boxSets: w.tcg.boxSets.filter((b) => b.id !== boxId),
      },
    }));
  },

  recordPackPulls: (packId, packName, pulls, packsCount = 1) => {
    get().updateWorld((w) => {
      const now = Date.now();
      let nextCollection = [...w.tcg.collection];
      for (const pull of pulls) {
        nextCollection = addEntryToCollectionList(
          nextCollection,
          pull.cardKind,
          pull.entityId,
          pull.variationId,
          pull.setId,
          1,
          'pack',
          pull.promoStatBoosts,
          pull.promoLabel
        );
      }

      const historyRecord = {
        id: makeId('pull'),
        packId,
        packName,
        openedAt: now,
        pulls,
      };

      const nextProfiles = w.profiles.map((p) => {
        if (p.id !== w.activeProfileId) return p;
        const cs = normalizeCareerStats(p.careerStats, p.pullHistory.length);
        return {
          ...p,
          careerStats: {
            ...cs,
            packsOpened: cs.packsOpened + Math.max(1, packsCount),
          },
        };
      });

      return {
        ...w,
        profiles: nextProfiles,
        tcg: {
          ...w.tcg,
          collection: nextCollection,
          pullHistory: [historyRecord, ...w.tcg.pullHistory].slice(0, 50),
        },
      };
    });
  },

  recordMatchResult: (profileId, boardMode, battleMode, won) => {
    get().updateWorld((w) => ({
      ...w,
      profiles: w.profiles.map((p) => {
        if (p.id !== profileId) return p;
        const cs = normalizeCareerStats(p.careerStats, p.pullHistory.length);
        return {
          ...p,
          careerStats: {
            ...cs,
            gamesPlayed: cs.gamesPlayed + 1,
            gamesWonTotal: won ? cs.gamesWonTotal + 1 : cs.gamesWonTotal,
            gamesWonByMode: {
              ...cs.gamesWonByMode,
              [boardMode]: won ? (cs.gamesWonByMode[boardMode] ?? 0) + 1 : cs.gamesWonByMode[boardMode] ?? 0,
            },
            gamesWonByOpponent: {
              ...cs.gamesWonByOpponent,
              [battleMode]: won
                ? (cs.gamesWonByOpponent[battleMode] ?? 0) + 1
                : cs.gamesWonByOpponent[battleMode] ?? 0,
            },
          },
        };
      }),
    }));
  },

  addDirectToCollection: (cardKind, entityId, variationId, qty = 1, setId, promoStatBoosts, promoLabel) => {
    get().updateWorld((w) => ({
      ...w,
      tcg: {
        ...w.tcg,
        collection: addEntryToCollectionList(
          w.tcg.collection,
          cardKind,
          entityId,
          variationId,
          setId,
          qty,
          'direct',
          promoStatBoosts,
          promoLabel
        ),
      },
    }));
  },

  setCollectionQuantity: (entryId, qty) => {
    get().updateWorld((w) => ({
      ...w,
      tcg: {
        ...w.tcg,
        collection:
          qty <= 0
            ? w.tcg.collection.filter((e) => e.id !== entryId)
            : w.tcg.collection.map((e) => (e.id === entryId ? { ...e, quantity: qty } : e)),
      },
    }));
  },

  gradeCollectionCard: (entryId) => {
    const current = get().activeWorld;
    if (!current) return { ok: false, error: 'No active world.' };
    const cfg = getGradingConfig(current);
    if (!cfg.enabled) return { ok: false, error: 'Card grading is disabled in World Settings.' };
    const entry = current.tcg.collection.find((e) => e.id === entryId);
    if (!entry || entry.quantity <= 0) return { ok: false, error: 'Card not found in collection.' };
    if (entry.grade) return { ok: false, error: 'This card is already graded and sealed in a slab.' };

    const activeProf = getActiveProfile(current);
    const ungradedValue = estimateCardValue(
      entry.cardKind,
      entry.entityId,
      entry.variationId,
      current,
      entry.promoStatBoosts
    );
    const costInfo = calculateGradingCost(entry.cardKind, entry.entityId, ungradedValue, current);
    const isSandbox = current.settings.featureToggles.sandboxFreeMode;
    const costPaid = isSandbox ? 0 : costInfo.totalCost;

    if (!isSandbox) {
      const bal = activeProf.currencies[costInfo.currencyId] ?? 0;
      if (bal < costPaid) {
        const curName =
          current.settings.currencies.find((c) => c.id === costInfo.currencyId)?.name ?? 'Currency';
        return { ok: false, error: `Needs ${costPaid} ${curName} to grade this card (you have ${bal}).` };
      }
    }

    const { grade, deteriorationSteps } = rollCardGrade(entry, current);
    let createdEntry: CollectionEntry | undefined;

    get().updateWorld((w) => {
      let nextCol = w.tcg.collection
        .map((e) => (e.id === entryId ? { ...e, quantity: e.quantity - 1 } : e))
        .filter((e) => e.quantity > 0);
      nextCol = addEntryToCollectionList(
        nextCol,
        entry.cardKind,
        entry.entityId,
        entry.variationId,
        entry.setId,
        1,
        'direct',
        entry.promoStatBoosts,
        entry.promoLabel,
        grade
      );
      createdEntry = nextCol.find((e) => e.grade?.certNumber === grade.certNumber);

      const nextProfiles = w.profiles.map((p) => {
        if (p.id !== w.activeProfileId) return p;
        const nextCur = { ...p.currencies };
        let nextCareer = normalizeCareerStats(p.careerStats, p.pullHistory.length);
        if (costPaid > 0) {
          nextCur[costInfo.currencyId] = Math.max(0, (nextCur[costInfo.currencyId] ?? 0) - costPaid);
          nextCareer = addProfileCurrencySpent(
            nextCareer,
            costInfo.currencyId,
            costPaid,
            p.pullHistory.length
          );
        }
        return {
          ...p,
          currencies: nextCur,
          careerStats: nextCareer,
          collection: nextCol,
        };
      });

      return {
        ...w,
        profiles: nextProfiles,
        tcg: {
          ...w.tcg,
          collection: nextCol,
        },
      };
    });

    return {
      ok: true,
      gradedEntry: createdEntry,
      grade,
      costPaid,
      currencyId: costInfo.currencyId,
      deteriorationSteps,
    };
  },

  upsertBinder: (binder) => {
    get().updateWorld((w) => {
      const exists = w.tcg.binders.some((b) => b.id === binder.id);
      return {
        ...w,
        tcg: {
          ...w.tcg,
          binders: exists ? w.tcg.binders.map((b) => (b.id === binder.id ? binder : b)) : [...w.tcg.binders, binder],
        },
      };
    });
  },

  deleteBinder: (binderId) => {
    get().updateWorld((w) => ({
      ...w,
      tcg: {
        ...w.tcg,
        binders: w.tcg.binders.filter((b) => b.id !== binderId),
      },
    }));
  },

  upsertDeck: (deck) => {
    get().updateWorld((w) => {
      const exists = w.tcg.decks.some((d) => d.id === deck.id);
      return {
        ...w,
        tcg: {
          ...w.tcg,
          decks: exists ? w.tcg.decks.map((d) => (d.id === deck.id ? deck : d)) : [...w.tcg.decks, deck],
        },
      };
    });
  },

  deleteDeck: (deckId) => {
    get().updateWorld((w) => ({
      ...w,
      tcg: {
        ...w.tcg,
        decks: w.tcg.decks.filter((d) => d.id !== deckId),
      },
    }));
  },

  upsertRuleset: (ruleset) => {
    get().updateWorld((w) => {
      const exists = w.tcg.rulesets.some((r) => r.id === ruleset.id);
      return {
        ...w,
        tcg: {
          ...w.tcg,
          rulesets: exists
            ? w.tcg.rulesets.map((r) => (r.id === ruleset.id ? ruleset : r))
            : [...w.tcg.rulesets, ruleset],
        },
      };
    });
  },

  deleteRuleset: (rulesetId) => {
    get().updateWorld((w) => {
      if (w.tcg.rulesets.length <= 1) return w;
      return {
        ...w,
        tcg: {
          ...w.tcg,
          rulesets: w.tcg.rulesets.filter((r) => r.id !== rulesetId),
        },
      };
    });
  },

  // Auction House & Market
  refreshMarketListings: (count = 8, force = false) => {
    const cur = get().activeWorld;
    if (!cur) return { ok: false };
    const cfg = cur.settings.marketConfig;
    const now = Date.now();
    if (!force && cfg?.cooldownEnabled) {
      const elapsedSec = Math.floor((now - (cur.tcg.market?.lastRefreshAt ?? 0)) / 1000);
      const wait = Math.max(0, cfg.refreshCooldownSeconds - elapsedSec);
      if (wait > 0) return { ok: false, remainingSec: wait };
    }

    get().updateWorld((w) => {
      const npcListings = generateNpcMarketListings(w, count);
      const playerListings = (w.tcg.market?.listings ?? []).filter((l) => l.sellerType === 'player');
      const playerTrades = (w.tcg.market?.tradeRequests ?? []).filter((t) => t.posterType === 'player');
      const npcTrades = generateNpcTradeRequests(w, 4);
      return {
        ...w,
        tcg: {
          ...w.tcg,
          market: {
            ...(w.tcg.market ?? { listings: [], activityLog: [] }),
            listings: [...playerListings, ...npcListings],
            tradeRequests: [...playerTrades, ...npcTrades],
            lastRefreshAt: now,
            activityLog: [
              { id: makeId('mlog'), text: `Market caravans refreshed with ${npcListings.length} new listings & ${npcTrades.length} trade posts.`, createdAt: now },
              ...(w.tcg.market?.activityLog ?? []),
            ].slice(0, 40),
          },
        },
      };
    });
    return { ok: true };
  },

  buyMarketListing: (listingId) => {
    const w = get().activeWorld;
    if (!w) return { ok: false, error: 'No active world.' };
    const listing = (w.tcg.market?.listings ?? []).find((l) => l.id === listingId);
    if (!listing) return { ok: false, error: 'Listing is no longer available.' };

    const active = getActiveProfile(w);
    const unitPrice = listing.listingMode === 'auction' ? listing.buyoutPrice ?? listing.askingPrice : listing.askingPrice;
    const totalPrice = unitPrice * listing.quantity;
    const isSandbox = w.settings.featureToggles.sandboxFreeMode;
    const bal = active.currencies[listing.currencyId] ?? 0;

    if (!isSandbox && bal < totalPrice) {
      const cName = w.settings.currencies.find((c) => c.id === listing.currencyId)?.name ?? 'Currency';
      return { ok: false, error: `Needs ${totalPrice} ${cName} (you have ${bal}).` };
    }

    get().updateWorld((curW) => deliverListingAndCharge(curW, active.id, listing, totalPrice, isSandbox));
    return { ok: true };
  },

  submitHaggleOffer: (listingId, offerAmount) => {
    const w = get().activeWorld;
    if (!w) return { ok: false, accepted: false, walkedAway: false, message: 'No active world.' };
    const listing = (w.tcg.market?.listings ?? []).find((l) => l.id === listingId);
    if (!listing) return { ok: false, accepted: false, walkedAway: true, message: 'Listing expired.' };

    const active = getActiveProfile(w);
    const totalCost = offerAmount * listing.quantity;
    const isSandbox = w.settings.featureToggles.sandboxFreeMode;
    if (!isSandbox && (active.currencies[listing.currencyId] ?? 0) < totalCost) {
      return { ok: false, accepted: false, walkedAway: false, message: 'Not enough currency to back that offer!' };
    }

    const res = evaluateHaggleOffer(listing, offerAmount);
    if (res.accepted) {
      get().updateWorld((curW) =>
        deliverListingAndCharge(curW, active.id, res.updatedListing, res.finalPrice * listing.quantity, isSandbox, res.message)
      );
      return { ok: true, accepted: true, walkedAway: false, message: res.message };
    }

    get().updateWorld((curW) => ({
      ...curW,
      tcg: {
        ...curW.tcg,
        market: {
          ...(curW.tcg.market ?? { listings: [], activityLog: [] }),
          listings: (curW.tcg.market?.listings ?? []).map((l) =>
            l.id === listingId ? res.updatedListing : l
          ),
          activityLog: curW.tcg.market?.activityLog ?? [],
        },
      },
    }));
    return { ok: true, accepted: false, walkedAway: res.walkedAway, message: res.message };
  },

  placeMarketBid: (listingId, bidAmount) => {
    const w = get().activeWorld;
    if (!w) return { ok: false, error: 'No active world.' };
    const listing = (w.tcg.market?.listings ?? []).find((l) => l.id === listingId);
    if (!listing || listing.listingMode !== 'auction') {
      return { ok: false, error: 'Auction listing not found.' };
    }
    if (bidAmount <= listing.currentBid) {
      return { ok: false, error: `Bid must exceed current bid (${listing.currentBid}).` };
    }
    const active = getActiveProfile(w);
    const isSandbox = w.settings.featureToggles.sandboxFreeMode;
    if (!isSandbox && (active.currencies[listing.currencyId] ?? 0) < bidAmount) {
      return { ok: false, error: 'Insufficient currency for that bid.' };
    }

    get().updateWorld((curW) => ({
      ...curW,
      tcg: {
        ...curW.tcg,
        market: {
          ...(curW.tcg.market ?? { listings: [], activityLog: [] }),
          listings: (curW.tcg.market?.listings ?? []).map((l) =>
            l.id === listingId
              ? {
                  ...l,
                  currentBid: bidAmount,
                  highestBidderType: 'player',
                  highestBidderName: active.name,
                }
              : l
          ),
          activityLog: [
            { id: makeId('mlog'), text: `${active.name} placed bid of ${bidAmount} on ${getListingLabel(listing, curW)}.`, createdAt: Date.now() },
            ...(curW.tcg.market?.activityLog ?? []),
          ].slice(0, 40),
        },
      },
    }));
    return { ok: true };
  },

  createPlayerMarketListing: (input) => {
    const w = get().activeWorld;
    if (!w) return { ok: false, error: 'No active world.' };
    const active = getActiveProfile(w);
    const qty = Math.max(1, input.quantity);

    if (input.itemType === 'bundle' && (input.bundleItems?.length ?? 0) === 0) {
      return { ok: false, error: 'Add at least one item to your bundle lot.' };
    }

    const created: MarketListing = {
      ...input,
      id: makeId('mkt'),
      quantity: input.itemType === 'bundle' ? 1 : qty,
      sellerType: 'player',
      sellerId: active.id,
      sellerName: active.name,
      createdAt: Date.now(),
    };

    const specs = listingToAssetSpecs(created);
    const check = hasAssetsInProfile(w, active.id, specs);
    if (!check.ok) return { ok: false, error: check.error };

    get().updateWorld((curW) => {
      const consumedW = consumeAssetSpecsFromProfile(curW, active.id, specs);
      return {
        ...consumedW,
        tcg: {
          ...consumedW.tcg,
          market: {
            ...(consumedW.tcg.market ?? { listings: [], activityLog: [] }),
            listings: [created, ...(consumedW.tcg.market?.listings ?? [])],
            activityLog: [
              { id: makeId('mlog'), text: `${active.name} listed ${created.quantity}× ${getListingLabel(created, consumedW)} (${created.listingMode}).`, createdAt: Date.now() },
              ...(consumedW.tcg.market?.activityLog ?? []),
            ].slice(0, 40),
          },
        },
      };
    });
    return { ok: true };
  },

  cancelPlayerMarketListing: (listingId) => {
    get().updateWorld((w) => {
      const listing = (w.tcg.market?.listings ?? []).find((l) => l.id === listingId);
      if (!listing || listing.sellerType !== 'player') return w;
      const delivered = deliverListingItemOnly(w, listing.sellerId, listing);
      return {
        ...delivered,
        tcg: {
          ...delivered.tcg,
          market: {
            ...(delivered.tcg.market ?? { listings: [], activityLog: [] }),
            listings: (delivered.tcg.market?.listings ?? []).filter((l) => l.id !== listingId),
            activityLog: [
              { id: makeId('mlog'), text: `Cancelled listing: ${getListingLabel(listing, w)}.`, createdAt: Date.now() },
              ...(delivered.tcg.market?.activityLog ?? []),
            ].slice(0, 40),
          },
        },
      };
    });
  },

  advanceAuctionRound: () => {
    const cur = get().activeWorld;
    if (!cur) return { ok: false, events: [] };
    const cfg = cur.settings.marketConfig;
    const now = Date.now();
    if (cfg?.cooldownEnabled) {
      const elapsedSec = Math.floor((now - (cur.tcg.market?.lastAdvanceAt ?? 0)) / 1000);
      const wait = Math.max(0, cfg.advanceCooldownSeconds - elapsedSec);
      if (wait > 0) return { ok: false, remainingSec: wait, events: [] };
    }

    const currentListings = cur.tcg.market?.listings ?? [];
    const res = simulateNpcAuctionRound(currentListings, cur);
    const tradeRes = simulateNpcTradeFills(cur.tcg.market?.tradeRequests ?? [], cur);
    const active = getActiveProfile(cur);
    const isSandbox = cur.settings.featureToggles.sandboxFreeMode;
    const allLogs = [...res.logLines, ...tradeRes.logLines];

    get().updateWorld((w) => {
      let nextW = w;
      if (Object.keys(res.playerRevenueByCurrency).length > 0) {
        nextW = {
          ...nextW,
          profiles: nextW.profiles.map((p) => {
            if (p.id !== active.id) return p;
            const nextCur = { ...p.currencies };
            for (const [cid, amt] of Object.entries(res.playerRevenueByCurrency)) {
              nextCur[cid] = (nextCur[cid] ?? 0) + amt;
            }
            return { ...p, currencies: nextCur };
          }),
        };
      }
      for (const won of res.wonByPlayer) {
        nextW = deliverListingAndCharge(nextW, active.id, won, won.currentBid * won.quantity, isSandbox);
      }
      for (const returned of res.returnedToPlayer) {
        nextW = deliverListingItemOnly(nextW, returned.sellerId, returned);
      }

      // Fulfill player trade requests matched by NPC traders
      for (const { trade } of tradeRes.fulfilledPlayerTrades) {
        nextW = deliverAssetSpecsToProfile(
          nextW,
          trade.posterId,
          trade.requestedItems,
          trade.requestedCurrencyId,
          trade.requestedCurrencyAmount
        );
      }

      let nextTrades = tradeRes.remainingTrades;
      if (nextTrades.filter((t) => t.posterType === 'npc').length < 2) {
        nextTrades = [...nextTrades, ...generateNpcTradeRequests(nextW, 3)];
      }

      const addedLogs = allLogs.map((text, idx) => ({
        id: makeId(`ml_${idx}`),
        text,
        createdAt: now,
      }));
      return {
        ...nextW,
        tcg: {
          ...nextW.tcg,
          market: {
            ...(nextW.tcg.market ?? { listings: [], activityLog: [] }),
            listings: res.nextListings,
            tradeRequests: nextTrades,
            lastAdvanceAt: now,
            activityLog: [...addedLogs, ...(nextW.tcg.market?.activityLog ?? [])].slice(0, 40),
          },
        },
      };
    });

    return {
      ok: true,
      events: allLogs,
      revenueByCurrency: res.playerRevenueByCurrency,
      wonCount: res.wonByPlayer.length,
    };
  },

  createPlayerTradeRequest: (input) => {
    const w = get().activeWorld;
    if (!w) return { ok: false, error: 'No active world.' };
    const active = getActiveProfile(w);
    if (
      input.offeredItems.length === 0 &&
      !(input.offeredCurrencyAmount && input.offeredCurrencyAmount > 0)
    ) {
      return { ok: false, error: 'Offer at least one item or currency.' };
    }
    if (
      input.requestedItems.length === 0 &&
      !(input.requestedCurrencyAmount && input.requestedCurrencyAmount > 0)
    ) {
      return { ok: false, error: 'Specify at least one requested item or currency.' };
    }

    const check = hasAssetsInProfile(
      w,
      active.id,
      input.offeredItems,
      input.offeredCurrencyId,
      input.offeredCurrencyAmount
    );
    if (!check.ok) return { ok: false, error: check.error };

    const created: MarketTradeRequest = {
      ...input,
      id: makeId('trd'),
      posterType: 'player',
      posterId: active.id,
      posterName: active.name,
      createdAt: Date.now(),
    };

    get().updateWorld((curW) => {
      const escrowedW = consumeAssetSpecsFromProfile(
        curW,
        active.id,
        input.offeredItems,
        input.offeredCurrencyId,
        input.offeredCurrencyAmount
      );
      return {
        ...escrowedW,
        tcg: {
          ...escrowedW.tcg,
          market: {
            ...(escrowedW.tcg.market ?? { listings: [], activityLog: [] }),
            tradeRequests: [created, ...(escrowedW.tcg.market?.tradeRequests ?? [])],
            activityLog: [
              { id: makeId('mlog'), text: `${active.name} posted a new Trade Request.`, createdAt: Date.now() },
              ...(escrowedW.tcg.market?.activityLog ?? []),
            ].slice(0, 40),
          },
        },
      };
    });
    return { ok: true };
  },

  cancelPlayerTradeRequest: (tradeId) => {
    get().updateWorld((w) => {
      const tr = (w.tcg.market?.tradeRequests ?? []).find((t) => t.id === tradeId);
      if (!tr || tr.posterType !== 'player') return w;
      const refundedW = deliverAssetSpecsToProfile(
        w,
        tr.posterId,
        tr.offeredItems,
        tr.offeredCurrencyId,
        tr.offeredCurrencyAmount
      );
      return {
        ...refundedW,
        tcg: {
          ...refundedW.tcg,
          market: {
            ...(refundedW.tcg.market ?? { listings: [], activityLog: [] }),
            tradeRequests: (refundedW.tcg.market?.tradeRequests ?? []).filter((t) => t.id !== tradeId),
            activityLog: [
              { id: makeId('mlog'), text: `Cancelled trade request (${tr.posterName}).`, createdAt: Date.now() },
              ...(refundedW.tcg.market?.activityLog ?? []),
            ].slice(0, 40),
          },
        },
      };
    });
  },

  fulfillTradeRequest: (tradeId) => {
    const w = get().activeWorld;
    if (!w) return { ok: false, error: 'No active world.' };
    const tr = (w.tcg.market?.tradeRequests ?? []).find((t) => t.id === tradeId);
    if (!tr) return { ok: false, error: 'Trade request no longer available.' };

    const active = getActiveProfile(w);
    const check = hasAssetsInProfile(
      w,
      active.id,
      tr.requestedItems,
      tr.requestedCurrencyId,
      tr.requestedCurrencyAmount
    );
    if (!check.ok) return { ok: false, error: check.error };

    get().updateWorld((curW) => {
      const afterGive = consumeAssetSpecsFromProfile(
        curW,
        active.id,
        tr.requestedItems,
        tr.requestedCurrencyId,
        tr.requestedCurrencyAmount
      );
      const afterReceive = deliverAssetSpecsToProfile(
        afterGive,
        active.id,
        tr.offeredItems,
        tr.offeredCurrencyId,
        tr.offeredCurrencyAmount
      );
      return {
        ...afterReceive,
        tcg: {
          ...afterReceive.tcg,
          market: {
            ...(afterReceive.tcg.market ?? { listings: [], activityLog: [] }),
            tradeRequests: (afterReceive.tcg.market?.tradeRequests ?? []).filter((t) => t.id !== tradeId),
            activityLog: [
              {
                id: makeId('mlog'),
                text: `${active.name} completed trade with ${tr.posterName}!`,
                createdAt: Date.now(),
              },
              ...(afterReceive.tcg.market?.activityLog ?? []),
            ].slice(0, 40),
          },
        },
      };
    });
    return { ok: true };
  },

  // Ecosystem (strictly separate from TCG)
  updateEcosystem: (updater) => {
    get().updateWorld((w) => ({
      ...w,
      ecosystem: updater(w.ecosystem),
    }));
  },

  addCharacterToEcosystem: (char, chronicleNote) => {
    get().updateEcosystem((eco) => ({
      ...eco,
      characters: [...eco.characters, char],
      chronicle: chronicleNote
        ? [
            {
              id: makeId('chr'),
              eraLabel: eco.currentEraLabel,
              category: 'lineage',
              text: chronicleNote,
              involvedCharacterIds: [char.id],
              createdAt: Date.now(),
            },
            ...eco.chronicle,
          ]
        : eco.chronicle,
    }));
  },

  upsertEcosystemCharacter: (char) => {
    get().updateEcosystem((eco) => {
      const exists = eco.characters.some((c) => c.id === char.id);
      return {
        ...eco,
        characters: exists ? eco.characters.map((c) => (c.id === char.id ? char : c)) : [...eco.characters, char],
      };
    });
  },

  deleteEcosystemCharacter: (charId) => {
    get().updateEcosystem((eco) => ({
      ...eco,
      characters: eco.characters
        .filter((c) => c.id !== charId)
        .map((c) => ({
          ...c,
          parentIds: c.parentIds.filter((id) => id !== charId),
          childIds: c.childIds.filter((id) => id !== charId),
          spouseIds: c.spouseIds.filter((id) => id !== charId),
        })),
      relationships: eco.relationships.filter((r) => r.charAId !== charId && r.charBId !== charId),
      factions: eco.factions.map((f) => ({
        ...f,
        leaderCharacterId: f.leaderCharacterId === charId ? undefined : f.leaderCharacterId,
        memberCharacterIds: f.memberCharacterIds.filter((id) => id !== charId),
      })),
      memorials: eco.memorials.filter((m) => m.characterId !== charId),
    }));
  },

  upsertRelationship: (rel, chronicleNote) => {
    get().updateEcosystem((eco) => {
      const exists = eco.relationships.some((r) => r.id === rel.id);
      return {
        ...eco,
        relationships: exists
          ? eco.relationships.map((r) => (r.id === rel.id ? rel : r))
          : [...eco.relationships, rel],
        chronicle: chronicleNote
          ? [
              {
                id: makeId('chr'),
                eraLabel: eco.currentEraLabel,
                category: 'relationship',
                text: chronicleNote,
                involvedCharacterIds: [rel.charAId, rel.charBId],
                createdAt: Date.now(),
              },
              ...eco.chronicle,
            ]
          : eco.chronicle,
      };
    });
  },

  deleteRelationship: (relId) => {
    get().updateEcosystem((eco) => ({
      ...eco,
      relationships: eco.relationships.filter((r) => r.id !== relId),
    }));
  },

  upsertFaction: (faction) => {
    get().updateEcosystem((eco) => {
      const exists = eco.factions.some((f) => f.id === faction.id);
      return {
        ...eco,
        factions: exists ? eco.factions.map((f) => (f.id === faction.id ? faction : f)) : [...eco.factions, faction],
      };
    });
  },

  deleteFaction: (factionId) => {
    get().updateEcosystem((eco) => ({
      ...eco,
      factions: eco.factions.filter((f) => f.id !== factionId),
      characters: eco.characters.map((c) => (c.factionId === factionId ? { ...c, factionId: undefined } : c)),
    }));
  },

  upsertWorldBoss: (boss) => {
    get().updateEcosystem((eco) => {
      const exists = eco.worldBosses.some((b) => b.id === boss.id);
      return {
        ...eco,
        worldBosses: exists ? eco.worldBosses.map((b) => (b.id === boss.id ? boss : b)) : [...eco.worldBosses, boss],
      };
    });
  },

  deleteWorldBoss: (bossId) => {
    get().updateEcosystem((eco) => ({
      ...eco,
      worldBosses: eco.worldBosses.filter((b) => b.id !== bossId),
    }));
  },

  upsertTournament: (tournament) => {
    get().updateEcosystem((eco) => {
      const exists = eco.tournaments.some((t) => t.id === tournament.id);
      return {
        ...eco,
        tournaments: exists
          ? eco.tournaments.map((t) => (t.id === tournament.id ? tournament : t))
          : [...eco.tournaments, tournament],
      };
    });
  },

  deleteTournament: (tournamentId) => {
    get().updateEcosystem((eco) => ({
      ...eco,
      tournaments: eco.tournaments.filter((t) => t.id !== tournamentId),
    }));
  },

  upsertWar: (war) => {
    get().updateEcosystem((eco) => {
      const exists = eco.wars.some((item) => item.id === war.id);
      return {
        ...eco,
        wars: exists ? eco.wars.map((item) => (item.id === war.id ? war : item)) : [...eco.wars, war],
      };
    });
  },

  deleteWar: (warId) => {
    get().updateEcosystem((eco) => ({
      ...eco,
      wars: eco.wars.filter((item) => item.id !== warId),
    }));
  },

  addChronicleEntry: (entry) => {
    get().updateEcosystem((eco) => ({
      ...eco,
      chronicle: [
        {
          ...entry,
          id: makeId('chr'),
          createdAt: Date.now(),
        },
        ...eco.chronicle,
      ],
    }));
  },
}));
