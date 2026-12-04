import type {
  AbilityDef,
  AbilityVisualEffect,
  Battler2DConfig,
  CardKind,
  CharacterCard,
  EcosystemCharacter,
  EcosystemRewardConfig,
  ImageRef,
  LevelingConfig,
  TournamentDef,
  WorldBossDef,
  WorldData,
  WorldSettings,
} from '../types';
import { makeId } from '../utils/id';
import { findStatIdByRole } from './abilityEngine';
import { addEntryToCollectionList, getActiveProfile, syncActiveProfileSnapshot } from './profileEconomy';

export function resolveSpeedStatId(settings: WorldSettings): string {
  const byRole = findStatIdByRole(settings.stats, 'speed');
  if (byRole) return byRole;
  const byName = settings.stats.find((s) =>
    /speed|spd|dex|dexterity|agility|agi/i.test(`${s.name} ${s.shortLabel}`)
  );
  return byName?.id ?? 'stat_spd';
}

export interface CombatantSummary {
  id: string;
  name: string;
  hp: number;
  maxHp: number;
  atk: number;
  def: number;
  spd: number;
  elementId?: string;
  abilities?: AbilityDef[];
}

export interface EcosystemBattleUnitSnapshot {
  id: string;
  name: string;
  image?: ImageRef;
  battler2D?: Battler2DConfig;
  isBoss?: boolean;
  level?: number;
  teamId: string;
  teamName: string;
  teamColor: string;
  hp: number;
  maxHp: number;
  atk: number;
  def: number;
  spd: number;
}

export interface EcosystemBattleStep {
  round: number;
  attackerId: string;
  targetId: string;
  damage: number;
  isKill: boolean;
  isCrit?: boolean;
  abilityName?: string;
  visualEffect?: AbilityVisualEffect;
  caption: string;
  hpByUnitId: Record<string, number>;
}

export function getXpForNextLevel(level: number, config: LevelingConfig): number {
  const safeLevel = Math.max(1, level);
  return Math.max(10, Math.round(config.baseXpToNext * Math.pow(config.xpGrowthMultiplier, safeLevel - 1)));
}

export function awardCharacterXp(
  char: EcosystemCharacter,
  xpGain: number,
  config: LevelingConfig
): { nextLevel: number; nextXp: number; leveledUp: boolean; levelsGained: number } {
  let level = Math.max(1, char.level || 1);
  let xp = Math.max(0, (char.xp || 0) + Math.max(0, xpGain));
  let levelsGained = 0;

  while (level < config.maxLevel) {
    const needed = getXpForNextLevel(level, config);
    if (xp < needed) break;
    xp -= needed;
    level += 1;
    levelsGained += 1;
  }

  if (level >= config.maxLevel) {
    xp = Math.min(xp, getXpForNextLevel(level, config));
  }

  return {
    nextLevel: level,
    nextXp: xp,
    leveledUp: levelsGained > 0,
    levelsGained,
  };
}

export function getEcosystemCharacterDisplayName(
  ecoChar: EcosystemCharacter,
  world: WorldData
): string {
  if (ecoChar.customNameOverride?.trim()) return ecoChar.customNameOverride;
  const card = world.studio.cards.find((c) => c.id === ecoChar.cardId);
  return card?.name ?? 'Unknown Character';
}

export interface EcosystemStatBreakdownEntry {
  label: string;
  category: 'base' | 'level' | 'trait' | 'faction_role' | 'pet' | 'equipment' | 'reward';
  delta: number;
}

export interface EcosystemStatBreakdown {
  total: number;
  sources: EcosystemStatBreakdownEntry[];
}

export function getEcosystemStatBreakdown(
  ecoChar: EcosystemCharacter,
  world: WorldData
): Record<string, EcosystemStatBreakdown> {
  const card = world.studio.cards.find((c) => c.id === ecoChar.cardId);
  const breakdown: Record<string, EcosystemStatBreakdown> = {};

  const pushSource = (statId: string, entry: EcosystemStatBreakdownEntry) => {
    if (!breakdown[statId]) {
      breakdown[statId] = { total: 0, sources: [] };
    }
    if (entry.delta !== 0 || entry.category === 'base') {
      breakdown[statId].sources.push(entry);
    }
    breakdown[statId].total += entry.delta;
  };

  for (const s of world.settings.stats) {
    const baseVal = card?.stats[s.id] ?? s.defaultValue;
    pushSource(s.id, {
      label: card ? `Base (${card.name})` : 'Base Stat',
      category: 'base',
      delta: baseVal,
    });
  }

  // Leveling growth
  if (world.settings.featureToggles.ecosystemLevels && (ecoChar.level ?? 1) > 1) {
    const cfg = world.settings.levelingConfig;
    const levelsAboveOne = Math.max(0, (ecoChar.level ?? 1) - 1);
    const pctMult = 1 + (levelsAboveOne * (cfg?.statGrowthPctPerLevel ?? 8)) / 100;
    for (const s of world.settings.stats) {
      const baseVal = breakdown[s.id]?.total ?? s.defaultValue;
      const scaled = Math.round(baseVal * pctMult + (cfg?.flatGrowthPerLevel?.[s.id] ?? 0) * levelsAboveOne);
      const levelDelta = scaled - baseVal;
      if (levelDelta !== 0) {
        pushSource(s.id, {
          label: `Level ${ecoChar.level}`,
          category: 'level',
          delta: levelDelta,
        });
      }
    }
  }

  // Personality Trait modifiers (bonuses & penalties)
  if (world.settings.featureToggles.personalityTraits && card) {
    for (const trId of card.traitIds) {
      const trait = world.settings.traits.find((tr) => tr.id === trId);
      if (!trait?.statModifiers) continue;
      for (const [statId, delta] of Object.entries(trait.statModifiers)) {
        if (!breakdown[statId] || delta === 0) continue;
        pushSource(statId, {
          label: `Trait: ${trait.name}`,
          category: 'trait',
          delta,
        });
      }
    }
  }

  // Faction Role Hierarchy bonuses
  if (world.settings.featureToggles.ecosystemFactions && ecoChar.factionId) {
    const faction = world.ecosystem.factions.find((f) => f.id === ecoChar.factionId);
    const roleId = faction?.memberRoles?.[ecoChar.id];
    const role = roleId ? faction?.roles?.find((r) => r.id === roleId) : undefined;
    if (role) {
      for (const [statId, delta] of Object.entries(role.statBonuses)) {
        if (!breakdown[statId] || delta === 0) continue;
        pushSource(statId, {
          label: `${faction?.name ?? 'Faction'} Role: ${role.name}`,
          category: 'faction_role',
          delta,
        });
      }
    }
  }

  // Owned Pets
  if (world.settings.featureToggles.pets) {
    for (const petInst of ecoChar.ownedPets) {
      const petDef = world.studio.pets.find((p) => p.id === petInst.petDefId);
      if (!petDef) continue;
      const bondMult = 1 + Math.max(0, petInst.bondLevel - 1) * 0.1;
      for (const [statId, val] of Object.entries(petDef.ecosystemStatBonuses)) {
        if (!breakdown[statId]) continue;
        const petDelta = Math.round(val * bondMult);
        if (petDelta !== 0) {
          pushSource(statId, {
            label: `Companion: ${petInst.nickname || petDef.name} (Bond ${petInst.bondLevel})`,
            category: 'pet',
            delta: petDelta,
          });
        }
      }
    }
  }

  // Equipped Equipment
  if (world.settings.featureToggles.equipment) {
    for (const eqInst of ecoChar.ownedEquipment) {
      if (!eqInst.equippedSlotId) continue;
      const eqDef = world.studio.equipment.find((e) => e.id === eqInst.equipmentDefId);
      if (!eqDef) continue;
      for (const [statId, val] of Object.entries(eqDef.statBonuses)) {
        if (!breakdown[statId] || val === 0) continue;
        pushSource(statId, {
          label: `Gear: ${eqInst.customName || eqDef.name}`,
          category: 'equipment',
          delta: val,
        });
      }
    }
  }

  // Permanent Ecosystem Combat Reward boosts
  if (ecoChar.bonusStats) {
    for (const [statId, val] of Object.entries(ecoChar.bonusStats)) {
      if (!breakdown[statId] || val === 0) continue;
      pushSource(statId, {
        label: 'Combat Reward Boosts',
        category: 'reward',
        delta: val,
      });
    }
  }

  return breakdown;
}

