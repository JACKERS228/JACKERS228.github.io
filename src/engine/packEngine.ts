import type {
  BoosterPackDef,
  CardKind,
  CollectionEntry,
  PackPullItem,
  StudioState,
  WorldSettings,
} from '../types';

export interface PoolCandidate {
  cardKind: CardKind;
  entityId: string;
  rarityId: string;
  setId?: string;
  tags: string[];
}

export function buildPackPool(
  pack: BoosterPackDef,
  studio: StudioState
): PoolCandidate[] {
  const candidates: PoolCandidate[] = [];

  for (const card of studio.cards) {
    candidates.push({
      cardKind: 'character',
      entityId: card.id,
      rarityId: card.rarityId,
      setId: card.setId,
      tags: card.tags,
    });
  }

  if (pack.includeStandalonePets) {
    for (const pet of studio.pets) {
      if (!pet.usableAsTcgCard) continue;
      candidates.push({
        cardKind: 'pet',
        entityId: pet.id,
        rarityId: pet.rarityId,
        setId: pet.setId,
        tags: pet.tags,
      });
    }
  }

  if (pack.includeStandaloneEquipment) {
    for (const eq of studio.equipment) {
      if (!eq.usableAsTcgCard) continue;
      candidates.push({
        cardKind: 'equipment',
        entityId: eq.id,
        rarityId: eq.rarityId,
        setId: eq.setId,
        tags: eq.tags,
      });
    }
  }

  if (pack.includeStandaloneInstants !== false) {
    for (const inst of studio.instants ?? []) {
      candidates.push({
        cardKind: 'instant',
        entityId: inst.id,
        rarityId: inst.rarityId,
        setId: inst.setId,
        tags: inst.tags,
      });
    }
  }

  if (pack.poolMode === 'explicit') {
    const allowed = new Set(pack.explicitCardIds);
    return candidates.filter((c) => allowed.has(c.entityId));
  }

  if (pack.poolMode === 'set' && pack.poolSetId) {
    return candidates.filter((c) => c.setId === pack.poolSetId);
  }

  if (pack.poolMode === 'tags' && pack.poolTags.length > 0) {
    const reqTags = new Set(pack.poolTags.map((t) => t.toLowerCase()));
    return candidates.filter((c) => c.tags.some((t) => reqTags.has(t.toLowerCase())));
  }

  return candidates;
}

function weightedPick<T>(items: Array<{ item: T; weight: number }>, rng: () => number): T | null {
  const positive = items.filter((entry) => entry.weight > 0);
  if (positive.length === 0) return items[0]?.item ?? null;
  const total = positive.reduce((acc, e) => acc + e.weight, 0);
  let roll = rng() * total;
  for (const entry of positive) {
    roll -= entry.weight;
    if (roll <= 0) return entry.item;
  }
  return positive[positive.length - 1].item;
}

function pickVariation(
  pack: BoosterPackDef,
  settings: WorldSettings,
  forcedVariationId: string | undefined,
  rng: () => number
): string {
  const vars = settings.variations;
  if (!settings.featureToggles.variations || vars.length === 0) {
    return vars[0]?.id ?? 'var_std';
  }
  if (forcedVariationId && vars.some((v) => v.id === forcedVariationId)) {
    return forcedVariationId;
  }
  if (!pack.rollVariations) {
    return vars[0].id;
  }
  const weighted = vars.map((v) => ({
    item: v.id,
    weight: pack.variationChanceOverrides[v.id] ?? v.pullChance,
  }));
  return weightedPick(weighted, rng) ?? vars[0].id;
}

function getEffectiveRarityWeight(
  pack: BoosterPackDef,
  settings: WorldSettings,
  rarityId: string
): number {
  if (pack.rarityWeights[rarityId] !== undefined) {
    return Math.max(0, pack.rarityWeights[rarityId]);
  }
  const def = settings.rarities.find((r) => r.id === rarityId);
  return Math.max(0, def?.defaultWeight ?? 1);
}

