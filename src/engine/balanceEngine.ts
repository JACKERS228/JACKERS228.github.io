import type { AbilityDef, CharacterCard, WorldData, WorldSettings } from '../types';

export type CardBalanceStatus = 'balanced' | 'strong' | 'overpowered' | 'underpowered';

export interface CardBalanceReport {
  cardId: string;
  cardName: string;
  rarityId: string;
  rarityName: string;
  rarityColor: string;
  powerScore: number;
  costTotal: number;
  efficiencyScore: number;
  ratioToRoster: number;
  ratioToRarity: number;
  status: CardBalanceStatus;
  warnings: string[];
}

export interface WorldBalanceReport {
  rosterMean: number;
  rosterStdDev: number;
  overpoweredCount: number;
  strongCount: number;
  cards: CardBalanceReport[];
}

function scoreAbilityImpact(ab: AbilityDef): number {
  let score = 0;
  for (const eff of ab.effects) {
    const isAoe = eff.target === 'all_enemies' || eff.target === 'all_allies';
    const mult = isAoe ? 1.6 : 1;
    switch (eff.type) {
      case 'damage':
        score += Math.max(0, eff.amount) * 2.8 * mult;
        break;
      case 'heal':
        score += Math.max(0, eff.amount) * 2.1 * mult;
        break;
      case 'buff_stat':
      case 'debuff_stat':
        score += Math.max(0, eff.amount) * 2.2 * mult;
        break;
      case 'gain_resource':
      case 'drain_resource':
        score += Math.max(0, eff.amount) * 3.5;
        break;
      case 'draw_cards':
        score += Math.max(0, eff.amount) * 12;
        break;
      case 'discard_cards':
        score += Math.max(0, eff.amount) * 8;
        break;
      case 'apply_status':
        score += 10 * (eff.durationTurns ?? 2) * 0.55 * mult;
        break;
      case 'summon_token':
        score += 14 + (eff.tokenHp ?? 4) * 0.5 + (eff.tokenAtk ?? 2) * 1.4;
        break;
      case 'destroy':
        score += 28 * mult;
        break;
      case 'trigger_evolve':
        score += 14;
        break;
      default:
        score += 6;
    }
  }
  if (ab.trigger === 'activated' && ab.cooldownTurns === 0) {
    const abCost = Object.values(ab.resourceCosts).reduce((s, v) => s + Math.max(0, v), 0);
    if (abCost <= 1) score *= 1.25;
  }
  if (ab.trigger === 'turn_start' || ab.trigger === 'turn_end' || ab.trigger === 'on_attack') {
    score *= 1.15;
  }
  return score;
}

export function computeCardPowerScore(card: CharacterCard, settings: WorldSettings): {
  statScore: number;
  abilityScore: number;
  powerScore: number;
  costTotal: number;
} {
  let statScore = 0;
  for (const st of settings.stats) {
    const val = Math.max(0, card.stats[st.id] ?? 0);
    const weight =
      st.battleRole === 'health'
        ? 0.48
        : st.battleRole === 'attack'
          ? 1.45
          : st.battleRole === 'defense'
            ? 1.1
            : st.battleRole === 'speed'
              ? 0.85
              : 0.8;
    statScore += val * weight;
  }

  // Positive trait stat contributions
  if (settings.featureToggles.personalityTraits) {
    for (const trId of card.traitIds) {
      const tr = settings.traits.find((x) => x.id === trId);
      if (!tr?.statModifiers) continue;
      for (const delta of Object.values(tr.statModifiers)) {
        statScore += delta * 0.7;
      }
    }
  }

  const abilityScore = card.abilities.reduce((s, ab) => s + scoreAbilityImpact(ab), 0);
  const costTotal = Object.values(card.playCosts).reduce((s, v) => s + Math.max(0, v), 0);
  const rawPower = Math.max(1, Math.round(statScore + abilityScore));
  return {
    statScore: Math.round(statScore),
    abilityScore: Math.round(abilityScore),
    powerScore: rawPower,
    costTotal,
  };
}

/**
 * Evaluates all Character Cards in a world against both the overall roster and peers of the same rarity
 * to flag outlier god-cards or undercosted meta-breakers.
 */