export function getEffectiveEcosystemStats(
  ecoChar: EcosystemCharacter,
  world: WorldData
): Record<string, number> {
  const bd = getEcosystemStatBreakdown(ecoChar, world);
  const stats: Record<string, number> = {};
  for (const s of world.settings.stats) {
    const minVal = s.battleRole === 'health' ? 1 : 0;
    stats[s.id] = Math.max(minVal, bd[s.id]?.total ?? s.defaultValue);
  }
  return stats;
}

export function collectEcosystemUnitAbilities(
  ecoChar: EcosystemCharacter,
  world: WorldData
): AbilityDef[] {
  const out: AbilityDef[] = [];
  const card = world.studio.cards.find((c) => c.id === ecoChar.cardId);
  if (card) {
    out.push(...card.abilities);
    if (world.settings.featureToggles.classes && card.classId) {
      const cls = world.settings.classes.find((c) => c.id === card.classId);
      if (cls?.abilities) {
        for (const cab of cls.abilities) {
          if (!out.some((a) => a.id === cab.id)) out.push(cab);
        }
      }
    }
    if (world.settings.featureToggles.races && card.raceId) {
      const race = world.settings.races.find((r) => r.id === card.raceId);
      if (race?.abilities) {
        for (const rab of race.abilities) {
          if (!out.some((a) => a.id === rab.id)) out.push(rab);
        }
      }
    }
    if (world.settings.featureToggles.personalityTraits) {
      for (const trId of card.traitIds) {
        const tr = world.settings.traits.find((x) => x.id === trId);
        if (tr?.abilities) out.push(...tr.abilities);
      }
    }
  }
  if (world.settings.featureToggles.equipment) {
    for (const eq of ecoChar.ownedEquipment) {
      const def = world.studio.equipment.find((e) => e.id === eq.equipmentDefId);
      if (def?.abilities) out.push(...def.abilities);
    }
  }
  if (world.settings.featureToggles.pets) {
    for (const pet of ecoChar.ownedPets) {
      const def = world.studio.pets.find((p) => p.id === pet.petDefId);
      if (def?.abilities) out.push(...def.abilities);
    }
  }
  if (world.settings.featureToggles.ecosystemFactions && ecoChar.factionId) {
    const faction = world.ecosystem.factions.find((f) => f.id === ecoChar.factionId);
    const roleId = faction?.memberRoles?.[ecoChar.id];
    const role = roleId ? faction?.roles?.find((r) => r.id === roleId) : undefined;
    if (role?.abilities) out.push(...role.abilities);
  }
  return out;
}

function pickAttackAbilityVisualFx(
  attacker: CombatantSummary,
  world: WorldData,
  rng: () => number
): { abilityName?: string; visualEffect?: AbilityVisualEffect } {
  if (!world.settings.featureToggles.abilityVisualEffects) return {};
  const list = (attacker.abilities ?? []).filter(
    (a) => a.visualEffect && a.visualEffect.kind !== 'none'
  );
  if (list.length === 0 || rng() > 0.65) return {};
  const chosen = list[Math.floor(rng() * list.length)];
  return { abilityName: chosen.name, visualEffect: chosen.visualEffect };
}

function toCombatant(ecoChar: EcosystemCharacter, world: WorldData): CombatantSummary {
  const stats = getEffectiveEcosystemStats(ecoChar, world);
  const card = world.studio.cards.find((c) => c.id === ecoChar.cardId);
  const hpId = findStatIdByRole(world.settings.stats, 'health') ?? 'stat_hp';
  const atkId = findStatIdByRole(world.settings.stats, 'attack') ?? 'stat_atk';
  const defId = findStatIdByRole(world.settings.stats, 'defense') ?? 'stat_def';
  const spdId = resolveSpeedStatId(world.settings);

  const hp = Math.max(5, stats[hpId] ?? 20);
  return {
    id: ecoChar.id,
    name: getEcosystemCharacterDisplayName(ecoChar, world),
    hp,
    maxHp: hp,
    atk: Math.max(1, stats[atkId] ?? 5),
    def: Math.max(0, stats[defId] ?? 2),
    spd: Math.max(1, stats[spdId] ?? 5),
    elementId: card?.elementId,
    abilities: collectEcosystemUnitAbilities(ecoChar, world),
  };
}

