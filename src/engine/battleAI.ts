import type { BattleRuleset, MatchState, WorldData } from '../types';
import {
  attackTarget,
  canUnitAttack,
  endTurn,
  playCardFromHand,
  toggleDesignatedBlocker,
  triggerActivatedSynergy,
  useActivatedAbility,
} from './battleEngine';
import {
  getReadyActivatedSynergies,
  getUnitRoleStat,
  isUnitActionBlocked,
  unitHasTaunt,
} from './abilityEngine';

export function performAITurnStep(
  match: MatchState,
  aiSide: 'player' | 'opponent',
  ruleset: BattleRuleset,
  world: WorldData,
  rng: () => number = Math.random
): { match: MatchState; endedTurn: boolean } {
  if (match.winner || match.activeSide !== aiSide) {
    return { match, endedTurn: true };
  }
  if (match.pendingBlock || match.pendingChoice) {
    return { match, endedTurn: false };
  }

  const aiPlayer = aiSide === 'player' ? match.player : match.opponent;
  const humanPlayer = aiSide === 'player' ? match.opponent : match.player;

  // 0. Trigger any ready Activated Synergies
  const readySynergies = getReadyActivatedSynergies(match, aiSide, world);
  if (readySynergies.length > 0) {
    const res = triggerActivatedSynergy(match, aiSide, readySynergies[0].id, ruleset, world, rng);
    if (!res.error) return { match: res.match, endedTurn: false };
  }

  // 1. Try evolving or playing affordable cards from hand
  for (const card of aiPlayer.hand) {
    const canAfford = ruleset.resources.every(
      (r) => (card.playCosts[r.id] ?? 0) <= (aiPlayer.resources[r.id] ?? 0)
    );
    if (!canAfford) continue;

    if (card.cardKind === 'instant') {
      const targetEnemyId = humanPlayer.board[0]?.instanceId;
      const res = playCardFromHand(match, aiSide, card.instanceId, ruleset, world, targetEnemyId, rng);
      if (!res.error) return { match: res.match, endedTurn: false };
      continue;
    }

    if (card.cardKind === 'equipment') {
      if (aiPlayer.board.length === 0) continue;
      const targetUnit = aiPlayer.board[0];
      const res = playCardFromHand(match, aiSide, card.instanceId, ruleset, world, targetUnit.instanceId, rng);
      if (!res.error) return { match: res.match, endedTurn: false };
    } else if (card.evolvesFromId && ruleset.allowEvolutionInBattle) {
      const base = aiPlayer.board.find((u) => u.entityId === card.evolvesFromId);
      if (base) {
        const res = playCardFromHand(match, aiSide, card.instanceId, ruleset, world, base.instanceId, rng);
        if (!res.error) return { match: res.match, endedTurn: false };
      }
    }

    if (aiPlayer.board.length < ruleset.maxBoardUnits && card.cardKind !== 'equipment') {
      const targetEnemyId = humanPlayer.board[0]?.instanceId;
      const res = playCardFromHand(match, aiSide, card.instanceId, ruleset, world, targetEnemyId, rng);
      if (!res.error) return { match: res.match, endedTurn: false };
    }
  }

  // 2. Try activated abilities
  for (const unit of aiPlayer.board) {
    if (isUnitActionBlocked(unit, 'ability', world.settings)) continue;
    const allAbilities = [...unit.abilities, ...unit.attachedEquipment.flatMap((eq) => eq.abilities)];
    for (const ab of allAbilities) {
      if (ab.trigger !== 'activated') continue;
      if ((unit.abilityCooldowns[ab.id] ?? 0) > 0) continue;
      const targetEnemyId = humanPlayer.board[0]?.instanceId;
      const res = useActivatedAbility(match, aiSide, unit.instanceId, ab.id, ruleset, world, targetEnemyId, rng);
      if (!res.error) return { match: res.match, endedTurn: false };
    }
  }

  // 3. Try attacking with ready units
  for (const unit of aiPlayer.board) {
    const check = canUnitAttack(unit, ruleset, match, world);
    if (!check.ok) continue;

    const tauntTargets = humanPlayer.board.filter((u) => unitHasTaunt(u, world.settings));
    const attackableUnits =
      ruleset.boardMode === 'active_bench'
        ? humanPlayer.board.filter((u) => u.isActiveSlot)
        : tauntTargets.length > 0
          ? tauntTargets
          : humanPlayer.board;

    if (
      ruleset.allowDirectPlayerAttack &&
      ruleset.winCondition !== 'ko_count' &&
      ruleset.winCondition !== 'eliminate_all_units' &&
      tauntTargets.length === 0 &&
      (humanPlayer.board.length === 0 ||
        (ruleset.winCondition === 'resource_threshold' && rng() < 0.6) ||
        humanPlayer.hp <= getUnitRoleStat(unit, 'attack', world.settings, 1))
    ) {
      const res = attackTarget(match, aiSide, unit.instanceId, 'player', ruleset, world, rng);
      if (!res.error) return { match: res.match, endedTurn: false };
    }

    if (attackableUnits.length > 0) {
      // Pick weakest or highest priority target
      const sorted = [...attackableUnits].sort((a, b) => a.currentHp - b.currentHp);
      const res = attackTarget(match, aiSide, unit.instanceId, sorted[0].instanceId, ruleset, world, rng);
      if (!res.error) return { match: res.match, endedTurn: false };
    } else if (ruleset.allowDirectPlayerAttack) {
      const res = attackTarget(match, aiSide, unit.instanceId, 'player', ruleset, world, rng);
      if (!res.error) return { match: res.match, endedTurn: false };
    }
  }

  // 3.5. In designated blocker mode, designate the tankiest non-blocker unit before ending turn
  if (
    ruleset.blockingEnabled !== false &&
    ruleset.blockingMode === 'designated' &&
    aiPlayer.board.length > 0 &&
    !aiPlayer.board.some((u) => u.isDesignatedBlocker)
  ) {
    const tank = [...aiPlayer.board].sort((a, b) => b.currentHp - a.currentHp)[0];
    if (tank) {
      const res = toggleDesignatedBlocker(match, aiSide, tank.instanceId, ruleset);
      if (!res.error) return { match: res.match, endedTurn: false };
    }
  }

  // 4. End AI turn
  return { match: endTurn(match, ruleset, world, rng), endedTurn: true };
}

export function runFullAITurn(
  match: MatchState,
  aiSide: 'player' | 'opponent',
  ruleset: BattleRuleset,
  world: WorldData,
  rng: () => number = Math.random
): MatchState {
  let current = match;
  const collectedFx: NonNullable<MatchState['recentFx']> = [];
  const collectedEvents: NonNullable<MatchState['recentEvents']> = [];
  const collectedSynergyFx: NonNullable<MatchState['recentSynergyFx']> = [];
  for (let steps = 0; steps < 25; steps++) {
    if (current.winner || current.activeSide !== aiSide || current.pendingBlock || current.pendingChoice) break;
    const res = performAITurnStep(current, aiSide, ruleset, world, rng);
    current = res.match;
    if (current.recentFx?.length) collectedFx.push(...current.recentFx);
    if (current.recentEvents?.length) collectedEvents.push(...current.recentEvents);
    if (current.recentSynergyFx?.length) collectedSynergyFx.push(...current.recentSynergyFx);
    if (res.endedTurn) break;
  }
  return {
    ...current,
    recentFx: collectedFx,
    recentEvents: collectedEvents,
    recentSynergyFx: collectedSynergyFx,
  };
}
