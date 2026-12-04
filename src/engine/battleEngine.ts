import type {
  BattleCardInstance,
  BattleRuleset,
  BattleUnit,
  DeckDef,
  MatchState,
  PlayerBattleState,
  ResourceRewardTrigger,
  WorldData,
} from '../types';
import { deepClone, makeId } from '../utils/id';
import {
  activateSpecificAbility,
  appendLog,
  applyDamageToUnit,
  checkHiddenInstants,
  checkSynergySatisfied,
  createUnitFromCardInstance,
  evaluateAutoSynergies,
  evaluateCondition,
  executeChoiceAction,
  executeInstantCard,
  executeSynergyDef,
  findStatIdByRole,
  getUnitEffectiveStat,
  getUnitLifestealPct,
  getUnitRoleStat,
  isUnitActionBlocked,
  isUnitUntargetable,
  processTurnStartStatuses,
  pushToGraveyard,
  removeUntargetableOnAttack,
  triggerCardTypePlayedAbilities,
  triggerUnitAbilities,
  unitHasTaunt,
} from './abilityEngine';

function shuffle<T>(arr: T[], rng: () => number): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function applyVariationBonus(
  stats: Record<string, number>,
  variationId: string,
  world: WorldData
): Record<string, number> {
  if (!world.settings.featureToggles.variations) return { ...stats };
  const v = world.settings.variations.find((item) => item.id === variationId);
  if (!v || v.statBonusPct === 0) return { ...stats };
  const mult = 1 + v.statBonusPct / 100;
  const out: Record<string, number> = {};
  for (const [k, val] of Object.entries(stats)) {
    out[k] = Math.max(1, Math.round(val * mult));
  }
  return out;
}

function buildDeckInstances(
  deck: DeckDef,
  world: WorldData,
  ruleset: BattleRuleset
): BattleCardInstance[] {
  const instances: BattleCardInstance[] = [];
  for (const ref of deck.cards) {
    for (let i = 0; i < ref.count; i++) {
      if (ref.cardKind === 'character') {
        const card = world.studio.cards.find((c) => c.id === ref.entityId);
        if (!card) continue;
        const art =
          (world.settings.featureToggles.variations && card.variationArtOverrides[ref.variationId]) ||
          card.image;
        const baseStats = applyVariationBonus(card.stats, ref.variationId, world);
        const mergedAbilities = [...card.abilities];
        if (world.settings.featureToggles.classes && card.classId) {
          const cls = world.settings.classes.find((c) => c.id === card.classId);
          if (cls?.abilities && cls.abilities.length > 0) {
            for (const cab of cls.abilities) {
              if (!mergedAbilities.some((a) => a.id === cab.id)) {
                mergedAbilities.push(deepClone(cab));
              }
            }
          }
        }
        if (world.settings.featureToggles.races && card.raceId) {
          const race = world.settings.races.find((r) => r.id === card.raceId);
          if (race?.abilities && race.abilities.length > 0) {
            for (const rab of race.abilities) {
              if (!mergedAbilities.some((a) => a.id === rab.id)) {
                mergedAbilities.push(deepClone(rab));
              }
            }
          }
        }
        if (world.settings.featureToggles.personalityTraits) {
          for (const trId of card.traitIds) {
            const tr = world.settings.traits.find((item) => item.id === trId);
            if (tr?.statModifiers) {
              for (const [statId, delta] of Object.entries(tr.statModifiers)) {
                if (!world.settings.stats.some((s) => s.id === statId)) continue;
                baseStats[statId] = Math.max(0, (baseStats[statId] ?? 0) + delta);
              }
            }
            if (tr?.abilities && tr.abilities.length > 0) {
              mergedAbilities.push(...deepClone(tr.abilities));
            }
          }
        }
        if (ref.promoStatBoosts) {
          for (const [statId, delta] of Object.entries(ref.promoStatBoosts)) {
            baseStats[statId] = Math.max(0, (baseStats[statId] ?? 0) + delta);
          }
        }
        instances.push({
          instanceId: makeId('bc'),
          cardKind: 'character',
          entityId: card.id,
          variationId: ref.variationId,
          setId: card.setId,
          name: card.name,
          image: art,
          battler2D: card.battler2D,
          rarityId: card.rarityId,
          elementId: card.elementId,
          classId: card.classId,
          raceId: card.raceId,
          traitIds: [...card.traitIds],
          playCosts: { ...card.playCosts },
          stats: baseStats,
          abilities: deepClone(mergedAbilities),
          evolvesFromId: card.evolvesFromId,
          evolutionStage: card.evolutionStage,
        });
      } else if (ref.cardKind === 'pet' && ruleset.allowPetCards && world.settings.featureToggles.pets) {
        const pet = world.studio.pets.find((p) => p.id === ref.entityId);
        if (!pet || !pet.usableAsTcgCard) continue;
        instances.push({
          instanceId: makeId('bc'),
          cardKind: 'pet',
          entityId: pet.id,
          variationId: ref.variationId,
          setId: pet.setId,
          name: pet.name,
          image: pet.image,
          battler2D: pet.battler2D,
          rarityId: pet.rarityId,
          traitIds: [],
          playCosts: { ...pet.playCosts },
          stats: applyVariationBonus(pet.tcgStats, ref.variationId, world),
          abilities: deepClone(pet.abilities),
          evolutionStage: 1,
        });
      } else if (
        ref.cardKind === 'equipment' &&
        ruleset.allowEquipmentCards &&
        world.settings.featureToggles.equipment
      ) {
        const eq = world.studio.equipment.find((e) => e.id === ref.entityId);
        if (!eq || !eq.usableAsTcgCard) continue;
        instances.push({
          instanceId: makeId('bc'),
          cardKind: 'equipment',
          entityId: eq.id,
          variationId: ref.variationId,
          setId: eq.setId,
          name: eq.name,
          image: eq.image,
          rarityId: eq.rarityId,
          traitIds: [],
          playCosts: { ...eq.playCosts },
          stats: { ...eq.statBonuses },
          abilities: deepClone(eq.abilities),
          slotId: eq.slotId,
        });
      } else if (
        ref.cardKind === 'instant' &&
        ruleset.allowInstantCards !== false &&
        world.settings.featureToggles.instants !== false
      ) {
        const inst = (world.studio.instants ?? []).find((x) => x.id === ref.entityId);
        if (!inst) continue;
        instances.push({
          instanceId: makeId('bc'),
          cardKind: 'instant',
          entityId: inst.id,
          variationId: ref.variationId,
          setId: inst.setId,
          name: inst.name,
          image: inst.image,
          rarityId: inst.rarityId,
          traitIds: [],
          playCosts: { ...inst.playCosts },
          stats: {},
          abilities: deepClone(inst.abilities),
          instantMode: inst.instantMode,
          trapDelayTurns: inst.trapDelayTurns,
          trapTrigger: inst.trapTrigger,
        });
      }
    }
  }
  return instances;
}

