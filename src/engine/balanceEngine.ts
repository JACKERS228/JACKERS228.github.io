import type { AbilityDef, CardKind, CharacterCard, EquipmentDef, InstantDef, PetDef, WorldData, WorldSettings } from '../types';

export type CardBalanceStatus = 'balanced' | 'strong' | 'overpowered' | 'underpowered';

export interface CardBalanceReport {
  cardId: string;
  cardKind: CardKind;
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
  isSelfSacrifice?: boolean;
  warnings: string[];
}

export interface WorldBalanceReport {
  rosterMean: number;
  rosterStdDev: number;
  overpoweredCount: number;
  strongCount: number;
  cards: CardBalanceReport[];
}

export function hasSelfSacrificeMechanic(abilities: AbilityDef[]): boolean {
  return abilities.some((ab) =>
    ab.effects.some((eff) => eff.type === 'destroy' && eff.target === 'self')
  );
}

function scoreAbilityImpact(ab: AbilityDef): number {
  let score = 0;
  for (const eff of ab.effects) {
    const isAoe = eff.target === 'all_enemies' || eff.target === 'all_allies';
    const mult = isAoe ? 1.6 : 1;
    switch (eff.type) {
      case 'damage':
        score += eff.target === 'self' ? -Math.max(0, eff.amount) * 0.6 : Math.max(0, eff.amount) * 2.8 * mult;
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
        score += eff.target === 'self' ? 2 : 28 * mult;
        break;
      case 'trigger_evolve':
        score += 14;
        break;
      case 'revive_from_graveyard':
        score += Math.max(1, eff.amount) * 18;
        break;
      case 'search_deck_discard':
        score += Math.max(1, eff.amount) * 14;
        break;
      case 'search_deck_play':
        score += Math.max(1, eff.amount) * 22;
        break;
      case 'play_card_from_hand':
        score += Math.max(1, eff.amount) * 20;
        break;
      default:
        score += 6;
    }
  }
  if (ab.trigger === 'activated' && ab.cooldownTurns === 0) {
    const abCost = Object.values(ab.resourceCosts).reduce((s, v) => s + Math.max(0, v), 0);
    if (abCost <= 1) score *= 1.25;
  }
  if (
    ab.trigger === 'turn_start' ||
    ab.trigger === 'turn_end' ||
    ab.trigger === 'on_attack' ||
    ab.trigger === 'on_card_type_played'
  ) {
    score *= 1.15;
  }
  if (ab.trigger === 'on_synergy_trigger') {
    score *= 1.1;
  }
  return Math.max(0, score);
}