function calcDamage(
  attacker: CombatantSummary,
  defender: CombatantSummary,
  world: WorldData,
  rng: () => number
): number {
  let mult = 1;
  if (
    world.settings.featureToggles.elements &&
    world.settings.featureToggles.elementAdvantage &&
    attacker.elementId &&
    defender.elementId
  ) {
    mult = world.settings.elementAdvantageMatrix[attacker.elementId]?.[defender.elementId] ?? 1;
  }
  const variance = 0.85 + rng() * 0.3;
  const raw = Math.round(attacker.atk * mult * variance) - Math.floor(defender.def * 0.4);
  return Math.max(1, raw);
}

function snapshotHpMap(list: CombatantSummary[]): Record<string, number> {
  const map: Record<string, number> = {};
  for (const item of list) map[item.id] = item.hp;
  return map;
}

export interface DuelResult {
  winnerId: string;
  loserId: string;
  casualtyId?: string;
  log: string[];
  initialUnits: EcosystemBattleUnitSnapshot[];
  steps: EcosystemBattleStep[];
}

export function simulateEcosystemDuel(
  charA: EcosystemCharacter,
  charB: EcosystemCharacter,
  world: WorldData,
  permadeath: boolean,
  rng: () => number = Math.random
): DuelResult {
  const a = toCombatant(charA, world);
  const b = toCombatant(charB, world);
  const cardA = world.studio.cards.find((c) => c.id === charA.cardId);
  const cardB = world.studio.cards.find((c) => c.id === charB.cardId);
  const allUnits = [a, b];

  const initialUnits: EcosystemBattleUnitSnapshot[] = [
    {
      id: a.id,
      name: a.name,
      image: charA.customImageOverride ?? cardA?.image,
      battler2D: cardA?.battler2D,
      level: charA.level ?? 1,
      teamId: a.id,
      teamName: a.name,
      teamColor: '#38bdf8',
      hp: a.hp,
      maxHp: a.maxHp,
      atk: a.atk,
      def: a.def,
      spd: a.spd,
    },
    {
      id: b.id,
      name: b.name,
      image: charB.customImageOverride ?? cardB?.image,
      battler2D: cardB?.battler2D,
      level: charB.level ?? 1,
      teamId: b.id,
      teamName: b.name,
      teamColor: '#f43f5e',
      hp: b.hp,
      maxHp: b.maxHp,
      atk: b.atk,
      def: b.def,
      spd: b.spd,
    },
  ];

  const steps: EcosystemBattleStep[] = [];
  const log: string[] = [`${a.name} (HP ${a.hp}, ATK ${a.atk}) vs ${b.name} (HP ${b.hp}, ATK ${b.atk})`];

  const order = a.spd >= b.spd ? [a, b] : [b, a];
  for (let round = 1; round <= 20; round++) {
    for (const attacker of order) {
      if (a.hp <= 0 || b.hp <= 0) break;
      const defender = attacker.id === a.id ? b : a;
      const fx = pickAttackAbilityVisualFx(attacker, world, rng);
      const dmg = calcDamage(attacker, defender, world, rng);
      defender.hp = Math.max(0, defender.hp - dmg);
      const isKill = defender.hp === 0;
      const moveLabel = fx.abilityName ? `[${fx.abilityName}] ` : '';
      const caption = isKill
        ? `${attacker.name} defeats ${defender.name} with ${moveLabel}for ${dmg} damage!`
        : `${attacker.name} strikes ${defender.name} ${moveLabel ? `using ${moveLabel}` : ''}for ${dmg} damage!`;
      log.push(`Round ${round}: ${caption} (${defender.hp}/${defender.maxHp} HP left).`);
      steps.push({
        round,
        attackerId: attacker.id,
        targetId: defender.id,
        damage: dmg,
        isKill,
        abilityName: fx.abilityName,
        visualEffect: fx.visualEffect,
        caption,
        hpByUnitId: snapshotHpMap(allUnits),
      });
    }
    if (a.hp <= 0 || b.hp <= 0) break;
  }

  const winner = a.hp >= b.hp ? a : b;
  const loser = winner.id === a.id ? b : a;
  let casualtyId: string | undefined;

  if (permadeath && world.settings.featureToggles.ecosystemPermadeath && loser.hp <= 0 && rng() < 0.65) {
    casualtyId = loser.id;
    log.push(`FATAL BLOW: ${loser.name} fell in combat against ${winner.name}!`);
  } else {
    log.push(`Victory: ${winner.name} defeated ${loser.name}!`);
  }

  return { winnerId: winner.id, loserId: loser.id, casualtyId, log, initialUnits, steps };
}

export interface BossRaidResult {
  victory: boolean;
  bossRemainingHp: number;
  casualtyIds: string[];
  log: string[];
  initialUnits: EcosystemBattleUnitSnapshot[];
  steps: EcosystemBattleStep[];
}