function initPlayerState(
  side: 'player' | 'opponent',
  name: string,
  deck: DeckDef,
  ruleset: BattleRuleset,
  world: WorldData,
  rng: () => number,
  startingIds?: string[]
): PlayerBattleState {
  const shuffled = shuffle(buildDeckInstances(deck, world, ruleset), rng);
  const resources: Record<string, number> = {};
  const resourceMax: Record<string, number> = {};
  for (const r of ruleset.resources) {
    resources[r.id] = r.startingAmount;
    resourceMax[r.id] = Math.min(r.maxCap, r.startingAmount);
  }

  const hand: BattleCardInstance[] = [];
  const board: BattleUnit[] = [];

  if (ruleset.boardMode === 'party_rpg') {
    const partyLimit = Math.max(1, Math.min(ruleset.maxBoardUnits, ruleset.partyStartingSize ?? 3));
    const pool = [...shuffled];
    const remaining: BattleCardInstance[] = [];

    if (startingIds && startingIds.length > 0) {
      // Deploy user/preset selected starting party in chosen order (matching entityId or instanceId)
      for (const wantedId of startingIds) {
        if (board.length >= partyLimit) break;
        const matchIdx = pool.findIndex(
          (c) =>
            c.cardKind !== 'equipment' &&
            c.cardKind !== 'instant' &&
            (c.instanceId === wantedId || c.entityId === wantedId)
        );
        if (matchIdx >= 0) {
          const [picked] = pool.splice(matchIdx, 1);
          board.push(createUnitFromCardInstance(picked, 1, world, board.length === 0));
        }
      }
      remaining.push(...pool);
    } else {
      for (const c of pool) {
        if (c.cardKind !== 'equipment' && c.cardKind !== 'instant' && board.length < partyLimit) {
          board.push(createUnitFromCardInstance(c, 1, world, board.length === 0));
        } else {
          remaining.push(c);
        }
      }
    }

    while (hand.length < ruleset.startingHandSize && remaining.length > 0) {
      const next = remaining.shift();
      if (next) hand.push(next);
    }
    return {
      side,
      name,
      hp: ruleset.startingPlayerHp,
      maxHp: ruleset.startingPlayerHp,
      koCount: 0,
      resources,
      resourceMax,
      deck: remaining,
      hand,
      board,
      graveyard: [],
      hiddenInstants: [],
    };
  }

  // Lane TCG & Active+Bench draw starting hand
  while (hand.length < ruleset.startingHandSize && shuffled.length > 0) {
    const next = shuffled.shift();
    if (next) hand.push(next);
  }

  return {
    side,
    name,
    hp: ruleset.startingPlayerHp,
    maxHp: ruleset.startingPlayerHp,
    koCount: 0,
    resources,
    resourceMax,
    deck: shuffled,
    hand,
    board,
    graveyard: [],
    hiddenInstants: [],
  };
}

export function createMatch(
  playerDeck: DeckDef,
  opponentDeck: DeckDef,
  ruleset: BattleRuleset,
  world: WorldData,
  mode: 'ai' | 'hotseat' = 'ai',
  rng: () => number = Math.random,
  options?: { playerStartingIds?: string[]; opponentStartingIds?: string[] }
): MatchState {
  const player = initPlayerState(
    'player',
    playerDeck.name || 'Player 1',
    playerDeck,
    ruleset,
    world,
    rng,
    options?.playerStartingIds
  );
  const opponent = initPlayerState(
    'opponent',
    mode === 'ai' ? `${opponentDeck.name} (AI)` : opponentDeck.name || 'Player 2',
    opponentDeck,
    ruleset,
    world,
    rng,
    options?.opponentStartingIds
  );

  const match: MatchState = {
    id: makeId('match'),
    rulesetId: ruleset.id,
    mode,
    turn: 1,
    activeSide: 'player',
    winner: null,
    player,
    opponent,
    log: [],
    recentFx: [],
    recentEvents: [],
    recentSynergyFx: [],
    triggeredSynergyIds: [],
    pendingBlock: null,
  };

  appendLog(
    match,
    'system',
    `Turn 1: ${match.player.name}'s Turn — Battle started under [${ruleset.name}] (${ruleset.boardMode})!`,
    'turn'
  );

  // Fire on_play for pre-deployed party_rpg units
  if (ruleset.boardMode === 'party_rpg') {
    for (const u of [...match.player.board]) {
      triggerUnitAbilities('on_play', u, 'player', undefined, match, world, ruleset, rng);
    }
    for (const u of [...match.opponent.board]) {
      triggerUnitAbilities('on_play', u, 'opponent', undefined, match, world, ruleset, rng);
    }
  }

  evaluateAutoSynergies('player', match, world, ruleset, rng);
  evaluateAutoSynergies('opponent', match, world, ruleset, rng);
  checkWinCondition(match, ruleset);

  return match;
}

function grantResourceReward(
  player: PlayerBattleState,
  trigger: ResourceRewardTrigger,
  ruleset: BattleRuleset,
  match: MatchState
): void {
  for (const hook of ruleset.resourceRewards) {
    if (hook.trigger !== trigger) continue;
    const resDef = ruleset.resources.find((r) => r.id === hook.resourceId);
    if (!resDef) continue;
    const cap = Math.max(player.resourceMax[resDef.id] ?? resDef.maxCap, resDef.maxCap);
    player.resources[resDef.id] = Math.max(0, Math.min(cap, (player.resources[resDef.id] ?? 0) + hook.amount));
    appendLog(
      match,
      player.side,
      `${player.name} earned +${hook.amount} ${resDef.name} (${trigger.replace('_', ' ')}).`,
      'resource'
    );
  }
}

function cleanupDefeatedUnits(
  match: MatchState,
  world: WorldData,
  ruleset: BattleRuleset,
  rng: () => number
): void {
  for (const side of ['player', 'opponent'] as const) {
    const owner = side === 'player' ? match.player : match.opponent;
    const enemy = side === 'player' ? match.opponent : match.player;
    const fallen = owner.board.filter((u) => u.currentHp <= 0);
    if (fallen.length === 0) continue;

    owner.board = owner.board.filter((u) => u.currentHp > 0);
    for (const unit of fallen) {
      if (unit.selfDestroyed) {
        appendLog(
          match,
          side,
          `${unit.name} sacrificed itself (no KO bonus awarded to ${enemy.name}).`,
          'ko',
          { sourceCardName: unit.name, sourceCardKind: unit.cardKind }
        );
      } else {
        appendLog(match, side, `${unit.name} was defeated!`, 'ko', {
          sourceCardName: unit.name,
          sourceCardKind: unit.cardKind,
        });
      }

      triggerUnitAbilities('on_defeat', unit, side, undefined, match, world, ruleset, rng);
      checkHiddenInstants('friendly_unit_defeated', side, match, world, ruleset, rng);

      if (!unit.selfDestroyed) {
        enemy.koCount += 1;
        grantResourceReward(enemy, 'on_ko', ruleset, match);
      }

      // Move unit & any attached equipment into ordered graveyard
      if (unit.cardKind !== 'token') {
        pushToGraveyard(
          owner,
          {
            instanceId: unit.instanceId,
            cardKind: unit.cardKind,
            entityId: unit.entityId,
            variationId: unit.variationId,
            setId: unit.setId,
            name: unit.name,
            image: unit.image,
            battler2D: unit.battler2D,
            rarityId: unit.rarityId,
            elementId: unit.elementId,
            classId: unit.classId,
            raceId: unit.raceId,
            traitIds: unit.traitIds,
            playCosts: {},
            stats: unit.baseStats,
            abilities: unit.abilities,
            evolutionStage: unit.evolutionStage,
          },
          match.turn
        );
      }
      for (const eq of unit.attachedEquipment) {
        const eqDef = world.studio.equipment.find((e) => e.id === eq.equipmentDefId);
        pushToGraveyard(
          owner,
          {
            instanceId: eq.instanceId,
            cardKind: 'equipment',
            entityId: eq.equipmentDefId,
            variationId: world.settings.variations[0]?.id ?? 'var_std',
            setId: eqDef?.setId,
            name: eq.name,
            image: eq.image,
            rarityId: eqDef?.rarityId ?? world.settings.rarities[0]?.id ?? 'rar_common',
            traitIds: [],
            playCosts: eqDef?.playCosts ?? {},
            stats: eq.statBonuses,
            abilities: eq.abilities,
            slotId: eq.slotId,
          },
          match.turn
        );
      }
    }

    // Ensure Active+Bench promotes a new active unit if needed
    if (ruleset.boardMode === 'active_bench' && owner.board.length > 0 && !owner.board.some((u) => u.isActiveSlot)) {
      owner.board[0].isActiveSlot = true;
      appendLog(match, side, `${owner.board[0].name} stepped into the Active slot.`, 'info');
    }
  }
}