function scoreStatMap(stats: Record<string, number>, settings: WorldSettings): number {
  let statScore = 0;
  for (const st of settings.stats) {
    const val = stats[st.id] ?? 0;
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
  return statScore;
}

export function computeCardPowerScore(card: CharacterCard, settings: WorldSettings): {
  statScore: number;
  abilityScore: number;
  powerScore: number;
  costTotal: number;
} {
  let statScore = scoreStatMap(card.stats, settings);
  const allAbilities: AbilityDef[] = [...card.abilities];

  // Class shared abilities
  if (settings.featureToggles.classes && card.classId) {
    const cls = settings.classes.find((c) => c.id === card.classId);
    if (cls?.abilities && cls.abilities.length > 0) {
      for (const cab of cls.abilities) {
        if (!allAbilities.some((a) => a.id === cab.id)) allAbilities.push(cab);
      }
    }
  }

  // Race shared abilities
  if (settings.featureToggles.races && card.raceId) {
    const race = settings.races.find((r) => r.id === card.raceId);
    if (race?.abilities && race.abilities.length > 0) {
      for (const rab of race.abilities) {
        if (!allAbilities.some((a) => a.id === rab.id)) allAbilities.push(rab);
      }
    }
  }

  // Trait stat modifiers & abilities
  if (settings.featureToggles.personalityTraits) {
    for (const trId of card.traitIds) {
      const tr = settings.traits.find((x) => x.id === trId);
      if (tr?.statModifiers) {
        for (const delta of Object.values(tr.statModifiers)) {
          statScore += delta * 0.7;
        }
      }
      if (tr?.abilities && tr.abilities.length > 0) {
        allAbilities.push(...tr.abilities);
      }
    }
  }

  const abilityScore = allAbilities.reduce((s, ab) => s + scoreAbilityImpact(ab), 0);
  const costTotal = Object.values(card.playCosts).reduce((s, v) => s + Math.max(0, v), 0);
  const rawPower = Math.max(1, Math.round(statScore + abilityScore));
  return {
    statScore: Math.round(statScore),
    abilityScore: Math.round(abilityScore),
    powerScore: rawPower,
    costTotal,
  };
}

export function computePetPowerScore(pet: PetDef, settings: WorldSettings): {
  statScore: number;
  abilityScore: number;
  powerScore: number;
  costTotal: number;
} {
  const statScore = scoreStatMap(pet.tcgStats, settings);
  const abilityScore = pet.abilities.reduce((s, ab) => s + scoreAbilityImpact(ab), 0);
  const costTotal = Object.values(pet.playCosts).reduce((s, v) => s + Math.max(0, v), 0);
  const rawPower = Math.max(1, Math.round(statScore + abilityScore));
  return {
    statScore: Math.round(statScore),
    abilityScore: Math.round(abilityScore),
    powerScore: rawPower,
    costTotal,
  };
}

export function computeEquipmentPowerScore(eq: EquipmentDef, settings: WorldSettings): {
  statScore: number;
  abilityScore: number;
  powerScore: number;
  costTotal: number;
} {
  // Equipment stats & abilities grant ongoing value onto a host unit
  const statScore = scoreStatMap(eq.statBonuses, settings) * 1.15;
  const abilityScore = eq.abilities.reduce((s, ab) => s + scoreAbilityImpact(ab), 0);
  const costTotal = Object.values(eq.playCosts).reduce((s, v) => s + Math.max(0, v), 0);
  const rawPower = Math.max(1, Math.round(statScore + abilityScore));
  return {
    statScore: Math.round(statScore),
    abilityScore: Math.round(abilityScore),
    powerScore: rawPower,
    costTotal,
  };
}

export function computeInstantPowerScore(instant: InstantDef): {
  statScore: number;
  abilityScore: number;
  powerScore: number;
  costTotal: number;
} {
  // Instants have no persistent body; traps get a small flexibility/ambush bonus
  const baseAbilityScore = instant.abilities.reduce((s, ab) => s + scoreAbilityImpact(ab), 0);
  const modeMult = instant.instantMode === 'trap' ? 1.08 : 1.0;
  const abilityScore = baseAbilityScore * modeMult;
  const costTotal = Object.values(instant.playCosts).reduce((s, v) => s + Math.max(0, v), 0);
  const rawPower = Math.max(1, Math.round(abilityScore));
  return {
    statScore: 0,
    abilityScore: Math.round(abilityScore),
    powerScore: rawPower,
    costTotal,
  };
}

interface RawBalanceEntry {
  cardId: string;
  cardKind: CardKind;
  cardName: string;
  rarityId: string;
  abilities: AbilityDef[];
  powerScore: number;
  costTotal: number;
  efficiencyScore: number;
}

/**
 * Evaluates all Character Cards, playable Companions, playable Equipment, and Instants in a world
 * against both the overall roster and peers of the same rarity.
 * Self-sacrificing units (abilities with destroy targeting self) are exempt from overpowered warnings.
 */
export function analyzeCardBalance(world: WorldData): WorldBalanceReport {
  const { cards, pets, equipment, instants = [] } = world.studio;
  const { settings } = world;

  const rawEntries: RawBalanceEntry[] = [];

  for (const card of cards) {
    const metrics = computeCardPowerScore(card, settings);
    const cls = settings.featureToggles.classes && card.classId
      ? settings.classes.find((c) => c.id === card.classId)
      : undefined;
    const race = settings.featureToggles.races && card.raceId
      ? settings.races.find((r) => r.id === card.raceId)
      : undefined;
    const combinedAbilities = [...card.abilities, ...(cls?.abilities ?? []), ...(race?.abilities ?? [])];
    const eff = Math.round((metrics.powerScore / Math.max(1, metrics.costTotal)) * 10) / 10;
    rawEntries.push({
      cardId: card.id,
      cardKind: 'character',
      cardName: card.name,
      rarityId: card.rarityId,
      abilities: combinedAbilities,
      powerScore: metrics.powerScore,
      costTotal: metrics.costTotal,
      efficiencyScore: eff,
    });
  }

  if (settings.featureToggles.pets) {
    for (const pet of pets) {
      if (!pet.usableAsTcgCard) continue;
      const metrics = computePetPowerScore(pet, settings);
      const eff = Math.round((metrics.powerScore / Math.max(1, metrics.costTotal)) * 10) / 10;
      rawEntries.push({
        cardId: pet.id,
        cardKind: 'pet',
        cardName: pet.name,
        rarityId: pet.rarityId,
        abilities: pet.abilities,
        powerScore: metrics.powerScore,
        costTotal: metrics.costTotal,
        efficiencyScore: eff,
      });
    }
  }

  if (settings.featureToggles.instants !== false) {
    for (const inst of instants) {
      const metrics = computeInstantPowerScore(inst);
      const eff = Math.round((metrics.powerScore / Math.max(1, metrics.costTotal)) * 10) / 10;
      rawEntries.push({
        cardId: inst.id,
        cardKind: 'instant',
        cardName: inst.name,
        rarityId: inst.rarityId,
        abilities: inst.abilities,
        powerScore: metrics.powerScore,
        costTotal: metrics.costTotal,
        efficiencyScore: eff,
      });
    }
  }

  if (settings.featureToggles.equipment) {
    for (const eq of equipment) {
      if (!eq.usableAsTcgCard) continue;
      const metrics = computeEquipmentPowerScore(eq, settings);
      const eff = Math.round((metrics.powerScore / Math.max(1, metrics.costTotal)) * 10) / 10;
      rawEntries.push({
        cardId: eq.id,
        cardKind: 'equipment',
        cardName: eq.name,
        rarityId: eq.rarityId,
        abilities: eq.abilities,
        powerScore: metrics.powerScore,
        costTotal: metrics.costTotal,
        efficiencyScore: eff,
      });
    }
  }

  if (settings.featureToggles.instants !== false) {
    for (const inst of instants) {
      const metrics = computeInstantPowerScore(inst);
      const eff = Math.round((metrics.powerScore / Math.max(1, metrics.costTotal)) * 10) / 10;
      rawEntries.push({
        cardId: inst.id,
        cardKind: 'instant',
        cardName: inst.name,
        rarityId: inst.rarityId,
        abilities: inst.abilities,
        powerScore: metrics.powerScore,
        costTotal: metrics.costTotal,
        efficiencyScore: eff,
      });
    }
  }

  if (rawEntries.length === 0) {
    return {
      rosterMean: 0,
      rosterStdDev: 0,
      overpoweredCount: 0,
      strongCount: 0,
      cards: [],
    };
  }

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
    const arr = rarityBuckets.get(e.rarityId) ?? [];
    arr.push(e.powerScore);
    rarityBuckets.set(e.rarityId, arr);
  }
  const rarityMeans = new Map<string, number>();
  for (const [rId, vals] of rarityBuckets.entries()) {
    rarityMeans.set(rId, vals.reduce((a, b) => a + b, 0) / vals.length);
  }

  const lowestRarityId = settings.rarities[0]?.id;

  const reports: CardBalanceReport[] = rawEntries.map((entry) => {
    const rarDef = settings.rarities.find((r) => r.id === entry.rarityId);
    const rarityMean = rarityMeans.get(entry.rarityId) ?? rosterMean;
    const ratioToRoster = Math.round((entry.powerScore / Math.max(1, rosterMean)) * 100) / 100;
    const ratioToRarity = Math.round((entry.powerScore / Math.max(1, rarityMean)) * 100) / 100;
    const zScore = rosterStdDev > 0 ? (entry.powerScore - rosterMean) / rosterStdDev : 0;
    const isSelfSacrifice = hasSelfSacrificeMechanic(entry.abilities);

    const warnings: string[] = [];

    if (!isSelfSacrifice) {
      if (rawEntries.length >= 2 && (ratioToRoster >= 1.45 || zScore >= 1.25)) {
        warnings.push(
          `Power (${entry.powerScore}) is ${Math.round((ratioToRoster - 1) * 100)}% above roster average (${Math.round(rosterMean)}).`
        );
      }
      if (
        (rarityBuckets.get(entry.rarityId)?.length ?? 0) >= 2 &&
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
      if (entry.rarityId === lowestRarityId && ratioToRoster >= 1.25 && rawEntries.length >= 3) {
        warnings.push(
          `${rarDef?.name ?? 'Lowest-tier'} rarity card exceeds average power — players will pull this commonly.`
        );
      }
      if (entry.abilities.some((a) => a.effects.some((ef) => ef.type === 'destroy' && ef.target === 'all_enemies'))) {
        warnings.push('Contains a full enemy board-wipe ("Destroy All Enemies") ability.');
      }
    }

    let status: CardBalanceStatus = 'balanced';
    if (isSelfSacrifice) {
      status = rawEntries.length >= 3 && ratioToRoster <= 0.65 ? 'underpowered' : 'balanced';
    } else if (warnings.length >= 2 || zScore >= 1.35 || ratioToRoster >= 1.5) {
      status = 'overpowered';
    } else if (warnings.length === 1 || ratioToRoster >= 1.22) {
      status = 'strong';
    } else if (rawEntries.length >= 3 && ratioToRoster <= 0.65) {
      status = 'underpowered';
    }

    return {
      cardId: entry.cardId,
      cardKind: entry.cardKind,
      cardName: entry.cardName,
      rarityId: entry.rarityId,
      rarityName: rarDef?.name ?? 'Unassigned',
      rarityColor: rarDef?.color ?? '#94a3b8',
      powerScore: entry.powerScore,
      costTotal: entry.costTotal,
      efficiencyScore: entry.efficiencyScore,
      ratioToRoster,
      ratioToRarity,
      status,
      isSelfSacrifice,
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