export function simulateBossRaid(
  party: EcosystemCharacter[],
  boss: WorldBossDef,
  world: WorldData,
  rng: () => number = Math.random
): BossRaidResult {
  const hpId = findStatIdByRole(world.settings.stats, 'health') ?? 'stat_hp';
  const atkId = findStatIdByRole(world.settings.stats, 'attack') ?? 'stat_atk';
  const defId = findStatIdByRole(world.settings.stats, 'defense') ?? 'stat_def';
  const spdId = resolveSpeedStatId(world.settings);

  const bossCombatant: CombatantSummary = {
    id: boss.id,
    name: boss.name,
    hp: Math.max(10, boss.stats[hpId] ?? 80),
    maxHp: Math.max(10, boss.stats[hpId] ?? 80),
    atk: Math.max(2, boss.stats[atkId] ?? 10),
    def: Math.max(0, boss.stats[defId] ?? 3),
    spd: Math.max(1, boss.stats[spdId] ?? 6),
    elementId: boss.elementId,
    abilities: boss.abilities,
  };

  const raiders = party.map((c) => toCombatant(c, world));
  const allUnits = [bossCombatant, ...raiders];

  const initialUnits: EcosystemBattleUnitSnapshot[] = [
    {
      id: boss.id,
      name: boss.name,
      image: boss.image,
      isBoss: true,
      teamId: 'boss',
      teamName: 'World Boss',
      teamColor: '#f43f5e',
      hp: bossCombatant.hp,
      maxHp: bossCombatant.maxHp,
      atk: bossCombatant.atk,
      def: bossCombatant.def,
      spd: bossCombatant.spd,
    },
    ...party.map((ch, i) => {
      const card = world.studio.cards.find((c) => c.id === ch.cardId);
      const comb = raiders[i];
      return {
        id: ch.id,
        name: comb.name,
        image: ch.customImageOverride ?? card?.image,
        battler2D: card?.battler2D,
        isBoss: false,
        level: ch.level ?? 1,
        teamId: 'party',
        teamName: 'Raid Party',
        teamColor: '#10b981',
        hp: comb.hp,
        maxHp: comb.maxHp,
        atk: comb.atk,
        def: comb.def,
        spd: comb.spd,
      };
    }),
  ];

  const steps: EcosystemBattleStep[] = [];
  const log: string[] = [
    `Boss Raid begins against ${boss.name} (HP ${bossCombatant.hp}, ATK ${bossCombatant.atk}) with ${raiders.length} challenger(s)!`,
  ];

  const turnOrder = [...allUnits].sort((a, b) => b.spd - a.spd);

  for (let round = 1; round <= 25; round++) {
    const aliveRaiders = raiders.filter((r) => r.hp > 0);
    if (aliveRaiders.length === 0 || bossCombatant.hp <= 0) break;

    for (const actor of turnOrder) {
      if (actor.hp <= 0 || bossCombatant.hp <= 0) continue;

      if (actor.id === bossCombatant.id) {
        const targets = raiders.filter((r) => r.hp > 0);
        if (targets.length === 0) break;
        const target = targets[Math.floor(rng() * targets.length)];
        const fx = pickAttackAbilityVisualFx(bossCombatant, world, rng);
        const bossDmg = calcDamage(bossCombatant, target, world, rng);
        target.hp = Math.max(0, target.hp - bossDmg);
        const bossCaption = fx.abilityName
          ? `${bossCombatant.name} unleashes [${fx.abilityName}] on ${target.name} for ${bossDmg} damage!`
          : `${bossCombatant.name} unleashes fury on ${target.name} for ${bossDmg} damage!`;
        log.push(`Round ${round}: ${bossCaption} (${target.hp}/${target.maxHp} HP).`);
        steps.push({
          round,
          attackerId: bossCombatant.id,
          targetId: target.id,
          damage: bossDmg,
          isKill: target.hp === 0,
          abilityName: fx.abilityName,
          visualEffect: fx.visualEffect,
          caption: bossCaption,
          hpByUnitId: snapshotHpMap(allUnits),
        });
      } else {
        const fx = pickAttackAbilityVisualFx(actor, world, rng);
        const dmg = calcDamage(actor, bossCombatant, world, rng);
        bossCombatant.hp = Math.max(0, bossCombatant.hp - dmg);
        const caption = fx.abilityName
          ? `${actor.name} casts [${fx.abilityName}] at ${bossCombatant.name} for ${dmg} damage!`
          : `${actor.name} strikes ${bossCombatant.name} for ${dmg} damage!`;
        log.push(`Round ${round}: ${caption} (${bossCombatant.hp}/${bossCombatant.maxHp} HP).`);
        steps.push({
          round,
          attackerId: actor.id,
          targetId: bossCombatant.id,
          damage: dmg,
          isKill: bossCombatant.hp === 0,
          abilityName: fx.abilityName,
          visualEffect: fx.visualEffect,
          caption,
          hpByUnitId: snapshotHpMap(allUnits),
        });
      }
    }
  }

  const victory = bossCombatant.hp <= 0;
  const casualtyIds: string[] = [];
  if (boss.permadeathEnabled && world.settings.featureToggles.ecosystemPermadeath) {
    for (const r of raiders) {
      if (r.hp <= 0) {
        casualtyIds.push(r.id);
        log.push(`${r.name} perished fighting ${boss.name}!`);
      }
    }
  }

  if (victory) {
    log.push(`TRIUMPH: ${boss.name} was vanquished!`);
  } else {
    log.push(`DEFEAT: ${boss.name} drove the party back with ${bossCombatant.hp} HP remaining.`);
  }

  return {
    victory,
    bossRemainingHp: bossCombatant.hp,
    casualtyIds,
    log,
    initialUnits,
    steps,
  };
}

export interface FreeBattleEntry {
  char: EcosystemCharacter;
  teamId: string;
  teamName: string;
  teamColor: string;
}

export interface FreeBattleResult {
  mode: 'teams' | 'ffa';
  winnerTeamId?: string;
  winnerCharacterId?: string;
  winnerLabel: string;
  casualtyIds: string[];
  participantOutcome: Record<string, 'win' | 'loss'>;
  log: string[];
  initialUnits: EcosystemBattleUnitSnapshot[];
  steps: EcosystemBattleStep[];
}