export function checkWinCondition(match: MatchState, ruleset: BattleRuleset): void {
  if (match.winner) return;

  // Check points-based resource_threshold first for both players
  if (ruleset.winCondition === 'resource_threshold' && ruleset.targetResourceId) {
    const resId = ruleset.targetResourceId;
    const target = ruleset.targetResourceAmount ?? 10;
    const pVal = match.player.resources[resId] ?? 0;
    const oVal = match.opponent.resources[resId] ?? 0;
    const resName = ruleset.resources.find((r) => r.id === resId)?.name ?? 'Points';
    if (pVal >= target && oVal >= target) {
      match.winner = 'draw';
      match.winReason = `Both players reached ${target} ${resName}!`;
      return;
    }
    if (pVal >= target) {
      match.winner = 'player';
      match.winReason = `${match.player.name} reached ${pVal}/${target} ${resName}!`;
      return;
    }
    if (oVal >= target) {
      match.winner = 'opponent';
      match.winReason = `${match.opponent.name} reached ${oVal}/${target} ${resName}!`;
      return;
    }
  }

  if (ruleset.winCondition === 'player_hp_zero') {
    if (match.player.hp <= 0 && match.opponent.hp <= 0) {
      match.winner = 'draw';
      match.winReason = 'Both players fell simultaneously!';
    } else if (match.opponent.hp <= 0) {
      match.winner = 'player';
      match.winReason = `${match.opponent.name}'s HP reached 0!`;
    } else if (match.player.hp <= 0) {
      match.winner = 'opponent';
      match.winReason = `${match.player.name}'s HP reached 0!`;
    }
  } else if (ruleset.winCondition === 'ko_count') {
    if (match.player.koCount >= ruleset.targetKoCount) {
      match.winner = 'player';
      match.winReason = `${match.player.name} scored ${ruleset.targetKoCount} KOs!`;
    } else if (match.opponent.koCount >= ruleset.targetKoCount) {
      match.winner = 'opponent';
      match.winReason = `${match.opponent.name} scored ${ruleset.targetKoCount} KOs!`;
    }
  } else if (ruleset.winCondition === 'eliminate_all_units') {
    const isUnitCard = (c: BattleCardInstance) => c.cardKind !== 'equipment' && c.cardKind !== 'instant';
    const pLeft = match.player.board.length + match.player.hand.filter(isUnitCard).length + match.player.deck.filter(isUnitCard).length;
    const oLeft = match.opponent.board.length + match.opponent.hand.filter(isUnitCard).length + match.opponent.deck.filter(isUnitCard).length;
    if (oLeft === 0 && pLeft === 0) {
      match.winner = 'draw';
      match.winReason = 'Both parties were eliminated!';
    } else if (oLeft === 0) {
      match.winner = 'player';
      match.winReason = 'All opposing units were eliminated!';
    } else if (pLeft === 0) {
      match.winner = 'opponent';
      match.winReason = 'All friendly units were eliminated!';
    }
  }
}

function canPayPlayCosts(
  player: PlayerBattleState,
  playCosts: Record<string, number>,
  ruleset: BattleRuleset
): { ok: boolean; missingName?: string; needed?: number } {
  for (const res of ruleset.resources) {
    const cost = playCosts[res.id] ?? 0;
    if (cost <= 0) continue;
    if ((player.resources[res.id] ?? 0) < cost) {
      return { ok: false, missingName: res.name, needed: cost };
    }
  }
  return { ok: true };
}

function deductPlayCosts(
  player: PlayerBattleState,
  playCosts: Record<string, number>,
  ruleset: BattleRuleset
): void {
  for (const res of ruleset.resources) {
    const cost = playCosts[res.id] ?? 0;
    if (cost <= 0) continue;
    player.resources[res.id] = Math.max(0, (player.resources[res.id] ?? 0) - cost);
  }
}