export function analyzeCardBalance(world: WorldData): WorldBalanceReport {
  const { cards } = world.studio;
  const { settings } = world;
  if (cards.length === 0) {
    return {
      rosterMean: 0,
      rosterStdDev: 0,
      overpoweredCount: 0,
      strongCount: 0,
      cards: [],
    };
  }

  const rawEntries = cards.map((card) => {
    const metrics = computeCardPowerScore(card, settings);
    const eff = Math.round((metrics.powerScore / Math.max(1, metrics.costTotal)) * 10) / 10;
    return { card, ...metrics, efficiencyScore: eff };
  });

  const rosterMean =
    rawEntries.reduce((s, e) => s + e.powerScore, 0) / Math.max(1, rawEntries.length);
  const variance =
    rawEntries.reduce((s, e) => s + Math.pow(e.powerScore - rosterMean, 2), 0) /
    Math.max(1, rawEntries.length);
  const rosterStdDev = Math.sqrt(variance);
  const meanEff =
    rawEntries.reduce((s, e) => s + e.efficiencyScore, 0) / Math.max(1, rawEntries.length);

  // Average per rarity tier
  const rarityBuckets = new Map<string, number[]>();
  for (const e of rawEntries) {
    const arr = rarityBuckets.get(e.card.rarityId) ?? [];
    arr.push(e.powerScore);
    rarityBuckets.set(e.card.rarityId, arr);
  }
  const rarityMeans = new Map<string, number>();
  for (const [rId, vals] of rarityBuckets.entries()) {
    rarityMeans.set(rId, vals.reduce((a, b) => a + b, 0) / vals.length);
  }

  const lowestRarityId = settings.rarities[0]?.id;

  const reports: CardBalanceReport[] = rawEntries.map((entry) => {
    const rarDef = settings.rarities.find((r) => r.id === entry.card.rarityId);
    const rarityMean = rarityMeans.get(entry.card.rarityId) ?? rosterMean;
    const ratioToRoster = Math.round((entry.powerScore / Math.max(1, rosterMean)) * 100) / 100;
    const ratioToRarity = Math.round((entry.powerScore / Math.max(1, rarityMean)) * 100) / 100;
    const zScore = rosterStdDev > 0 ? (entry.powerScore - rosterMean) / rosterStdDev : 0;

    const warnings: string[] = [];

    if (rawEntries.length >= 2 && (ratioToRoster >= 1.45 || zScore >= 1.25)) {
      warnings.push(
        `Power (${entry.powerScore}) is ${Math.round((ratioToRoster - 1) * 100)}% above roster average (${Math.round(rosterMean)}).`
      );
    }
    if (
      (rarityBuckets.get(entry.card.rarityId)?.length ?? 0) >= 2 &&
      ratioToRarity >= 1.38
    ) {
      warnings.push(
        `Outperforms other ${rarDef?.name ?? 'same-rarity'} cards by ${Math.round((ratioToRarity - 1) * 100)}%.`
      );
    }
    if (rawEntries.length >= 2 && entry.efficiencyScore >= meanEff * 1.55 && entry.costTotal <= 2) {
      warnings.push(
        `Very high power-to-cost efficiency (${entry.efficiencyScore}/cost at ${entry.costTotal} cost) — risk of early-turn rush dominance.`
      );
    }
    if (entry.card.rarityId === lowestRarityId && ratioToRoster >= 1.25 && rawEntries.length >= 3) {
      warnings.push(
        `${rarDef?.name ?? 'Lowest-tier'} rarity card exceeds average power — players will pull this commonly.`
      );
    }
    if (entry.card.abilities.some((a) => a.effects.some((ef) => ef.type === 'destroy' && ef.target === 'all_enemies'))) {
      warnings.push('Contains a full enemy board-wipe ("Destroy All Enemies") ability.');
    }

    let status: CardBalanceStatus = 'balanced';
    if (warnings.length >= 2 || zScore >= 1.35 || ratioToRoster >= 1.5) {
      status = 'overpowered';
    } else if (warnings.length === 1 || ratioToRoster >= 1.22) {
      status = 'strong';
    } else if (rawEntries.length >= 3 && ratioToRoster <= 0.65) {
      status = 'underpowered';
    }

    return {
      cardId: entry.card.id,
      cardName: entry.card.name,
      rarityId: entry.card.rarityId,
      rarityName: rarDef?.name ?? 'Unassigned',
      rarityColor: rarDef?.color ?? '#94a3b8',
      powerScore: entry.powerScore,
      costTotal: entry.costTotal,
      efficiencyScore: entry.efficiencyScore,
      ratioToRoster,
      ratioToRarity,
      status,
      warnings,
    };
  });

  reports.sort((a, b) => b.powerScore - a.powerScore);

  return {
    rosterMean: Math.round(rosterMean),
    rosterStdDev: Math.round(rosterStdDev),
    overpoweredCount: reports.filter((r) => r.status === 'overpowered').length,
    strongCount: reports.filter((r) => r.status === 'strong').length,
    cards: reports,
  };
}