export function simulateFreeBattle(
  mode: 'teams' | 'ffa',
  entries: FreeBattleEntry[],
  world: WorldData,
  permadeath: boolean,
  rng: () => number = Math.random
): FreeBattleResult {
  const combatants = entries.map((e) => ({
    entry: e,
    comb: toCombatant(e.char, world),
  }));

  const initialUnits: EcosystemBattleUnitSnapshot[] = combatants.map(({ entry, comb }) => {
    const card = world.studio.cards.find((c) => c.id === entry.char.cardId);
    return {
      id: entry.char.id,
      name: comb.name,
      image: entry.char.customImageOverride ?? card?.image,
      battler2D: card?.battler2D,
      level: entry.char.level ?? 1,
      teamId: mode === 'ffa' ? entry.char.id : entry.teamId,
      teamName: mode === 'ffa' ? comb.name : entry.teamName,
      teamColor: entry.teamColor,
      hp: comb.hp,
      maxHp: comb.maxHp,
      atk: comb.atk,
      def: comb.def,
      spd: comb.spd,
    };
  });

  const allCombList = combatants.map((c) => c.comb);
  const steps: EcosystemBattleStep[] = [];
  const log: string[] = [
    mode === 'ffa'
      ? `Free-For-All Battle Royale begins with ${combatants.length} fighters!`
      : `Team Battle begins with ${combatants.length} fighters!`,
  ];

  // Turn order by speed descending
  const turnOrder = [...combatants].sort((a, b) => b.comb.spd - a.comb.spd);

  const countRemainingTeams = () => {
    const aliveTeams = new Set<string>();
    for (const item of combatants) {
      if (item.comb.hp > 0) {
        aliveTeams.add(mode === 'ffa' ? item.entry.char.id : item.entry.teamId);
      }
    }
    return aliveTeams;
  };

  for (let round = 1; round <= 30; round++) {
    if (countRemainingTeams().size <= 1) break;

    for (const actor of turnOrder) {
      if (actor.comb.hp <= 0) continue;
      const actorTeam = mode === 'ffa' ? actor.entry.char.id : actor.entry.teamId;
      const validTargets = combatants.filter((t) => {
        if (t.comb.hp <= 0) return false;
        const targetTeam = mode === 'ffa' ? t.entry.char.id : t.entry.teamId;
        return targetTeam !== actorTeam;
      });
      if (validTargets.length === 0) break;

      const target = validTargets[Math.floor(rng() * validTargets.length)];
      const fx = pickAttackAbilityVisualFx(actor.comb, world, rng);
      const dmg = calcDamage(actor.comb, target.comb, world, rng);
      target.comb.hp = Math.max(0, target.comb.hp - dmg);
      const isKill = target.comb.hp === 0;
      const moveNote = fx.abilityName ? `[${fx.abilityName}] ` : '';
      const caption = isKill
        ? `${actor.comb.name} knocks out ${target.comb.name} with ${moveNote}for ${dmg} damage!`
        : `${actor.comb.name} strikes ${target.comb.name} ${moveNote}for ${dmg} damage!`;

      log.push(`Round ${round}: ${caption}`);
      steps.push({
        round,
        attackerId: actor.comb.id,
        targetId: target.comb.id,
        damage: dmg,
        isKill,
        abilityName: fx.abilityName,
        visualEffect: fx.visualEffect,
        caption,
        hpByUnitId: snapshotHpMap(allCombList),
      });
    }
  }

  const remainingTeams = Array.from(countRemainingTeams());
  let winnerTeamId: string | undefined;
  let winnerCharacterId: string | undefined;
  let winnerLabel = 'Draw';

  if (remainingTeams.length === 1) {
    winnerTeamId = remainingTeams[0];
    if (mode === 'ffa') {
      winnerCharacterId = winnerTeamId;
      const winComb = combatants.find((c) => c.entry.char.id === winnerCharacterId);
      winnerLabel = winComb ? `${winComb.comb.name} Wins the Battle Royale!` : 'Battle Royale Champion';
    } else {
      const winEntry = combatants.find((c) => c.entry.teamId === winnerTeamId);
      winnerLabel = winEntry ? `${winEntry.entry.teamName} Triumphs!` : 'Team Victory';
    }
  } else {
    // Tie-breaker by highest total remaining HP
    const hpByTeam = new Map<string, number>();
    for (const c of combatants) {
      const tId = mode === 'ffa' ? c.entry.char.id : c.entry.teamId;
      hpByTeam.set(tId, (hpByTeam.get(tId) ?? 0) + c.comb.hp);
    }
    const sorted = Array.from(hpByTeam.entries()).sort((a, b) => b[1] - a[1]);
    if (sorted.length > 0 && sorted[0][1] > (sorted[1]?.[1] ?? -1)) {
      winnerTeamId = sorted[0][0];
      if (mode === 'ffa') {
        winnerCharacterId = winnerTeamId;
        winnerLabel = `${combatants.find((c) => c.entry.char.id === winnerCharacterId)?.comb.name ?? 'Champion'} Wins by Decision!`;
      } else {
        winnerLabel = `${combatants.find((c) => c.entry.teamId === winnerTeamId)?.entry.teamName ?? 'Team'} Wins by Decision!`;
      }
    }
  }

  const participantOutcome: Record<string, 'win' | 'loss'> = {};
  const casualtyIds: string[] = [];

  for (const { entry, comb } of combatants) {
    const tId = mode === 'ffa' ? entry.char.id : entry.teamId;
    participantOutcome[entry.char.id] = winnerTeamId && tId === winnerTeamId ? 'win' : 'loss';
    if (permadeath && world.settings.featureToggles.ecosystemPermadeath && comb.hp <= 0) {
      casualtyIds.push(entry.char.id);
      log.push(`CASUALTY: ${comb.name} fell in Free Battle.`);
    }
  }

  log.push(winnerLabel);

  return {
    mode,
    winnerTeamId,
    winnerCharacterId,
    winnerLabel,
    casualtyIds,
    participantOutcome,
    log,
    initialUnits,
    steps,
  };
}

export interface FactionWarResult {
  winnerSide: 'A' | 'B' | 'draw';
  casualtyIds: string[];
  log: string[];
  initialUnits: EcosystemBattleUnitSnapshot[];
  steps: EcosystemBattleStep[];
}