export function playCardFromHand(
  prevMatch: MatchState,
  side: 'player' | 'opponent',
  handInstanceId: string,
  ruleset: BattleRuleset,
  world: WorldData,
  targetId?: string,
  rng: () => number = Math.random,
  options?: { playToBench?: boolean }
): { match: MatchState; error?: string } {
  if (prevMatch.winner || prevMatch.activeSide !== side) {
    return { match: prevMatch, error: 'Not your active turn.' };
  }
  const match = deepClone(prevMatch);
  match.recentFx = [];
  match.recentEvents = [];
  match.recentSynergyFx = [];
  const owner = side === 'player' ? match.player : match.opponent;
  const cardIdx = owner.hand.findIndex((c) => c.instanceId === handInstanceId);
  if (cardIdx < 0) return { match: prevMatch, error: 'Card not found in hand.' };
  const card = owner.hand[cardIdx];

  const costCheck = canPayPlayCosts(owner, card.playCosts, ruleset);
  if (!costCheck.ok) {
    return { match: prevMatch, error: `Needs ${costCheck.needed} ${costCheck.missingName}.` };
  }

  // Instant card (Immediate spell or Hidden Trap)
  if (card.cardKind === 'instant') {
    if (ruleset.allowInstantCards === false || world.settings.featureToggles.instants === false) {
      return { match: prevMatch, error: 'Instant cards are disabled in this ruleset.' };
    }
    deductPlayCosts(owner, card.playCosts, ruleset);
    owner.hand.splice(cardIdx, 1);

    if (card.instantMode === 'trap') {
      if (!owner.hiddenInstants) owner.hiddenInstants = [];
      owner.hiddenInstants.push({
        instanceId: card.instanceId,
        card,
        setTurn: match.turn,
        turnsRemaining: Math.max(1, card.trapDelayTurns ?? 2),
        trapTrigger: card.trapTrigger ?? 'turn_delay',
        ownerSide: side,
      });
      appendLog(
        match,
        side,
        `${owner.name} placed a hidden Instant face-down.`,
        'instant',
        { sourceCardName: 'Hidden Instant', sourceCardKind: 'instant' }
      );
    } else {
      executeInstantCard(card, side, targetId, match, world, ruleset, rng, false);
    }

    grantResourceReward(owner, 'on_card_play', ruleset, match);
    triggerCardTypePlayedAbilities('instant', side, match, world, ruleset, rng);
    checkHiddenInstants('opponent_play_card', side, match, world, ruleset, rng);
    evaluateAutoSynergies(side, match, world, ruleset, rng);
    cleanupDefeatedUnits(match, world, ruleset, rng);
    checkWinCondition(match, ruleset);
    return { match };
  }

  // Equipment card attaches to a friendly board unit
  if (card.cardKind === 'equipment') {
    if (!ruleset.allowEquipmentCards || !world.settings.featureToggles.equipment) {
      return { match: prevMatch, error: 'Equipment cards are disabled in this ruleset.' };
    }
    const targetUnit =
      owner.board.find((u) => u.instanceId === targetId) ??
      owner.board[0];
    if (!targetUnit) {
      return { match: prevMatch, error: 'Select a friendly unit on the board to equip.' };
    }

    deductPlayCosts(owner, card.playCosts, ruleset);
    owner.hand.splice(cardIdx, 1);

    const hpId = findStatIdByRole(world.settings.stats, 'health') ?? 'stat_hp';
    for (const [statId, bonus] of Object.entries(card.stats)) {
      targetUnit.stats[statId] = Math.max(0, (targetUnit.stats[statId] ?? 0) + bonus);
      if (statId === hpId && bonus > 0) {
        targetUnit.maxHp += bonus;
        targetUnit.currentHp += bonus;
      }
    }

    targetUnit.attachedEquipment.push({
      instanceId: card.instanceId,
      equipmentDefId: card.entityId,
      name: card.name,
      slotId: card.slotId ?? 'slot_weapon',
      image: card.image,
      statBonuses: { ...card.stats },
      abilities: deepClone(card.abilities),
    });

    appendLog(
      match,
      side,
      `${owner.name} equipped ${card.name} onto ${targetUnit.name}.`,
      'equip',
      {
        sourceCardName: card.name,
        sourceCardKind: 'equipment',
        sourceEquipmentName: card.name,
        hostCardName: targetUnit.name,
      }
    );
    if (!match.recentEvents) match.recentEvents = [];
    match.recentEvents.push({
      id: makeId('ev'),
      kind: 'equip',
      side,
      unitId: targetUnit.instanceId,
      cardName: card.name,
      sourceCardName: card.name,
      targetName: targetUnit.name,
      createdAt: Date.now(),
    });
    grantResourceReward(owner, 'on_card_play', ruleset, match);

    // Trigger on_equip abilities on the attached equipment (with equipment attribution)
    for (const ab of card.abilities) {
      if (ab.trigger !== 'on_equip') continue;
      const tempUnit: BattleUnit = {
        ...targetUnit,
        abilities: [ab],
        attachedEquipment: [],
      };
      triggerUnitAbilities('on_equip', tempUnit, side, targetUnit.instanceId, match, world, ruleset, rng, 0, {
        sourceCardName: card.name,
        sourceCardKind: 'equipment',
        sourceEquipmentName: card.name,
        hostCardName: targetUnit.name,
      });
      // Merge modified targetUnit stats/statuses back if tempUnit === self
      targetUnit.statuses = tempUnit.statuses;
      targetUnit.stats = tempUnit.stats;
      targetUnit.currentHp = tempUnit.currentHp;
      targetUnit.maxHp = tempUnit.maxHp;
      targetUnit.selfDestroyed = tempUnit.selfDestroyed;
    }

    triggerCardTypePlayedAbilities('equipment', side, match, world, ruleset, rng);
    checkHiddenInstants('opponent_play_card', side, match, world, ruleset, rng);
    evaluateAutoSynergies(side, match, world, ruleset, rng);
    cleanupDefeatedUnits(match, world, ruleset, rng);
    checkWinCondition(match, ruleset);
    return { match };
  }

  // Check if this is an Evolution play onto an existing base unit
  if (
    ruleset.allowEvolutionInBattle &&
    world.settings.featureToggles.evolutions &&
    card.evolvesFromId &&
    targetId
  ) {
    const baseUnit = owner.board.find(
      (u) => u.instanceId === targetId && u.entityId === card.evolvesFromId
    );
    if (baseUnit) {
      deductPlayCosts(owner, card.playCosts, ruleset);
      owner.hand.splice(cardIdx, 1);

      const hpId = findStatIdByRole(world.settings.stats, 'health') ?? 'stat_hp';
      const oldMax = baseUnit.maxHp;
      baseUnit.entityId = card.entityId;
      baseUnit.variationId = card.variationId;
      baseUnit.setId = card.setId;
      baseUnit.name = card.name;
      baseUnit.image = card.image;
      baseUnit.battler2D = card.battler2D;
      baseUnit.rarityId = card.rarityId;
      baseUnit.elementId = card.elementId;
      baseUnit.classId = card.classId;
      baseUnit.raceId = card.raceId;
      baseUnit.traitIds = [...card.traitIds];
      baseUnit.evolutionStage = card.evolutionStage ?? baseUnit.evolutionStage + 1;

      const nextStats = { ...card.stats };
      for (const eq of baseUnit.attachedEquipment) {
        for (const [k, v] of Object.entries(eq.statBonuses)) {
          nextStats[k] = (nextStats[k] ?? 0) + v;
        }
      }
      baseUnit.stats = nextStats;
      baseUnit.baseStats = { ...card.stats };
      baseUnit.maxHp = Math.max(1, nextStats[hpId] ?? baseUnit.maxHp);
      baseUnit.currentHp = Math.min(baseUnit.maxHp, baseUnit.currentHp + Math.max(0, baseUnit.maxHp - oldMax));
      baseUnit.abilities = deepClone(card.abilities);

      appendLog(
        match,
        side,
        `${owner.name} evolved unit into ${baseUnit.name} (Stage ${baseUnit.evolutionStage})!`,
        'evolve',
        { sourceCardName: baseUnit.name, sourceCardKind: 'character' }
      );
      if (!match.recentEvents) match.recentEvents = [];
      match.recentEvents.push({
        id: makeId('ev'),
        kind: side === 'opponent' ? 'opponent_play' : 'evolve',
        side,
        unitId: baseUnit.instanceId,
        cardName: baseUnit.name,
        createdAt: Date.now(),
      });
      grantResourceReward(owner, 'on_card_play', ruleset, match);
      triggerUnitAbilities('on_evolve', baseUnit, side, undefined, match, world, ruleset, rng);
      triggerUnitAbilities('on_play', baseUnit, side, undefined, match, world, ruleset, rng);
      triggerCardTypePlayedAbilities('character', side, match, world, ruleset, rng);
      checkHiddenInstants('opponent_play_card', side, match, world, ruleset, rng);
      evaluateAutoSynergies(side, match, world, ruleset, rng);
      cleanupDefeatedUnits(match, world, ruleset, rng);
      checkWinCondition(match, ruleset);
      return { match };
    }
  }

  // Standard summon (Character or standalone Pet)
  if (card.cardKind === 'pet' && (!ruleset.allowPetCards || !world.settings.featureToggles.pets)) {
    return { match: prevMatch, error: 'Companion cards are disabled in this ruleset.' };
  }
  if (owner.board.length >= ruleset.maxBoardUnits) {
    return { match: prevMatch, error: `Board is full (max ${ruleset.maxBoardUnits} units).` };
  }

  deductPlayCosts(owner, card.playCosts, ruleset);
  owner.hand.splice(cardIdx, 1);

  const hasActiveUnit = owner.board.some((u) => u.isActiveSlot);
  const isActive =
    ruleset.boardMode === 'active_bench'
      ? options?.playToBench
        ? false
        : !hasActiveUnit
      : owner.board.length === 0;
  const newUnit = createUnitFromCardInstance(card, match.turn, world, isActive);
  owner.board.push(newUnit);

  const zoneNote =
    ruleset.boardMode === 'active_bench'
      ? newUnit.isActiveSlot
        ? ' to Active slot'
        : ' to Bench'
      : '';
  appendLog(match, side, `${owner.name} summoned ${newUnit.name}${zoneNote}.`, 'summon', {
    sourceCardName: newUnit.name,
    sourceCardKind: newUnit.cardKind,
  });
  if (!match.recentEvents) match.recentEvents = [];
  match.recentEvents.push({
    id: makeId('ev'),
    kind: side === 'opponent' ? 'opponent_play' : 'player_play',
    side,
    unitId: newUnit.instanceId,
    cardName: newUnit.name,
    createdAt: Date.now(),
  });
  grantResourceReward(owner, 'on_card_play', ruleset, match);
  triggerUnitAbilities('on_play', newUnit, side, targetId, match, world, ruleset, rng);
  triggerCardTypePlayedAbilities(card.cardKind, side, match, world, ruleset, rng);
  checkHiddenInstants('opponent_play_card', side, match, world, ruleset, rng);
  evaluateAutoSynergies(side, match, world, ruleset, rng);
  cleanupDefeatedUnits(match, world, ruleset, rng);
  checkWinCondition(match, ruleset);
  return { match };
}

export function getElementalMultiplier(
  attackerElementId: string | undefined,
  defenderElementId: string | undefined,
  ruleset: BattleRuleset,
  world: WorldData
): number {
  if (
    !ruleset.useElementalAdvantage ||
    !world.settings.featureToggles.elements ||
    !world.settings.featureToggles.elementAdvantage ||
    !attackerElementId ||
    !defenderElementId
  ) {
    return 1;
  }
  return world.settings.elementAdvantageMatrix[attackerElementId]?.[defenderElementId] ?? 1;
}