function pickFromCandidatesWithRarityWeights(
  candidates: PoolCandidate[],
  pack: BoosterPackDef,
  settings: WorldSettings,
  allowedRarityIds: string[] | undefined,
  rng: () => number
): PoolCandidate | null {
  if (candidates.length === 0) return null;

  if (!settings.featureToggles.rarities || settings.rarities.length === 0) {
    return candidates[Math.floor(rng() * candidates.length)];
  }

  const rarityBuckets = new Map<string, PoolCandidate[]>();
  for (const cand of candidates) {
    if (allowedRarityIds && allowedRarityIds.length > 0 && !allowedRarityIds.includes(cand.rarityId)) {
      continue;
    }
    const list = rarityBuckets.get(cand.rarityId) ?? [];
    list.push(cand);
    rarityBuckets.set(cand.rarityId, list);
  }

  // Graceful fallback if no cards match the requested allowedRarityIds
  if (rarityBuckets.size === 0) {
    for (const cand of candidates) {
      const list = rarityBuckets.get(cand.rarityId) ?? [];
      list.push(cand);
      rarityBuckets.set(cand.rarityId, list);
    }
  }

  const weightedRarities = Array.from(rarityBuckets.keys()).map((rarityId) => ({
    item: rarityId,
    weight: getEffectiveRarityWeight(pack, settings, rarityId),
  }));

  const chosenRarityId = weightedPick(weightedRarities, rng);
  const bucket = (chosenRarityId ? rarityBuckets.get(chosenRarityId) : undefined) ?? candidates;
  return bucket[Math.floor(rng() * bucket.length)] ?? null;
}

export function openBoosterPack(
  pack: BoosterPackDef,
  studio: StudioState,
  settings: WorldSettings,
  rng: () => number = Math.random
): PackPullItem[] {
  const fullPool = buildPackPool(pack, studio);
  if (fullPool.length === 0) return [];

  const pulls: PackPullItem[] = [];
  const totalCards = Math.max(1, pack.cardsPerPack);

  // 1. Fulfill guaranteed slot rules first (up to totalCards)
  for (const rule of pack.slotRules) {
    const count = Math.max(0, rule.count);
    for (let i = 0; i < count && pulls.length < totalCards; i++) {
      const slotPool = fullPool.filter((c) => {
        if (c.cardKind === 'character' && rule.allowCharacters === false) return false;
        if (c.cardKind === 'pet' && rule.allowPets === false) return false;
        if (c.cardKind === 'equipment' && rule.allowEquipment === false) return false;
        if (c.cardKind === 'instant' && rule.allowInstants === false) return false;
        return true;
      });
      const activePool = slotPool.length > 0 ? slotPool : fullPool;
      const picked = pickFromCandidatesWithRarityWeights(
        activePool,
        pack,
        settings,
        rule.allowedRarityIds.length > 0 ? rule.allowedRarityIds : undefined,
        rng
      );
      if (!picked) continue;
      pulls.push({
        cardKind: picked.cardKind,
        entityId: picked.entityId,
        variationId: pickVariation(pack, settings, rule.forcedVariationId, rng),
        rarityId: picked.rarityId,
        setId: pack.assignedSetId || picked.setId,
        slotLabel: rule.label,
      });
    }
  }

  // 2. Fill remaining slots with standard weighted rolls
  while (pulls.length < totalCards) {
    const picked = pickFromCandidatesWithRarityWeights(fullPool, pack, settings, undefined, rng);
    if (!picked) break;
    pulls.push({
      cardKind: picked.cardKind,
      entityId: picked.entityId,
      variationId: pickVariation(pack, settings, undefined, rng),
      rarityId: picked.rarityId,
      setId: pack.assignedSetId || picked.setId,
    });
  }

  return pulls;
}

export interface RarityOddsBreakdown {
  rarityId: string;
  name: string;
  color: string;
  candidateCount: number;
  probabilityPct: number;
}

export function calculatePackOdds(
  pack: BoosterPackDef,
  studio: StudioState,
  settings: WorldSettings
): RarityOddsBreakdown[] {
  const pool = buildPackPool(pack, studio);
  const populatedRarityIds = new Set(pool.map((c) => c.rarityId));
  const weights = settings.rarities.map((r) => ({
    rarity: r,
    count: pool.filter((c) => c.rarityId === r.id).length,
    weight: populatedRarityIds.has(r.id) ? getEffectiveRarityWeight(pack, settings, r.id) : 0,
  }));
  const totalWeight = weights.reduce((acc, w) => acc + w.weight, 0);

  return weights.map((w) => ({
    rarityId: w.rarity.id,
    name: w.rarity.name,
    color: w.rarity.color,
    candidateCount: w.count,
    probabilityPct: totalWeight > 0 ? (w.weight / totalWeight) * 100 : 0,
  }));
}

export interface SetCompletionItem {
  cardKind: CardKind;
  entityId: string;
  name: string;
  rarityId: string;
  ownedQty: number;
  ownedVariationIds: string[];
}

