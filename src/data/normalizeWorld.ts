import {
  createDefaultSettings,
  DEFAULT_APP_PRESENTATION,
  DEFAULT_CARD_APPEARANCE,
  DEFAULT_CARD_BACK,
  DEFAULT_GRADING_CONFIG,
  DEFAULT_GRADING_TIERS,
} from './defaultWorld';
import type { EcosystemState, PlayerCareerStats, PlayerProfile, WorldData } from '../types';

export function createDefaultCareerStats(pullHistoryCount = 0): PlayerCareerStats {
  return {
    currencySpentById: {},
    totalCurrencySpent: 0,
    packsOpened: Math.max(0, pullHistoryCount),
    boxesOpened: 0,
    gamesPlayed: 0,
    gamesWonTotal: 0,
    gamesWonByMode: {
      lane_tcg: 0,
      active_bench: 0,
      party_rpg: 0,
    },
    gamesWonByOpponent: {
      ai: 0,
      hotseat: 0,
    },
  };
}

export function normalizeCareerStats(
  raw: PlayerCareerStats | undefined,
  pullHistoryCount = 0
): PlayerCareerStats {
  const base = createDefaultCareerStats(pullHistoryCount);
  if (!raw) return base;
  return {
    currencySpentById: { ...(raw.currencySpentById ?? {}) },
    totalCurrencySpent:
      typeof raw.totalCurrencySpent === 'number'
        ? raw.totalCurrencySpent
        : Object.values(raw.currencySpentById ?? {}).reduce((s, n) => s + (n || 0), 0),
    packsOpened: Math.max(raw.packsOpened ?? 0, pullHistoryCount),
    boxesOpened: raw.boxesOpened ?? 0,
    gamesPlayed: raw.gamesPlayed ?? 0,
    gamesWonTotal: raw.gamesWonTotal ?? 0,
    gamesWonByMode: {
      lane_tcg: raw.gamesWonByMode?.lane_tcg ?? 0,
      active_bench: raw.gamesWonByMode?.active_bench ?? 0,
      party_rpg: raw.gamesWonByMode?.party_rpg ?? 0,
    },
    gamesWonByOpponent: {
      ai: raw.gamesWonByOpponent?.ai ?? 0,
      hotseat: raw.gamesWonByOpponent?.hotseat ?? 0,
    },
  };
}

function normalizeEcosystem(rawEco: EcosystemState | undefined): EcosystemState {
  return {
    currentEraLabel: rawEco?.currentEraLabel ?? 'Year 1',
    characters: (rawEco?.characters ?? []).map((ch) => ({
      ...ch,
      level: typeof ch.level === 'number' && ch.level >= 1 ? ch.level : 1,
      xp: typeof ch.xp === 'number' && ch.xp >= 0 ? ch.xp : 0,
      bonusStats: ch.bonusStats ?? {},
    })),
    relationships: rawEco?.relationships ?? [],
    factions: (rawEco?.factions ?? []).map((f) => ({
      ...f,
      roles: f.roles ?? [],
      memberRoles: f.memberRoles ?? {},
    })),
    worldBosses: rawEco?.worldBosses ?? [],
    tournaments: rawEco?.tournaments ?? [],
    wars: rawEco?.wars ?? [],
    memorials: rawEco?.memorials ?? [],
    chronicle: rawEco?.chronicle ?? [],
  };
}

/**
 * Ensures worlds loaded from IndexedDB or imported ZIP archives have all newly added
 * fields (`sets`, `levelingConfig`, `currencies`, `championConfig`, `tcg.binders`,
 * `profiles`, `activeProfileId`, `character.level/xp/bonusStats`, etc.).
 */