export function canUnitAttack(
  unit: BattleUnit,
  ruleset: BattleRuleset,
  match: MatchState,
  world: WorldData
): { ok: boolean; reason?: string } {
  if (unit.hasAttackedThisTurn) return { ok: false, reason: 'Already attacked this turn.' };
  if (ruleset.summoningSickness && unit.summonedTurn === match.turn) {
    return { ok: false, reason: 'Unit has summoning sickness this turn.' };
  }
  if (isUnitActionBlocked(unit, 'attack', world.settings)) {
    return { ok: false, reason: 'Unit is prevented from attacking by a status effect.' };
  }
  if (ruleset.boardMode === 'active_bench' && !unit.isActiveSlot) {
    return { ok: false, reason: 'Only the Active unit can attack in Active + Bench mode.' };
  }
  return { ok: true };
}

function getEligibleBlockers(defenderPlayer: PlayerBattleState, world: WorldData): BattleUnit[] {
  return defenderPlayer.board.filter((u) => u.currentHp > 0 && !isUnitUntargetable(u, world.settings));
}

function applyBlockedAttackDamage(
  match: MatchState,
  attackerSide: 'player' | 'opponent',
  attacker: BattleUnit,
  blocker: BattleUnit,
  rawAttackDamage: number,
  ruleset: BattleRuleset,
  world: WorldData,
  rng: () => number
): void {
  const defenderSide: 'player' | 'opponent' = attackerSide === 'player' ? 'opponent' : 'player';
  const defenderPlayer = defenderSide === 'player' ? match.player : match.opponent;
  const overflowToPlayer = ruleset.blockingOverflowToPlayer !== false;

  appendLog(
    match,
    defenderSide,
    `${blocker.name} blocked ${attacker.name}'s attack!`,
    'block',
    { sourceCardName: blocker.name, sourceCardKind: blocker.cardKind }
  );
  if (!match.recentEvents) match.recentEvents = [];
  match.recentEvents.push({
    id: makeId('ev'),
    kind: 'block',
    side: defenderSide,
    unitId: blocker.instanceId,
    targetUnitId: attacker.instanceId,
    cardName: blocker.name,
    targetName: attacker.name,
    damage: rawAttackDamage,
    createdAt: Date.now(),
  });

  const mult = getElementalMultiplier(attacker.elementId, blocker.elementId, ruleset, world);
  const effectiveAttack = Math.max(1, Math.round(rawAttackDamage * mult));
  const hpBefore = blocker.currentHp;
  const dealt = applyDamageToUnit(blocker, effectiveAttack, world.settings, match, false);
  const overflow = Math.max(0, effectiveAttack - hpBefore);

  appendLog(
    match,
    attackerSide,
    `${attacker.name} dealt ${dealt} blocked damage to ${blocker.name}.`,
    'damage',
    { sourceCardName: attacker.name, sourceCardKind: attacker.cardKind }
  );

  if (overflow > 0 && blocker.currentHp <= 0) {
    if (overflowToPlayer) {
      defenderPlayer.hp = Math.max(0, defenderPlayer.hp - overflow);
      appendLog(
        match,
        attackerSide,
        `${overflow} overflow damage pierced through ${blocker.name} to ${defenderPlayer.name}!`,
        'damage',
        { sourceCardName: attacker.name, sourceCardKind: attacker.cardKind }
      );
    } else {
      appendLog(
        match,
        defenderSide,
        `${blocker.name} absorbed all ${overflow} overflow damage!`,
        'block',
        { sourceCardName: blocker.name, sourceCardKind: blocker.cardKind }
      );
    }
  }

  const lsPct = getUnitLifestealPct(attacker, world.settings);
  if (lsPct > 0 && dealt > 0) {
    const heal = Math.max(1, Math.round((dealt * lsPct) / 100));
    attacker.currentHp = Math.min(attacker.maxHp, attacker.currentHp + heal);
    appendLog(match, attackerSide, `${attacker.name} healed ${heal} HP via Lifesteal.`, 'heal');
  }

  if (blocker.currentHp > 0) {
    triggerUnitAbilities('on_damaged', blocker, defenderSide, attacker.instanceId, match, world, ruleset, rng);
    checkHiddenInstants('friendly_unit_damaged', defenderSide, match, world, ruleset, rng, attacker.instanceId);
    if (ruleset.boardMode === 'lane_tcg') {
      const counterAtk = getUnitRoleStat(blocker, 'attack', world.settings, 0);
      if (counterAtk > 0) {
        const counterDealt = applyDamageToUnit(attacker, Math.floor(counterAtk * 0.5), world.settings, match, false);
        appendLog(
          match,
          defenderSide,
          `${blocker.name} counter-struck ${attacker.name} for ${counterDealt} damage.`,
          'damage',
          { sourceCardName: blocker.name, sourceCardKind: blocker.cardKind }
        );
      }
    }
  }
}

export function toggleDesignatedBlocker(
  prevMatch: MatchState,
  side: 'player' | 'opponent',
  unitId: string,
  ruleset: BattleRuleset
): { match: MatchState; error?: string } {
  if (prevMatch.winner || prevMatch.activeSide !== side) {
    return { match: prevMatch, error: 'Not your active turn.' };
  }
  if (ruleset.blockingEnabled === false || ruleset.blockingMode !== 'designated') {
    return { match: prevMatch, error: 'Designated blockers are only enabled when Blocking Mode is set to Designated.' };
  }
  const match = deepClone(prevMatch);
  const owner = side === 'player' ? match.player : match.opponent;
  const unit = owner.board.find((u) => u.instanceId === unitId);
  if (!unit) return { match: prevMatch, error: 'Unit not found.' };

  unit.isDesignatedBlocker = !unit.isDesignatedBlocker;
  appendLog(
    match,
    side,
    unit.isDesignatedBlocker
      ? `${unit.name} took a Blocking stance for the next enemy turn.`
      : `${unit.name} stood down from Blocking.`,
    'block',
    { sourceCardName: unit.name, sourceCardKind: unit.cardKind }
  );
  return { match };
}

export function resolvePendingBlock(
  prevMatch: MatchState,
  blockerUnitId: string | null,
  ruleset: BattleRuleset,
  world: WorldData,
  rng: () => number = Math.random
): { match: MatchState; error?: string } {
  const pb = prevMatch.pendingBlock;
  if (!pb) return { match: prevMatch, error: 'No pending block decision.' };

  const match = deepClone(prevMatch);
  match.recentFx = [];
  match.recentEvents = [];
  match.recentSynergyFx = [];
  match.pendingBlock = null;

  const attackerOwner = pb.attackerSide === 'player' ? match.player : match.opponent;
  const defenderOwner = pb.defenderSide === 'player' ? match.player : match.opponent;
  const attacker = attackerOwner.board.find((u) => u.instanceId === pb.attackerUnitId);

  if (!attacker) {
    return { match };
  }

  const blocker = blockerUnitId
    ? defenderOwner.board.find((u) => u.instanceId === blockerUnitId && pb.eligibleBlockerIds.includes(u.instanceId))
    : undefined;

  if (blocker) {
    applyBlockedAttackDamage(match, pb.attackerSide, attacker, blocker, pb.attackDamage, ruleset, world, rng);
  } else {
    defenderOwner.hp = Math.max(0, defenderOwner.hp - pb.attackDamage);
    appendLog(
      match,
      pb.attackerSide,
      `${attacker.name} struck ${defenderOwner.name} directly for ${pb.attackDamage} damage (unblocked)!`,
      'damage',
      { sourceCardName: attacker.name, sourceCardKind: attacker.cardKind }
    );
    match.recentEvents.push({
      id: makeId('ev'),
      kind: 'attack',
      side: pb.attackerSide,
      unitId: attacker.instanceId,
      cardName: attacker.name,
      targetName: defenderOwner.name,
      damage: pb.attackDamage,
      createdAt: Date.now(),
    });
    const lsPct = getUnitLifestealPct(attacker, world.settings);
    if (lsPct > 0 && pb.attackDamage > 0) {
      const heal = Math.max(1, Math.round((pb.attackDamage * lsPct) / 100));
      attacker.currentHp = Math.min(attacker.maxHp, attacker.currentHp + heal);
      appendLog(match, pb.attackerSide, `${attacker.name} drained ${heal} HP (Lifesteal).`, 'heal');
    }
    grantResourceReward(attackerOwner, 'on_direct_attack', ruleset, match);
  }

  cleanupDefeatedUnits(match, world, ruleset, rng);
  evaluateAutoSynergies('player', match, world, ruleset, rng);
  evaluateAutoSynergies('opponent', match, world, ruleset, rng);
  checkWinCondition(match, ruleset);
  return { match };
}