export interface SetCompletionSummary {
  setId: string;
  totalItems: number;
  ownedUniqueCount: number;
  isStandardComplete: boolean;
  totalMasterSlots: number;
  ownedMasterSlots: number;
  isMasterComplete: boolean;
  items: SetCompletionItem[];
}

export function calculateSetCompletion(
  setId: string,
  studio: StudioState,
  collection: CollectionEntry[],
  settings: WorldSettings,
  boosterPacks: BoosterPackDef[] = []
): SetCompletionSummary {
  const seen = new Set<string>();
  const setEntities: Array<{
    cardKind: CardKind;
    entityId: string;
    name: string;
    rarityId: string;
    defaultSetId?: string;
  }> = [];

  const pushUnique = (item: {
    cardKind: CardKind;
    entityId: string;
    name: string;
    rarityId: string;
    defaultSetId?: string;
  }) => {
    const key = `${item.cardKind}:${item.entityId}`;
    if (seen.has(key)) return;
    seen.add(key);
    setEntities.push(item);
  };

  for (const c of studio.cards) {
    if (c.setId === setId) {
      pushUnique({ cardKind: 'character', entityId: c.id, name: c.name, rarityId: c.rarityId, defaultSetId: c.setId });
    }
  }
  for (const p of studio.pets) {
    if (p.usableAsTcgCard && p.setId === setId) {
      pushUnique({ cardKind: 'pet', entityId: p.id, name: p.name, rarityId: p.rarityId, defaultSetId: p.setId });
    }
  }
  for (const e of studio.equipment) {
    if (e.usableAsTcgCard && e.setId === setId) {
      pushUnique({ cardKind: 'equipment', entityId: e.id, name: e.name, rarityId: e.rarityId, defaultSetId: e.setId });
    }
  }
  for (const ins of studio.instants ?? []) {
    if (ins.setId === setId) {
      pushUnique({ cardKind: 'instant', entityId: ins.id, name: ins.name, rarityId: ins.rarityId, defaultSetId: ins.setId });
    }
  }

  // Include cards eligible inside any Booster Pack assigned to this Set (since pack overrides their set on pull)
  for (const pack of boosterPacks) {
    if (pack.assignedSetId !== setId) continue;
    for (const cand of buildPackPool(pack, studio)) {
      const entity =
        cand.cardKind === 'character'
          ? studio.cards.find((c) => c.id === cand.entityId)
          : cand.cardKind === 'pet'
            ? studio.pets.find((p) => p.id === cand.entityId)
            : cand.cardKind === 'instant'
              ? (studio.instants ?? []).find((ins) => ins.id === cand.entityId)
              : studio.equipment.find((e) => e.id === cand.entityId);
      if (!entity) continue;
      pushUnique({
        cardKind: cand.cardKind,
        entityId: cand.entityId,
        name: entity.name,
        rarityId: cand.rarityId,
        defaultSetId: entity.setId,
      });
    }
  }

  const varCount = settings.featureToggles.variations ? Math.max(1, settings.variations.length) : 1;
  let ownedUniqueCount = 0;
  let ownedMasterSlots = 0;

  const items: SetCompletionItem[] = setEntities.map((ent) => {
    const matching = collection.filter(
      (c) =>
        c.cardKind === ent.cardKind &&
        c.entityId === ent.entityId &&
        c.quantity > 0 &&
        (c.setId ?? ent.defaultSetId) === setId
    );
    const ownedQty = matching.reduce((s, e) => s + e.quantity, 0);
    const ownedVariationIds = Array.from(new Set(matching.map((m) => m.variationId)));
    if (ownedQty > 0) ownedUniqueCount += 1;
    ownedMasterSlots += Math.min(varCount, ownedVariationIds.length);
    return {
      cardKind: ent.cardKind,
      entityId: ent.entityId,
      name: ent.name,
      rarityId: ent.rarityId,
      ownedQty,
      ownedVariationIds,
    };
  });

  const totalItems = items.length;
  const totalMasterSlots = totalItems * varCount;

  return {
    setId,
    totalItems,
    ownedUniqueCount,
    isStandardComplete: totalItems > 0 && ownedUniqueCount >= totalItems,
    totalMasterSlots,
    ownedMasterSlots,
    isMasterComplete: totalMasterSlots > 0 && ownedMasterSlots >= totalMasterSlots,
    items,
  };
}