export function normalizeWorldData(raw: WorldData): WorldData {
  const defaults = createDefaultSettings();
  const prevToggles = raw.settings?.featureToggles ?? defaults.featureToggles;

  const statsSource = Array.isArray(raw.settings?.stats) ? raw.settings.stats : defaults.stats;
  const activeStatIds = new Set(statsSource.map((s) => s.id));

  const traitsSource = Array.isArray(raw.settings?.traits) ? raw.settings.traits : defaults.traits;
  const sanitizedTraits = traitsSource.map((tr) => {
    if (!tr.statModifiers) return tr;
    const cleaned: Record<string, number> = {};
    for (const [k, v] of Object.entries(tr.statModifiers)) {
      if (activeStatIds.has(k) && v !== 0) cleaned[k] = v;
    }
    return { ...tr, statModifiers: cleaned };
  });

  const settings = {
    ...defaults,
    ...raw.settings,
    rarities: (Array.isArray(raw.settings?.rarities) ? raw.settings.rarities : defaults.rarities).map(
      (r, idx) => ({
        ...r,
        gradingCostMultiplier:
          typeof r.gradingCostMultiplier === 'number'
            ? r.gradingCostMultiplier
            : Number((1 + idx * 0.35).toFixed(2)),
      })
    ),
    stats: statsSource,
    variations: Array.isArray(raw.settings?.variations) ? raw.settings.variations : defaults.variations,
    elements: Array.isArray(raw.settings?.elements) ? raw.settings.elements : defaults.elements,
    elementAdvantageMatrix: raw.settings?.elementAdvantageMatrix ?? defaults.elementAdvantageMatrix,
    classes: Array.isArray(raw.settings?.classes) ? raw.settings.classes : defaults.classes,
    races: Array.isArray(raw.settings?.races) ? raw.settings.races : defaults.races,
    traits: sanitizedTraits,
    statuses: Array.isArray(raw.settings?.statuses) ? raw.settings.statuses : defaults.statuses,
    petCategories: Array.isArray(raw.settings?.petCategories) ? raw.settings.petCategories : defaults.petCategories,
    equipmentSlots: (Array.isArray(raw.settings?.equipmentSlots)
      ? raw.settings.equipmentSlots
      : defaults.equipmentSlots
    ).map((slot) => ({
      ...slot,
      color: slot.color ?? '#fcd34d',
    })),
    bossTiers: Array.isArray(raw.settings?.bossTiers) ? raw.settings.bossTiers : defaults.bossTiers,
    featureToggles: {
      ...defaults.featureToggles,
      ...prevToggles,
      sets: prevToggles.sets ?? true,
      instants: prevToggles.instants ?? true,
      currencies: prevToggles.currencies ?? true,
      sandboxFreeMode: prevToggles.sandboxFreeMode ?? false,
      ecosystemLevels: prevToggles.ecosystemLevels ?? true,
      battlers2D: prevToggles.battlers2D ?? false,
      abilityVisualEffects: prevToggles.abilityVisualEffects ?? false,
      card3DTilt: prevToggles.card3DTilt ?? false,
      objects3D: prevToggles.objects3D ?? false,
    },
    sets: Array.isArray(raw.settings?.sets) ? raw.settings.sets : defaults.sets,
    relationshipTypes:
      raw.settings?.relationshipTypes && raw.settings.relationshipTypes.length > 0
        ? raw.settings.relationshipTypes
        : defaults.relationshipTypes,
    levelingConfig: {
      ...defaults.levelingConfig,
      ...(raw.settings?.levelingConfig ?? {}),
      flatGrowthPerLevel: {
        ...defaults.levelingConfig.flatGrowthPerLevel,
        ...(raw.settings?.levelingConfig?.flatGrowthPerLevel ?? {}),
      },
    },
    currencies:
      raw.settings?.currencies && raw.settings.currencies.length > 0
        ? raw.settings.currencies
        : defaults.currencies,
    championConfig: raw.settings?.championConfig ?? defaults.championConfig,
    marketConfig: raw.settings?.marketConfig ?? defaults.marketConfig,
    gradingConfig: {
      ...DEFAULT_GRADING_CONFIG,
      ...(raw.settings?.gradingConfig ?? {}),
      tiers:
        raw.settings?.gradingConfig?.tiers && raw.settings.gradingConfig.tiers.length > 0
          ? raw.settings.gradingConfig.tiers
          : DEFAULT_GRADING_TIERS.map((t) => ({ ...t })),
    },
    presentation: {
      ...DEFAULT_APP_PRESENTATION,
      ...(raw.settings?.presentation ?? {}),
    },
    cardAppearance: {
      ...DEFAULT_CARD_APPEARANCE,
      ...(raw.settings?.cardAppearance ?? {}),
      cardScale:
        typeof raw.settings?.cardAppearance?.cardScale === 'number' &&
        !Number.isNaN(raw.settings.cardAppearance.cardScale)
          ? Math.min(1.4, Math.max(0.7, Math.round(raw.settings.cardAppearance.cardScale * 100) / 100))
          : 1,
      universalCardBack: {
        ...DEFAULT_CARD_BACK,
        ...(raw.settings?.cardAppearance?.universalCardBack ?? {}),
      },
      cardTypeIcons: {
        character: {
          ...DEFAULT_CARD_APPEARANCE.cardTypeIcons.character,
          ...(raw.settings?.cardAppearance?.cardTypeIcons?.character ?? {}),
        },
        pet: {
          ...DEFAULT_CARD_APPEARANCE.cardTypeIcons.pet,
          ...(raw.settings?.cardAppearance?.cardTypeIcons?.pet ?? {}),
        },
        equipment: {
          ...DEFAULT_CARD_APPEARANCE.cardTypeIcons.equipment,
          ...(raw.settings?.cardAppearance?.cardTypeIcons?.equipment ?? {}),
        },
        instant: {
          ...(DEFAULT_CARD_APPEARANCE.cardTypeIcons.instant ?? { visible: true, icon: { kind: 'lucide', value: 'Zap' } }),
          ...(raw.settings?.cardAppearance?.cardTypeIcons?.instant ?? {}),
        },
        boss: {
          ...DEFAULT_CARD_APPEARANCE.cardTypeIcons.boss,
          ...(raw.settings?.cardAppearance?.cardTypeIcons?.boss ?? {}),
        },
      },
    },
  };

  const defaultCurrencyId = settings.currencies[0]?.id ?? 'cur_gold';
  const defaultPackList = (raw.tcg?.boosterPacks ?? []).map((pack) => ({
    ...pack,
    prices:
      pack.prices && pack.prices.length > 0
        ? pack.prices
        : [{ currencyId: defaultCurrencyId, amount: 100 }],
  }));

  const defaultRulesets = (raw.tcg?.rulesets ?? []).map((rule) => ({
    ...rule,
    partyStartingSize: rule.partyStartingSize ?? 3,
    allowInstantCards: rule.allowInstantCards ?? true,
    blockingEnabled: rule.blockingEnabled ?? true,
    blockingMode: rule.blockingMode ?? 'player_only',
    blockingOverflowToPlayer: rule.blockingOverflowToPlayer ?? true,
    victoryRewards: rule.victoryRewards ?? {
      currencies: [{ currencyId: defaultCurrencyId, amount: 100 }],
      boosterPacks: [],
    },
  }));

  const defaultBinder = {
    id: 'binder_main',
    name: 'Master Collection Binder',
    description: 'Primary collector binder.',
    coverColor: '#1e293b',
    spineColor: '#f59e0b',
    slotsPerPage: 9,
    entryIds: (raw.tcg?.collection ?? []).map((e) => e.id),
    createdAt: raw.createdAt || Date.now(),
  };

  const fallbackBinders =
    raw.tcg?.binders && raw.tcg.binders.length > 0 ? raw.tcg.binders : [defaultBinder];
  const fallbackDecks = (raw.tcg?.decks ?? []).map((d, idx) => ({
    ...d,
    boxColor: d.boxColor ?? (idx % 2 === 0 ? '#f59e0b' : '#38bdf8'),
  }));
  const fallbackEcosystem = normalizeEcosystem(raw.ecosystem);

  const startingCurrencies: Record<string, number> = {};
  for (const c of settings.currencies) startingCurrencies[c.id] = c.startingAmount;

  const starterInventory: Record<string, number> = {};
  for (const p of defaultPackList) starterInventory[p.id] = 2;

  let profiles: PlayerProfile[] = (raw.profiles ?? []).map((prof) => {
    const eco = normalizeEcosystem(prof.ecosystem);
    const livingIds = new Set(eco.characters.filter((c) => c.alive).map((c) => c.id));
    return {
      ...prof,
      currencies: { ...startingCurrencies, ...(prof.currencies ?? {}) },
      packInventory: prof.packInventory ?? starterInventory,
      boxInventory: prof.boxInventory ?? {},
      collection: prof.collection ?? [],
      binders: prof.binders && prof.binders.length > 0 ? prof.binders : [defaultBinder],
      decks: prof.decks ?? [],
      pullHistory: prof.pullHistory ?? [],
      careerStats: normalizeCareerStats(prof.careerStats, (prof.pullHistory ?? []).length),
      unlockedChampionSlots: Math.max(1, Math.min(3, prof.unlockedChampionSlots ?? 1)),
      championCharacterIds: (prof.championCharacterIds ?? []).filter((id) => livingIds.has(id)),
      ecosystem: eco,
    };
  });

  if (profiles.length === 0) {
    profiles = [
      {
        id: 'profile_1',
        name: 'Player 1',
        avatarColor: '#38bdf8',
        createdAt: raw.createdAt || Date.now(),
        currencies: startingCurrencies,
        packInventory: starterInventory,
        boxInventory: {},
        collection: raw.tcg?.collection ?? [],
        binders: fallbackBinders,
        decks: fallbackDecks,
        pullHistory: raw.tcg?.pullHistory ?? [],
        careerStats: normalizeCareerStats(undefined, (raw.tcg?.pullHistory ?? []).length),
        unlockedChampionSlots: 1,
        championCharacterIds: [],
        ecosystem: fallbackEcosystem,
      },
    ];
  }

  const activeProfile =
    profiles.find((p) => p.id === raw.activeProfileId) ?? profiles[0];

  return {
    ...raw,
    settings,
    studio: {
      cards: raw.studio?.cards ?? [],
      pets: raw.studio?.pets ?? [],
      equipment: raw.studio?.equipment ?? [],
      instants: raw.studio?.instants ?? [],
      synergies: raw.studio?.synergies ?? [],
    },
    tcg: {
      ...raw.tcg,
      boosterPacks: defaultPackList,
      boxSets: raw.tcg?.boxSets ?? [],
      rulesets: defaultRulesets,
      collection: activeProfile.collection,
      binders: activeProfile.binders,
      decks: activeProfile.decks,
      pullHistory: activeProfile.pullHistory,
      market: {
        listings: raw.tcg?.market?.listings ?? [],
        tradeRequests: raw.tcg?.market?.tradeRequests ?? [],
        lastRefreshAt: raw.tcg?.market?.lastRefreshAt,
        lastAdvanceAt: raw.tcg?.market?.lastAdvanceAt,
        activityLog: raw.tcg?.market?.activityLog ?? [],
      },
    },
    ecosystem: activeProfile.ecosystem,
    profiles,
    activeProfileId: activeProfile.id,
  };
}