export function triggerActivatedSynergy(
  prevMatch: MatchState,
  side: 'player' | 'opponent',
  synergyId: string,
  ruleset: BattleRuleset,
  world: WorldData,
  rng: () => number = Math.random
): { match: MatchState; error?: string } {
  if (prevMatch.winner || prevMatch.activeSide !== side) {
    return { match: prevMatch, error: 'Not your active turn.' };
  }
  const syn = (world.studio.synergies ?? []).find((s) => s.id === synergyId);
  if (!syn || syn.triggerMode !== 'activated') {
    return { match: prevMatch, error: 'Activated synergy not found.' };
  }
  const key = `${side}:${syn.id}`;
  if (syn.triggerOncePerMatch !== false && (prevMatch.triggeredSynergyIds ?? []).includes(key)) {
    return { match: prevMatch, error: 'This synergy has already been triggered in this match.' };
  }
  const player = side === 'player' ? prevMatch.player : prevMatch.opponent;
  if (!checkSynergySatisfied(syn, player)) {
    return { match: prevMatch, error: 'Required cards for this synergy are not currently in play.' };
  }

  const match = deepClone(prevMatch);
  match.recentFx = [];
  match.recentEvents = [];
  match.recentSynergyFx = [];
  executeSynergyDef(syn, side, match, world, ruleset, rng);
  cleanupDefeatedUnits(match, world, ruleset, rng);
  checkWinCondition(match, ruleset);
  return { match };
}

export function attackTarget(
  prevMatch: MatchState,
  side: 'player' | 'opponent',
  attackerUnitId: string,
  target: string | 'player',
  ruleset: BattleRuleset,
  world: WorldData,
  rng: () => number = Math.random
): { match: MatchState; error?: string } {
  if (prevMatch.winner || prevMatch.activeSide !== side) {
    return { match: prevMatch, error: 'Not your active turn.' };
  }
  if (prevMatch.pendingBlock) {
    return { match: prevMatch, error: 'Resolve the pending blocker choice first.' };
  }
  const match = deepClone(prevMatch);
  match.recentFx = [];
  match.recentEvents = [];
  match.recentSynergyFx = [];
  const owner = side === 'player' ? match.player : match.opponent;
  const enemy = side === 'player' ? match.opponent : match.player;
  const defenderSide: 'player' | 'opponent' = side === 'player' ? 'opponent' : 'player';

  const attacker = owner.board.find((u) => u.instanceId === attackerUnitId);
  if (!attacker) return { match: prevMatch, error: 'Attacker not found.' };

  const atkCheck = canUnitAttack(attacker, ruleset, match, world);
  if (!atkCheck.ok) return { match: prevMatch, error: atkCheck.reason };

  const atkPower = getUnitRoleStat(attacker, 'attack', world.settings, 1);
  const blockingEnabled = ruleset.blockingEnabled !== false;
  const blockingMode = ruleset.blockingMode ?? 'player_only';
  const eligibleBlockers = getEligibleBlockers(enemy, world);

  if (target === 'player') {
    const hasTaunt = enemy.board.some((u) => unitHasTaunt(u, world.settings));
    if (hasTaunt) {
      return { match: prevMatch, error: 'Must attack enemy units with Taunt first.' };
    }
    if (blockingEnabled && blockingMode === 'no_cards_only' && eligibleBlockers.length > 0) {
      return {
        match: prevMatch,
        error: 'Cannot attack directly while defending cards or tokens are on the field.',
      };
    }
    if (!ruleset.allowDirectPlayerAttack && enemy.board.length > 0) {
      return { match: prevMatch, error: 'Direct player attacks are blocked while enemy units remain.' };
    }

    attacker.hasAttackedThisTurn = true;
    removeUntargetableOnAttack(attacker, world.settings);
    triggerUnitAbilities('on_attack', attacker, side, undefined, match, world, ruleset, rng);
    checkHiddenInstants('opponent_attack', side, match, world, ruleset, rng, attacker.instanceId);

    if (attacker.currentHp <= 0) {
      cleanupDefeatedUnits(match, world, ruleset, rng);
      checkWinCondition(match, ruleset);
      return { match };
    }

    if (blockingEnabled && blockingMode === 'designated') {
      const designated = eligibleBlockers.find((u) => u.isDesignatedBlocker && u.currentHp > 0);
      if (designated) {
        applyBlockedAttackDamage(match, side, attacker, designated, atkPower, ruleset, world, rng);
        cleanupDefeatedUnits(match, world, ruleset, rng);
        checkWinCondition(match, ruleset);
        return { match };
      }
    }

    if (blockingEnabled && blockingMode === 'player_only' && eligibleBlockers.length > 0) {
      const isHumanDefender = match.mode === 'hotseat' || defenderSide === 'player';
      if (isHumanDefender) {
        match.pendingBlock = {
          id: makeId('blk'),
          attackerSide: side,
          defenderSide,
          attackerUnitId: attacker.instanceId,
          attackerName: attacker.name,
          attackDamage: atkPower,
          target: 'player',
          eligibleBlockerIds: eligibleBlockers.map((u) => u.instanceId),
        };
        appendLog(
          match,
          side,
          `${attacker.name} declared a direct attack (${atkPower} DMG) — awaiting ${enemy.name}'s blocker choice.`,
          'block',
          { sourceCardName: attacker.name, sourceCardKind: attacker.cardKind }
        );
        return { match };
      }
      const sortedBlockers = [...eligibleBlockers].sort((a, b) => b.currentHp - a.currentHp);
      const shouldBlock =
        enemy.hp <= atkPower ||
        atkPower >= Math.max(4, Math.floor(enemy.maxHp * 0.25)) ||
        sortedBlockers[0].currentHp > atkPower;
      if (shouldBlock && sortedBlockers[0]) {
        applyBlockedAttackDamage(match, side, attacker, sortedBlockers[0], atkPower, ruleset, world, rng);
        cleanupDefeatedUnits(match, world, ruleset, rng);
        checkWinCondition(match, ruleset);
        return { match };
      }
    }

    enemy.hp = Math.max(0, enemy.hp - atkPower);
    appendLog(match, side, `${attacker.name} attacked ${enemy.name} directly for ${atkPower} damage!`, 'damage', {
      sourceCardName: attacker.name,
      sourceCardKind: attacker.cardKind,
    });
    if (!match.recentEvents) match.recentEvents = [];
    match.recentEvents.push({
      id: makeId('ev'),
      kind: 'attack',
      side,
      unitId: attacker.instanceId,
      cardName: attacker.name,
      targetName: enemy.name,
      damage: atkPower,
      createdAt: Date.now(),
    });

    const lsPct = getUnitLifestealPct(attacker, world.settings);
    if (lsPct > 0 && atkPower > 0) {
      const heal = Math.max(1, Math.round((atkPower * lsPct) / 100));
      attacker.currentHp = Math.min(attacker.maxHp, attacker.currentHp + heal);
      appendLog(match, side, `${attacker.name} drained ${heal} HP (Lifesteal).`, 'heal');
    }

    grantResourceReward(owner, 'on_direct_attack', ruleset, match);
    cleanupDefeatedUnits(match, world, ruleset, rng);
    checkWinCondition(match, ruleset);
    return { match };
  }

  // Attacking a unit
  let defender = enemy.board.find((u) => u.instanceId === target);
  if (!defender) return { match: prevMatch, error: 'Target enemy unit not found.' };

  if (ruleset.boardMode === 'active_bench') {
    const activeEnemy = enemy.board.find((u) => u.isActiveSlot);
    if (activeEnemy && defender.instanceId !== activeEnemy.instanceId) {
      return { match: prevMatch, error: 'In Active + Bench mode, you must attack the enemy Active unit.' };
    }
  }

  const tauntUnits = enemy.board.filter((u) => unitHasTaunt(u, world.settings));
  if (tauntUnits.length > 0 && !tauntUnits.some((u) => u.instanceId === defender!.instanceId)) {
    return { match: prevMatch, error: 'Must target an enemy unit with Taunt.' };
  }

  if (isUnitUntargetable(defender, world.settings) && enemy.board.some((u) => !isUnitUntargetable(u, world.settings))) {
    return { match: prevMatch, error: `${defender.name} is untargetable.` };
  }

  attacker.hasAttackedThisTurn = true;
  removeUntargetableOnAttack(attacker, world.settings);
  triggerUnitAbilities('on_attack', attacker, side, defender.instanceId, match, world, ruleset, rng);
  checkHiddenInstants('opponent_attack', side, match, world, ruleset, rng, attacker.instanceId);

  if (attacker.currentHp <= 0) {
    cleanupDefeatedUnits(match, world, ruleset, rng);
    checkWinCondition(match, ruleset);
    return { match };
  }

  if (blockingEnabled && blockingMode === 'designated') {
    const designated = eligibleBlockers.find(
      (u) => u.isDesignatedBlocker && u.currentHp > 0 && u.instanceId !== defender!.instanceId
    );
    if (designated) {
      applyBlockedAttackDamage(match, side, attacker, designated, atkPower, ruleset, world, rng);
      cleanupDefeatedUnits(match, world, ruleset, rng);
      checkWinCondition(match, ruleset);
      return { match };
    }
  }

  const mult = getElementalMultiplier(attacker.elementId, defender.elementId, ruleset, world);
  const rawDamage = Math.max(1, Math.round(atkPower * mult));
  const dealt = applyDamageToUnit(defender, rawDamage, world.settings, match, false);

  const multTag = mult > 1 ? ' (Super Effective!)' : mult < 1 ? ' (Resisted)' : '';
  appendLog(match, side, `${attacker.name} struck ${defender.name} for ${dealt} damage${multTag}.`, 'damage', {
    sourceCardName: attacker.name,
    sourceCardKind: attacker.cardKind,
  });
  if (!match.recentEvents) match.recentEvents = [];
  match.recentEvents.push({
    id: makeId('ev'),
    kind: 'attack',
    side,
    unitId: attacker.instanceId,
    targetUnitId: defender.instanceId,
    cardName: attacker.name,
    targetName: defender.name,
    damage: dealt,
    createdAt: Date.now(),
  });

  const lsPct = getUnitLifestealPct(attacker, world.settings);
  if (lsPct > 0 && dealt > 0) {
    const heal = Math.max(1, Math.round((dealt * lsPct) / 100));
    attacker.currentHp = Math.min(attacker.maxHp, attacker.currentHp + heal);
    appendLog(match, side, `${attacker.name} healed ${heal} HP via Lifesteal.`, 'heal');
  }

  if (defender.currentHp > 0) {
    triggerUnitAbilities(
      'on_damaged',
      defender,
      defenderSide,
      attacker.instanceId,
      match,
      world,
      ruleset,
      rng
    );
    checkHiddenInstants('friendly_unit_damaged', defenderSide, match, world, ruleset, rng, attacker.instanceId);

    if (ruleset.boardMode === 'lane_tcg') {
      const counterAtk = getUnitRoleStat(defender, 'attack', world.settings, 0);
      if (counterAtk > 0) {
        const counterDealt = applyDamageToUnit(attacker, Math.floor(counterAtk * 0.5), world.settings, match, false);
        appendLog(
          match,
          defenderSide,
          `${defender.name} counter-struck ${attacker.name} for ${counterDealt} damage.`,
          'damage',
          { sourceCardName: defender.name, sourceCardKind: defender.cardKind }
        );
      }
    }
  }

  cleanupDefeatedUnits(match, world, ruleset, rng);
  checkWinCondition(match, ruleset);
  return { match };
}