export function simulateFactionWarClash(
  sideA: EcosystemCharacter[],
  sideB: EcosystemCharacter[],
  sideAName: string,
  sideBName: string,
  world: WorldData,
  permadeath: boolean,
  rng: () => number = Math.random
): FactionWarResult {
  const teamA = sideA.map((c) => ({ ch: c, side: 'A' as const, comb: toCombatant(c, world) }));
  const teamB = sideB.map((c) => ({ ch: c, side: 'B' as const, comb: toCombatant(c, world) }));
  const allComb = [...teamA, ...teamB].map((u) => u.comb);

  const initialUnits: EcosystemBattleUnitSnapshot[] = [...teamA, ...teamB].map((item) => {
    const card = world.studio.cards.find((c) => c.id === item.ch.cardId);
    return {
      id: item.ch.id,
      name: item.comb.name,
      image: item.ch.customImageOverride ?? card?.image,
      battler2D: card?.battler2D,
      level: item.ch.level ?? 1,
      teamId: item.side === 'A' ? 'side_a' : 'side_b',
      teamName: item.side === 'A' ? sideAName : sideBName,
      teamColor: item.side === 'A' ? '#38bdf8' : '#f43f5e',
      hp: item.comb.hp,
      maxHp: item.comb.maxHp,
      atk: item.comb.atk,
      def: item.comb.def,
      spd: item.comb.spd,
    };
  });

  const allFighters = [...teamA, ...teamB].sort((a, b) => b.comb.spd - a.comb.spd);
  const steps: EcosystemBattleStep[] = [];
  const log: string[] = [`${sideAName} (${teamA.length}) clashes with ${sideBName} (${teamB.length})!`];

  for (let round = 1; round <= 25; round++) {
    const aliveA = teamA.filter((u) => u.comb.hp > 0);
    const aliveB = teamB.filter((u) => u.comb.hp > 0);
    if (aliveA.length === 0 || aliveB.length === 0) break;

    for (const actor of allFighters) {
      if (actor.comb.hp <= 0) continue;
      const targets = (actor.side === 'A' ? teamB : teamA).filter((t) => t.comb.hp > 0);
      if (targets.length === 0) break;
      const target = targets[Math.floor(rng() * targets.length)];
      const fx = pickAttackAbilityVisualFx(actor.comb, world, rng);
      const dmg = calcDamage(actor.comb, target.comb, world, rng);
      target.comb.hp = Math.max(0, target.comb.hp - dmg);
      const isKill = target.comb.hp === 0;
      const sName = actor.side === 'A' ? sideAName : sideBName;
      const moveNote = fx.abilityName ? `[${fx.abilityName}] ` : '';
      const caption = isKill
        ? `${actor.comb.name} (${sName}) strikes down ${target.comb.name} with ${moveNote}for ${dmg} damage!`
        : `${actor.comb.name} (${sName}) hits ${target.comb.name} ${moveNote}for ${dmg} damage!`;
      log.push(`R${round}: ${caption}`);
      steps.push({
        round,
        attackerId: actor.comb.id,
        targetId: target.comb.id,
        damage: dmg,
        isKill,
        abilityName: fx.abilityName,
        visualEffect: fx.visualEffect,
        caption,
        hpByUnitId: snapshotHpMap(allComb),
      });
    }
  }

  const leftA = teamA.filter((u) => u.comb.hp > 0).length;
  const leftB = teamB.filter((u) => u.comb.hp > 0).length;
  const winnerSide: 'A' | 'B' | 'draw' = leftA > leftB ? 'A' : leftB > leftA ? 'B' : 'draw';

  const casualtyIds: string[] = [];
  if (permadeath && world.settings.featureToggles.ecosystemPermadeath) {
    for (const u of [...teamA, ...teamB]) {
      if (u.comb.hp <= 0) {
        casualtyIds.push(u.comb.id);
        log.push(`CASUALTY: ${u.comb.name} fell in the war.`);
      }
    }
  }

  log.push(
    winnerSide === 'draw'
      ? 'Both sides fought to a bloody stalemate.'
      : `Victory belongs to ${winnerSide === 'A' ? sideAName : sideBName}!`
  );

  return { winnerSide, casualtyIds, log, initialUnits, steps };
}

export interface LeagueStandingRow {
  entryId: string;
  name: string;
  color: string;
  played: number;
  wins: number;
  draws: number;
  losses: number;
  points: number;
  winPct: number;
}

export function computeLeagueStandings(
  tourn: TournamentDef,
  world: WorldData
): LeagueStandingRow[] {
  const ptsWin = tourn.leaguePointsWin ?? 3;
  const ptsDraw = tourn.leaguePointsDraw ?? 1;
  const ptsLoss = tourn.leaguePointsLoss ?? 0;
  const rows = new Map<string, LeagueStandingRow>();

  if (tourn.leagueEntryMode === 'teams' && tourn.leagueTeams && tourn.leagueTeams.length > 0) {
    for (const tm of tourn.leagueTeams) {
      rows.set(tm.id, {
        entryId: tm.id,
        name: tm.name,
        color: tm.color,
        played: 0,
        wins: 0,
        draws: 0,
        losses: 0,
        points: 0,
        winPct: 0,
      });
    }
  } else {
    for (const charId of tourn.participantIds) {
      const ch = world.ecosystem.characters.find((c) => c.id === charId);
      const fac = ch?.factionId ? world.ecosystem.factions.find((f) => f.id === ch.factionId) : undefined;
      rows.set(charId, {
        entryId: charId,
        name: ch ? getEcosystemCharacterDisplayName(ch, world) : 'Unknown',
        color: fac?.color ?? '#38bdf8',
        played: 0,
        wins: 0,
        draws: 0,
        losses: 0,
        points: 0,
        winPct: 0,
      });
    }
  }

  for (const fx of tourn.leagueFixtures ?? []) {
    if (!fx.winnerEntryId && !fx.isDraw) continue;
    const rowA = rows.get(fx.entryAId);
    const rowB = rows.get(fx.entryBId);
    if (!rowA || !rowB) continue;
    rowA.played += 1;
    rowB.played += 1;

    if (fx.isDraw) {
      rowA.draws += 1;
      rowB.draws += 1;
      rowA.points += ptsDraw;
      rowB.points += ptsDraw;
    } else if (fx.winnerEntryId === fx.entryAId) {
      rowA.wins += 1;
      rowB.losses += 1;
      rowA.points += ptsWin;
      rowB.points += ptsLoss;
    } else {
      rowB.wins += 1;
      rowA.losses += 1;
      rowB.points += ptsWin;
      rowA.points += ptsLoss;
    }
  }

  return Array.from(rows.values())
    .map((r) => ({
      ...r,
      winPct: r.played > 0 ? Math.round((r.wins / r.played) * 100) : 0,
    }))
    .sort((a, b) => b.points - a.points || b.wins - a.wins || a.losses - b.losses);
}

