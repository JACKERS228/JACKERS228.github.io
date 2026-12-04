import { DEFAULT_GRADING_CONFIG } from '../data/defaultWorld';
import type {
  CardGradeRecord,
  CardKind,
  CollectionEntry,
  GradingConfig,
  GradingTierDef,
  WorldData,
} from '../types';

export function getGradingConfig(world: WorldData): GradingConfig {
  const cfg = world.settings.gradingConfig;
  if (!cfg || !Array.isArray(cfg.tiers) || cfg.tiers.length === 0) {
    return {
      ...DEFAULT_GRADING_CONFIG,
      currencyId: cfg?.currencyId ?? world.settings.currencies[0]?.id ?? 'cur_gold',
      tiers: DEFAULT_GRADING_CONFIG.tiers.map((t) => ({ ...t })),
    };
  }
  return {
    ...cfg,
    currencyId: cfg.currencyId ?? world.settings.currencies[0]?.id ?? 'cur_gold',
    tiers: [...cfg.tiers].sort((a, b) => a.gradeNumber - b.gradeNumber),
  };
}

export function getEntityRarityAndBaseInfo(
  world: WorldData,
  cardKind: CardKind,
  entityId: string
): { name: string; rarityId?: string; setId?: string } {
  if (cardKind === 'character') {
    const c = world.studio.cards.find((x) => x.id === entityId);
    return { name: c?.name ?? 'Card', rarityId: c?.rarityId, setId: c?.setId };
  }
  if (cardKind === 'pet') {
    const p = world.studio.pets.find((x) => x.id === entityId);
    return { name: p?.name ?? 'Companion', rarityId: p?.rarityId, setId: p?.setId };
  }
  if (cardKind === 'instant') {
    const ins = (world.studio.instants ?? []).find((x) => x.id === entityId);
    return { name: ins?.name ?? 'Instant', rarityId: ins?.rarityId, setId: ins?.setId };
  }
  const eq = world.studio.equipment.find((x) => x.id === entityId);
  return { name: eq?.name ?? 'Equipment', rarityId: eq?.rarityId, setId: eq?.setId };
}

export function computeDeteriorationSteps(
  firstObtainedAt: number,
  config: GradingConfig,
  nowMs: number = Date.now()
): number {
  if (!config.deteriorationEnabled) return 0;
  const intervalHours = Math.max(0.1, config.deteriorationIntervalHours || 24);
  const elapsedMs = Math.max(0, nowMs - firstObtainedAt);
  const elapsedHours = elapsedMs / (1000 * 60 * 60);
  const rawSteps = Math.floor(elapsedHours / intervalHours);
  return Math.max(0, Math.min(config.maxDeteriorationSteps ?? 4, rawSteps));
}

export interface GradingCostBreakdown {
  currencyId: string;
  baseFee: number;
  marketFee: number;
  rarityMultiplier: number;
  totalCost: number;
  ungradedValue: number;
}

export function calculateGradingCost(
  cardKind: CardKind,
  entityId: string,
  ungradedMarketValue: number,
  world: WorldData
): GradingCostBreakdown {
  const cfg = getGradingConfig(world);
  const { rarityId } = getEntityRarityAndBaseInfo(world, cardKind, entityId);
  const rarity = world.settings.rarities.find((r) => r.id === rarityId);
  const rarityMultiplier = Math.max(0.25, rarity?.gradingCostMultiplier ?? 1);
  const baseFee = Math.max(0, cfg.baseFee);
  const marketFee = Math.round(Math.max(0, ungradedMarketValue) * (Math.max(0, cfg.marketValueFeePct) / 100));
  const totalCost = Math.max(1, Math.round((baseFee + marketFee) * rarityMultiplier));
  return {
    currencyId: cfg.currencyId ?? world.settings.currencies[0]?.id ?? 'cur_gold',
    baseFee,
    marketFee,
    rarityMultiplier,
    totalCost,
    ungradedValue: ungradedMarketValue,
  };
}

export function generateCertNumber(rng: () => number = Math.random): string {
  const digits = Math.floor(10000000 + rng() * 89999999);
  return String(digits);
}

export function pickWeightedTierIndex(
  tiers: GradingTierDef[],
  rng: () => number = Math.random
): number {
  if (tiers.length === 0) return 0;
  const totalWeight = tiers.reduce((sum, t) => sum + Math.max(0, t.weight), 0);
  if (totalWeight <= 0) return tiers.length - 1;
  let roll = rng() * totalWeight;
  for (let i = 0; i < tiers.length; i++) {
    roll -= Math.max(0, tiers[i].weight);
    if (roll <= 0) return i;
  }
  return tiers.length - 1;
}

export function rollCardGrade(
  entry: Pick<CollectionEntry, 'cardKind' | 'entityId' | 'setId' | 'firstObtainedAt'>,
  world: WorldData,
  rng: () => number = Math.random,
  nowMs: number = Date.now(),
  options?: { ignoreDeterioration?: boolean }
): { grade: CardGradeRecord; baseTier: GradingTierDef; deteriorationSteps: number } {
  const cfg = getGradingConfig(world);
  const sortedTiers = [...cfg.tiers].sort((a, b) => a.gradeNumber - b.gradeNumber);
  const baseIdx = pickWeightedTierIndex(sortedTiers, rng);
  const baseTier = sortedTiers[baseIdx] ?? DEFAULT_GRADING_CONFIG.tiers[DEFAULT_GRADING_CONFIG.tiers.length - 1];
  const deteriorationSteps = options?.ignoreDeterioration
    ? 0
    : computeDeteriorationSteps(entry.firstObtainedAt || nowMs, cfg, nowMs);
  const finalIdx = Math.max(0, baseIdx - deteriorationSteps);
  const finalTier = sortedTiers[finalIdx] ?? baseTier;

  const { setId: defSetId } = getEntityRarityAndBaseInfo(world, entry.cardKind, entry.entityId);
  const resolvedSetId = entry.setId ?? defSetId;
  const setDef = world.settings.sets.find((s) => s.id === resolvedSetId);

  const grade: CardGradeRecord = {
    tierId: finalTier.id,
    gradeNumber: finalTier.gradeNumber,
    label: finalTier.label,
    shortLabel: finalTier.shortLabel,
    color: finalTier.color,
    valueMultiplier: finalTier.valueMultiplier,
    gradedAt: nowMs,
    certNumber: generateCertNumber(rng),
    year: setDef?.year,
  };

  return { grade, baseTier, deteriorationSteps };
}