export function useActivatedAbility(
  prevMatch: MatchState,
  side: 'player' | 'opponent',
  unitId: string,
  abilityId: string,
  ruleset: BattleRuleset,
  world: WorldData,
  targetId?: string,
  rng: () => number = Math.random
): { match: MatchState; error?: string } {
  if (prevMatch.winner || prevMatch.activeSide !== side) {
    return { match: prevMatch, error: 'Not your active turn.' };
  }
  const match = deepClone(prevMatch);
  match.recentFx = [];
  match.recentEvents = [];
  const owner = side === 'player' ? match.player : match.opponent;
  const unit = owner.board.find((u) => u.instanceId === unitId);
  if (!unit) return { match: prevMatch, error: 'Unit not found.' };

  const ownAb = unit.abilities.find((a) => a.id === abilityId && a.trigger === 'activated');
  let ab = ownAb;
  let sourceMeta: {
    sourceCardName?: string;
    sourceCardKind?: 'character' | 'pet' | 'equipment' | 'token';
    sourceEquipmentName?: string;
    hostCardName?: string;
  } = { sourceCardName: unit.name, sourceCardKind: unit.cardKind };

  if (!ab) {
    for (const eq of unit.attachedEquipment) {
      const foundEqAb = eq.abilities.find((a) => a.id === abilityId && a.trigger === 'activated');
      if (foundEqAb) {
        ab = foundEqAb;
        sourceMeta = {
          sourceCardName: eq.name,
          sourceCardKind: 'equipment',
          sourceEquipmentName: eq.name,
          hostCardName: unit.name,
        };
        break;
      }
    }
  }
  if (!ab) return { match: prevMatch, error: 'Activated ability not found.' };

  const res = activateSpecificAbility(ab, unit, side, targetId, match, world, ruleset, rng, sourceMeta);
  if (!res.ok) return { match: prevMatch, error: res.error };

  unit.hasUsedAbilityThisTurn = true;
  cleanupDefeatedUnits(match, world, ruleset, rng);
  checkWinCondition(match, ruleset);
  return { match };
}

export function swapActiveUnit(
  prevMatch: MatchState,
  side: 'player' | 'opponent',
  benchUnitId: string,
  ruleset: BattleRuleset
): { match: MatchState; error?: string } {
  if (ruleset.boardMode !== 'active_bench') {
    return { match: prevMatch, error: 'Swapping Active units only applies to Active + Bench mode.' };
  }
  if (prevMatch.winner || prevMatch.activeSide !== side) {
    return { match: prevMatch, error: 'Not your active turn.' };
  }
  const match = deepClone(prevMatch);
  match.recentFx = [];
  match.recentEvents = [];
  const owner = side === 'player' ? match.player : match.opponent;
  const target = owner.board.find((u) => u.instanceId === benchUnitId);
  if (!target) return { match: prevMatch, error: 'Bench unit not found.' };
  for (const u of owner.board) {
    u.isActiveSlot = u.instanceId === benchUnitId;
  }
  appendLog(match, side, `${owner.name} switched Active unit to ${target.name}.`, 'info', {
    sourceCardName: target.name,
    sourceCardKind: target.cardKind,
  });
  return { match };
}

export function resolvePendingChoice(
  prevMatch: MatchState,
  selectedInstanceIds: string[],
  ruleset: BattleRuleset,
  world: WorldData,
  rng: () => number = Math.random
): { match: MatchState; error?: string } {
  const choice = prevMatch.pendingChoice;
  if (!choice) return { match: prevMatch, error: 'No pending card selection.' };
  if (selectedInstanceIds.length < choice.minSelect) {
    return {
      match: prevMatch,
      error: `Select at least ${choice.minSelect} card(s).`,
    };
  }
  const match = deepClone(prevMatch);
  match.recentFx = [];
  match.recentEvents = [];
  match.pendingChoice = null;

  executeChoiceAction(match, choice, selectedInstanceIds, ruleset, world, rng);
  cleanupDefeatedUnits(match, world, ruleset, rng);
  checkWinCondition(match, ruleset);
  return { match };
}