export interface OffspringDraftSuggestion {
  suggestedName: string;
  baseCardId: string;
  elementId?: string;
  classId?: string;
  raceId?: string;
  traitIds: string[];
  stats: Record<string, number>;
}

/**
 * Convenience helper for the player's manual Create Offspring modal.
 * Every suggested value remains 100% editable by the user before confirming.
 */
export function blendOffspringDraft(
  parentA: EcosystemCharacter,
  parentB: EcosystemCharacter | undefined,
  world: WorldData,
  rng: () => number = Math.random
): OffspringDraftSuggestion {
  const cardA: CharacterCard | undefined = world.studio.cards.find((c) => c.id === parentA.cardId);
  const cardB: CharacterCard | undefined = parentB
    ? world.studio.cards.find((c) => c.id === parentB.cardId)
    : undefined;

  const stats: Record<string, number> = {};
  for (const s of world.settings.stats) {
    const valA = cardA?.stats[s.id] ?? s.defaultValue;
    const valB = cardB?.stats[s.id] ?? valA;
    const avg = Math.round((valA + valB) / 2);
    stats[s.id] = Math.max(s.min, Math.min(s.max, avg));
  }

  const combinedTraits = Array.from(
    new Set([...(cardA?.traitIds ?? []), ...(cardB?.traitIds ?? [])])
  ).slice(0, 3);

  const nameA = getEcosystemCharacterDisplayName(parentA, world).split(' ')[0];
  const nameB = parentB ? getEcosystemCharacterDisplayName(parentB, world).split(' ')[0] : '';

  return {
    suggestedName: nameB ? `Scion of ${nameA} & ${nameB}` : `Heir of ${nameA}`,
    baseCardId: cardA?.id ?? world.studio.cards[0]?.id ?? '',
    elementId: rng() < 0.5 || !cardB?.elementId ? cardA?.elementId : cardB.elementId,
    classId: rng() < 0.5 || !cardB?.classId ? cardA?.classId : cardB.classId,
    raceId: cardA?.raceId ?? cardB?.raceId,
    traitIds: combinedTraits,
    stats,
  };
}

export interface ResolvedEcosystemRewards {
  charStatBoosts: Record<string, Record<string, number>>;
  charEquipmentDrops: Record<string, string[]>;
  charPetDrops: Record<string, string[]>;
  championCurrencies: Record<string, number>;
  championPacks: Record<string, number>;
  championBoxes: Record<string, number>;
  championCards: Array<{ cardKind: CardKind; entityId: string; variationId: string; quantity: number }>;
  championTcgDrops: Array<{ cardKind: 'pet' | 'equipment'; entityId: string }>;
  summaryLines: string[];
}

export function resolveEcosystemRewards(
  config: EcosystemRewardConfig | undefined,
  eligibleCharIds: string[],
  championCharIds: string[],
  world: WorldData,
  rng: () => number = Math.random
): ResolvedEcosystemRewards {
  const empty: ResolvedEcosystemRewards = {
    charStatBoosts: {},
    charEquipmentDrops: {},
    charPetDrops: {},
    championCurrencies: {},
    championPacks: {},
    championBoxes: {},
    championCards: [],
    championTcgDrops: [],
    summaryLines: [],
  };

  if (!config || !config.enabled || eligibleCharIds.length === 0) return empty;

  const champSet = new Set(championCharIds);
  const hasParticipatingChampion = eligibleCharIds.some((id) => champSet.has(id));

  for (const cid of eligibleCharIds) {
    const ch = world.ecosystem.characters.find((c) => c.id === cid);
    const chName = ch ? getEcosystemCharacterDisplayName(ch, world) : 'Hero';

    for (const sb of config.statBoosts) {
      if (sb.amount === 0 || rng() * 100 > sb.chancePct) continue;
      empty.charStatBoosts[cid] = {
        ...(empty.charStatBoosts[cid] ?? {}),
        [sb.statId]: (empty.charStatBoosts[cid]?.[sb.statId] ?? 0) + sb.amount,
      };
      const stLabel = world.settings.stats.find((s) => s.id === sb.statId)?.shortLabel ?? sb.statId;
      empty.summaryLines.push(`${chName} gained +${sb.amount} ${stLabel}`);
    }

    for (const eq of config.equipmentRewards) {
      if (rng() * 100 > eq.chancePct) continue;
      const eqDef = world.studio.equipment.find((e) => e.id === eq.equipmentDefId);
      if (!eqDef) continue;
      empty.charEquipmentDrops[cid] = [...(empty.charEquipmentDrops[cid] ?? []), eq.equipmentDefId];
      empty.summaryLines.push(`${chName} looted [${eqDef.name}]`);
      if (champSet.has(cid) && eqDef.usableAsTcgCard) {
        empty.championTcgDrops.push({ cardKind: 'equipment', entityId: eqDef.id });
      }
    }

    for (const pt of config.petRewards) {
      if (rng() * 100 > pt.chancePct) continue;
      const petDef = world.studio.pets.find((p) => p.id === pt.petDefId);
      if (!petDef) continue;
      empty.charPetDrops[cid] = [...(empty.charPetDrops[cid] ?? []), pt.petDefId];
      empty.summaryLines.push(`${chName} befriended [${petDef.name}]`);
      if (champSet.has(cid) && petDef.usableAsTcgCard) {
        empty.championTcgDrops.push({ cardKind: 'pet', entityId: petDef.id });
      }
    }
  }

  // Champion-only TCG Currencies & Booster Packs
  if (hasParticipatingChampion) {
    for (const cur of config.currencyRewards) {
      if (cur.amount <= 0 || rng() * 100 > cur.chancePct) continue;
      empty.championCurrencies[cur.currencyId] =
        (empty.championCurrencies[cur.currencyId] ?? 0) + cur.amount;
      const curName = world.settings.currencies.find((c) => c.id === cur.currencyId)?.name ?? 'Currency';
      empty.summaryLines.push(`Champion Earned: +${cur.amount} ${curName}`);
    }

    for (const bp of config.boosterPackRewards) {
      if (bp.quantity <= 0 || rng() * 100 > bp.chancePct) continue;
      empty.championPacks[bp.packId] = (empty.championPacks[bp.packId] ?? 0) + bp.quantity;
      const pName = world.tcg.boosterPacks.find((p) => p.id === bp.packId)?.name ?? 'Booster Pack';
      empty.summaryLines.push(`Champion Earned: +${bp.quantity}× ${pName}`);
    }

    for (const bx of config.boxSetRewards ?? []) {
      if (bx.quantity <= 0 || rng() * 100 > bx.chancePct) continue;
      empty.championBoxes[bx.boxId] = (empty.championBoxes[bx.boxId] ?? 0) + bx.quantity;
      const bName = world.tcg.boxSets.find((b) => b.id === bx.boxId)?.name ?? 'Box Set';
      empty.summaryLines.push(`Champion Earned: +${bx.quantity}× ${bName}`);
    }

    for (const cr of config.cardRewards ?? []) {
      if (cr.quantity <= 0 || rng() * 100 > cr.chancePct) continue;
      empty.championCards.push({ ...cr });
      const entName =
        cr.cardKind === 'character'
          ? world.studio.cards.find((c) => c.id === cr.entityId)?.name
          : cr.cardKind === 'pet'
            ? world.studio.pets.find((p) => p.id === cr.entityId)?.name
            : world.studio.equipment.find((e) => e.id === cr.entityId)?.name;
      const varName = world.settings.variations.find((v) => v.id === cr.variationId)?.name;
      empty.summaryLines.push(
        `Champion Earned: +${cr.quantity}× ${entName ?? 'Card'}${varName ? ` [${varName}]` : ''}`
      );
    }
  }

  return empty;
}

export function applyEcosystemRewardsToWorld(
  world: WorldData,
  resolved: ResolvedEcosystemRewards
): WorldData {
  const defaultVar = world.settings.variations[0]?.id ?? 'var_std';
  const activeProfile = getActiveProfile(world);

  const nextChars = world.ecosystem.characters.map((ch) => {
    const boosts = resolved.charStatBoosts[ch.id];
    const eqDrops = resolved.charEquipmentDrops[ch.id] ?? [];
    const petDrops = resolved.charPetDrops[ch.id] ?? [];
    if (!boosts && eqDrops.length === 0 && petDrops.length === 0) return ch;

    const nextBonus = { ...(ch.bonusStats ?? {}) };
    if (boosts) {
      for (const [sid, amt] of Object.entries(boosts)) {
        nextBonus[sid] = (nextBonus[sid] ?? 0) + amt;
      }
    }

    const addedEq = eqDrops.map((eqDefId) => {
      const def = world.studio.equipment.find((e) => e.id === eqDefId);
      const alreadyHasSlot = ch.ownedEquipment.some((o) => o.equippedSlotId === def?.slotId);
      return {
        id: makeId('eeq'),
        equipmentDefId: eqDefId,
        equippedSlotId: alreadyHasSlot ? undefined : def?.slotId,
      };
    });

    const addedPets = petDrops.map((petDefId) => ({
      id: makeId('epet'),
      petDefId,
      bondLevel: 1,
    }));

    return {
      ...ch,
      bonusStats: nextBonus,
      ownedEquipment: [...ch.ownedEquipment, ...addedEq],
      ownedPets: [...ch.ownedPets, ...addedPets],
    };
  });

  let nextCollection = [...world.tcg.collection];
  for (const drop of resolved.championTcgDrops) {
    const def =
      drop.cardKind === 'pet'
        ? world.studio.pets.find((p) => p.id === drop.entityId)
        : world.studio.equipment.find((e) => e.id === drop.entityId);
    nextCollection = addEntryToCollectionList(
      nextCollection,
      drop.cardKind,
      drop.entityId,
      defaultVar,
      def?.setId,
      1,
      'direct'
    );
  }

  for (const drop of resolved.championCards) {
    const def =
      drop.cardKind === 'character'
        ? world.studio.cards.find((c) => c.id === drop.entityId)
        : drop.cardKind === 'pet'
          ? world.studio.pets.find((p) => p.id === drop.entityId)
          : world.studio.equipment.find((e) => e.id === drop.entityId);
    nextCollection = addEntryToCollectionList(
      nextCollection,
      drop.cardKind,
      drop.entityId,
      drop.variationId || defaultVar,
      def?.setId,
      drop.quantity,
      'direct'
    );
  }

  const nextProfiles = world.profiles.map((p) => {
    if (p.id !== activeProfile.id) return p;
    const nextCur = { ...p.currencies };
    for (const [cid, amt] of Object.entries(resolved.championCurrencies)) {
      nextCur[cid] = (nextCur[cid] ?? 0) + amt;
    }
    const nextInv = { ...p.packInventory };
    for (const [pid, qty] of Object.entries(resolved.championPacks)) {
      nextInv[pid] = (nextInv[pid] ?? 0) + qty;
    }
    const nextBoxes = { ...p.boxInventory };
    for (const [bid, qty] of Object.entries(resolved.championBoxes)) {
      nextBoxes[bid] = (nextBoxes[bid] ?? 0) + qty;
    }
    return {
      ...p,
      currencies: nextCur,
      packInventory: nextInv,
      boxInventory: nextBoxes,
      collection: nextCollection,
    };
  });

  return syncActiveProfileSnapshot({
    ...world,
    profiles: nextProfiles,
    tcg: { ...world.tcg, collection: nextCollection },
    ecosystem: { ...world.ecosystem, characters: nextChars },
  });
}