export function endTurn(
  prevMatch: MatchState,
  ruleset: BattleRuleset,
  world: WorldData,
  rng: () => number = Math.random
): MatchState {
  if (prevMatch.winner) return prevMatch;
  const match = deepClone(prevMatch);
  match.recentFx = [];
  const endingSide = match.activeSide;
  const endingPlayer = endingSide === 'player' ? match.player : match.opponent;

  // Turn end abilities for ending player
  for (const unit of [...endingPlayer.board]) {
    triggerUnitAbilities('turn_end', unit, endingSide, undefined, match, world, ruleset, rng);
  }
  cleanupDefeatedUnits(match, world, ruleset, rng);
  checkWinCondition(match, ruleset);
  if (match.winner) return match;

  // Switch active side
  const nextSide: 'player' | 'opponent' = endingSide === 'player' ? 'opponent' : 'player';
  match.activeSide = nextSide;
  if (nextSide === 'player') {
    match.turn += 1;
  }

  const nextPlayer = nextSide === 'player' ? match.player : match.opponent;

  // Refresh units & cooldowns (also clear previous turn's designated blocker stance)
  for (const unit of nextPlayer.board) {
    unit.hasAttackedThisTurn = false;
    unit.hasUsedAbilityThisTurn = false;
    unit.isDesignatedBlocker = false;
    for (const [abId, cd] of Object.entries(unit.abilityCooldowns)) {
      if (cd > 0) unit.abilityCooldowns[abId] = cd - 1;
    }
  }

  // Update custom resources
  for (const r of ruleset.resources) {
    const curMax = nextPlayer.resourceMax[r.id] ?? r.startingAmount;
    const nextMax = Math.min(r.maxCap, curMax + r.scalingMaxPerTurn);
    nextPlayer.resourceMax[r.id] = nextMax;

    if (r.resetMode === 'refill_to_max') {
      nextPlayer.resources[r.id] = Math.min(r.maxCap, Math.max(nextMax, r.startingAmount) + (r.scalingMaxPerTurn === 0 ? r.gainPerTurn : 0));
      if (r.scalingMaxPerTurn > 0) {
        nextPlayer.resources[r.id] = nextMax;
      } else {
        nextPlayer.resources[r.id] = Math.min(r.maxCap, r.gainPerTurn || nextMax);
      }
    } else if (r.resetMode === 'add_carryover') {
      nextPlayer.resources[r.id] = Math.min(r.maxCap, (nextPlayer.resources[r.id] ?? 0) + r.gainPerTurn);
    } else if (r.resetMode === 'reset_to_start') {
      nextPlayer.resources[r.id] = r.startingAmount;
    }
  }

  grantResourceReward(nextPlayer, 'on_turn_start', ruleset, match);

  // Draw cards
  for (let i = 0; i < ruleset.drawPerTurn; i++) {
    if (nextPlayer.deck.length === 0 || nextPlayer.hand.length >= ruleset.maxHandSize) break;
    const card = nextPlayer.deck.shift();
    if (card) nextPlayer.hand.push(card);
  }

  appendLog(match, 'system', `Turn ${match.turn}: ${nextPlayer.name}'s Turn`, 'turn');

  // Process turn start statuses, delayed trap instants, & turn_start abilities
  processTurnStartStatuses(nextPlayer, ruleset, world.settings, match);
  checkHiddenInstants('turn_delay', nextSide, match, world, ruleset, rng);
  for (const unit of [...nextPlayer.board]) {
    if (unit.currentHp > 0) {
      triggerUnitAbilities('turn_start', unit, nextSide, undefined, match, world, ruleset, rng);
    }
  }

  evaluateAutoSynergies(nextSide, match, world, ruleset, rng);
  cleanupDefeatedUnits(match, world, ruleset, rng);
  checkWinCondition(match, ruleset);
  return match;
}

export function getUnitEffectiveStatsSnapshot(unit: BattleUnit, world: WorldData): Record<string, number> {
  const out: Record<string, number> = {};
  for (const s of world.settings.stats) {
    out[s.id] = getUnitEffectiveStat(unit, s.id, world.settings, unit.stats[s.id] ?? 0);
  }
  return out;
}

export function isUnitTapped(
  unit: BattleUnit,
  ruleset: BattleRuleset,
  match: MatchState
): { tapped: boolean; reason?: string } {
  if (ruleset.summoningSickness && unit.summonedTurn === match.turn) {
    return { tapped: true, reason: 'Summoning Sickness' };
  }
  if (unit.hasUsedAbilityThisTurn) {
    return { tapped: true, reason: 'Used Ability' };
  }
  if (unit.hasAttackedThisTurn) {
    return { tapped: true, reason: 'Attacked' };
  }
  return { tapped: false };
}

export function hasAnyAvailableAction(
  match: MatchState,
  side: 'player' | 'opponent',
  ruleset: BattleRuleset,
  world: WorldData
): boolean {
  if (match.winner || match.activeSide !== side) return false;
  const owner = side === 'player' ? match.player : match.opponent;
  const enemy = side === 'player' ? match.opponent : match.player;

  // 1. Any playable card in hand?
  for (const card of owner.hand) {
    if (!canPayPlayCosts(owner, card.playCosts, ruleset).ok) continue;

    if (card.cardKind === 'equipment') {
      if (ruleset.allowEquipmentCards && world.settings.featureToggles.equipment && owner.board.length > 0) {
        return true;
      }
      continue;
    }

    if (card.cardKind === 'instant') {
      if (ruleset.allowInstantCards !== false && world.settings.featureToggles.instants !== false) {
        return true;
      }
      continue;
    }

    if (
      ruleset.allowEvolutionInBattle &&
      world.settings.featureToggles.evolutions &&
      card.evolvesFromId &&
      owner.board.some((u) => u.entityId === card.evolvesFromId)
    ) {
      return true;
    }

    if (card.cardKind === 'pet' && (!ruleset.allowPetCards || !world.settings.featureToggles.pets)) {
      continue;
    }

    if (owner.board.length < ruleset.maxBoardUnits) {
      return true;
    }
  }

  // 2. Any unit able to attack a valid target?
  const hasEnemyUnitTarget =
    ruleset.boardMode === 'active_bench'
      ? enemy.board.some((u) => u.isActiveSlot)
      : enemy.board.length > 0;
  const hasTaunt = enemy.board.some((u) => unitHasTaunt(u, world.settings));
  const canAttackDirect =
    ruleset.allowDirectPlayerAttack && !hasTaunt;

  if (hasEnemyUnitTarget || canAttackDirect) {
    for (const unit of owner.board) {
      if (canUnitAttack(unit, ruleset, match, world).ok) {
        return true;
      }
    }
  }

  // 3. Any unit with a usable activated ability?
  if (world.settings.featureToggles.abilities) {
    for (const unit of owner.board) {
      if (unit.hasUsedAbilityThisTurn) continue;
      if (isUnitActionBlocked(unit, 'ability', world.settings)) continue;
      const allAbilities = [...unit.abilities, ...unit.attachedEquipment.flatMap((eq) => eq.abilities)];
      for (const ab of allAbilities) {
        if (ab.trigger !== 'activated') continue;
        if ((unit.abilityCooldowns[ab.id] ?? 0) > 0) continue;
        if (!evaluateCondition(ab.condition, unit, owner, match)) continue;
        const canPayAb = Object.entries(ab.resourceCosts).every(([resId, cost]) => {
          if (cost <= 0 || !ruleset.resources.some((r) => r.id === resId)) return true;
          return (owner.resources[resId] ?? 0) >= cost;
        });
        if (canPayAb) return true;
      }
    }
  }

  return false;
}
