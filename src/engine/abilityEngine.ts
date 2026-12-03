import type {
  AbilityCondition,
  AbilityDef,
  AbilityEffect,
  ActiveStatusInstance,
  BattleCardInstance,
  BattlePendingChoice,
  BattleRuleset,
  BattleUnit,
  CardKind,
  CombatLogEntry,
  MatchState,
  PlayerBattleState,
  StatBattleRole,
  StatDef,
  StatusBehavior,
  StatusDef,
  WorldData,
  WorldSettings,
} from '../types';
import { deepClone, makeId } from '../utils/id';

export interface SourceAttributionMeta {
  sourceCardName?: string;
  sourceCardKind?: CardKind | 'token';
  sourceEquipmentName?: string;
  hostCardName?: string;
}

export function pushToGraveyard(
  player: PlayerBattleState,
  card: BattleCardInstance,
  turn: number
): void {
  const order = player.graveyard.length + 1;
  player.graveyard.push({
    ...card,
    discardOrder: order,
    discardedTurn: turn,
  });
}

export function createUnitFromCardInstance(
  card: BattleCardInstance,
  turn: number,
  world: WorldData,
  isActiveSlot: boolean
): BattleUnit {
  const hpStatId = findStatIdByRole(world.settings.stats, 'health') ?? 'stat_hp';
  const maxHp = Math.max(1, card.stats[hpStatId] ?? 10);
  return {
    instanceId: card.instanceId,
    cardKind: card.cardKind === 'pet' ? 'pet' : 'character',
    entityId: card.entityId,
    variationId: card.variationId,
    setId: card.setId,
    name: card.name,
    image: card.image,
    tokenIcon: card.tokenIcon,
    tokenColor: card.tokenColor,
    battler2D: card.battler2D,
    rarityId: card.rarityId,
    elementId: card.elementId,
    classId: card.classId,
    raceId: card.raceId,
    traitIds: [...card.traitIds],
    currentHp: maxHp,
    maxHp,
    stats: { ...card.stats },
    baseStats: { ...card.stats },
    abilities: deepClone(card.abilities),
    abilityCooldowns: {},
    attachedEquipment: [],
    statuses: [],
    summonedTurn: turn,
    hasAttackedThisTurn: false,
    hasUsedAbilityThisTurn: false,
    isActiveSlot,
    evolutionStage: card.evolutionStage ?? 1,
  };
}

export function findStatIdByRole(statDefs: StatDef[], role: StatBattleRole): string | undefined {
  return statDefs.find((s) => s.battleRole === role)?.id;
}

export function getUnitEffectiveStat(
  unit: BattleUnit,
  statId: string | undefined,
  settings: WorldSettings,
  fallback = 0
): number {
  if (!statId) return fallback;
  let value = unit.stats[statId] ?? fallback;
  if (!settings.featureToggles.statuses) return Math.max(0, Math.round(value));

  for (const active of unit.statuses) {
    const def = settings.statuses.find((s) => s.id === active.statusId);
    if (!def) continue;
    for (const beh of def.behaviors) {
      if (beh.type === 'stat_modifier' && beh.statId === statId) {
        const delta = beh.isPercent ? (value * beh.amount) / 100 : beh.amount;
        value += delta * active.stacks;
      }
    }
  }
  return Math.max(0, Math.round(value));
}

export function getUnitRoleStat(
  unit: BattleUnit,
  role: StatBattleRole,
  settings: WorldSettings,
  fallback: number
): number {
  const statId = findStatIdByRole(settings.stats, role);
  return getUnitEffectiveStat(unit, statId, settings, fallback);
}

export function getUnitStatusBehaviors(
  unit: BattleUnit,
  settings: WorldSettings
): Array<{ instance: ActiveStatusInstance; def: StatusDef; behavior: StatusBehavior }> {
  if (!settings.featureToggles.statuses) return [];
  const results: Array<{ instance: ActiveStatusInstance; def: StatusDef; behavior: StatusBehavior }> = [];
  for (const inst of unit.statuses) {
    const def = settings.statuses.find((s) => s.id === inst.statusId);
    if (!def) continue;
    for (const beh of def.behaviors) {
      results.push({ instance: inst, def, behavior: beh });
    }
  }
  return results;
}

export function isUnitActionBlocked(
  unit: BattleUnit,
  action: 'attack' | 'ability',
  settings: WorldSettings
): boolean {
  for (const { behavior } of getUnitStatusBehaviors(unit, settings)) {
    if (behavior.type === 'prevent_action') {
      if (action === 'attack' && behavior.blocksAttack) return true;
      if (action === 'ability' && behavior.blocksAbility) return true;
    }
  }
  return false;
}

export function isUnitUntargetable(unit: BattleUnit, settings: WorldSettings): boolean {
  return getUnitStatusBehaviors(unit, settings).some((b) => b.behavior.type === 'untargetable');
}

export function unitHasTaunt(unit: BattleUnit, settings: WorldSettings): boolean {
  return getUnitStatusBehaviors(unit, settings).some((b) => b.behavior.type === 'force_target');
}

export function getUnitLifestealPct(unit: BattleUnit, settings: WorldSettings): number {
  return getUnitStatusBehaviors(unit, settings).reduce((acc, b) => {
    return b.behavior.type === 'lifesteal_pct' ? acc + b.behavior.percent : acc;
  }, 0);
}

export function removeUntargetableOnAttack(unit: BattleUnit, settings: WorldSettings): void {
  if (!settings.featureToggles.statuses) return;
  unit.statuses = unit.statuses.filter((inst) => {
    const def = settings.statuses.find((s) => s.id === inst.statusId);
    if (!def) return true;
    return !def.behaviors.some((b) => b.type === 'untargetable');
  });
}

export function appendLog(
  match: MatchState,
  side: 'player' | 'opponent' | 'system',
  text: string,
  kind: CombatLogEntry['kind'] = 'info',
  meta?: SourceAttributionMeta
): void {
  match.log.push({
    id: makeId('log'),
    turn: match.turn,
    side,
    text,
    kind,
    ...(meta?.sourceCardName ? { sourceCardName: meta.sourceCardName } : {}),
    ...(meta?.sourceCardKind ? { sourceCardKind: meta.sourceCardKind } : {}),
    ...(meta?.sourceEquipmentName ? { sourceEquipmentName: meta.sourceEquipmentName } : {}),
    ...(meta?.hostCardName ? { hostCardName: meta.hostCardName } : {}),
  });
}

function formatOriginPrefix(sourceUnit: BattleUnit, meta?: SourceAttributionMeta): string {
  if (meta?.sourceEquipmentName) {
    return `${meta.sourceEquipmentName} (on ${meta.hostCardName ?? sourceUnit.name})`;
  }
  return meta?.sourceCardName ?? sourceUnit.name;
}

export function applyStatusToUnit(
  unit: BattleUnit,
  statusId: string,
  durationOverride: number | undefined,
  settings: WorldSettings,
  match: MatchState
): void {
  if (!settings.featureToggles.statuses) return;
  const def = settings.statuses.find((s) => s.id === statusId);
  if (!def) return;

  const duration = Math.max(1, durationOverride && durationOverride > 0 ? durationOverride : def.defaultDuration);
  const shieldBehavior = def.behaviors.find((b) => b.type === 'shield_absorb');
  const existing = unit.statuses.find((s) => s.statusId === statusId);

  if (existing) {
    if (def.stackable) {
      existing.stacks += 1;
      existing.remainingTurns = Math.max(existing.remainingTurns, duration);
    } else {
      existing.remainingTurns = Math.max(existing.remainingTurns, duration);
      if (shieldBehavior && shieldBehavior.type === 'shield_absorb') {
        existing.shieldRemaining = shieldBehavior.amount;
      }
    }
  } else {
    unit.statuses.push({
      id: makeId('ast'),
      statusId,
      remainingTurns: duration,
      stacks: 1,
      shieldRemaining: shieldBehavior && shieldBehavior.type === 'shield_absorb' ? shieldBehavior.amount : undefined,
    });
  }

  appendLog(match, 'system', `${unit.name} gained ${def.name} (${duration}t).`, 'status');
}

export function applyDamageToUnit(
  target: BattleUnit,
  rawAmount: number,
  settings: WorldSettings,
  match: MatchState,
  ignoreDefense = false
): number {
  let damage = Math.max(0, rawAmount);

  // Damage taken multiplier from custom statuses
  for (const { behavior } of getUnitStatusBehaviors(target, settings)) {
    if (behavior.type === 'damage_taken_mult') {
      damage = Math.round(damage * behavior.multiplier);
    }
  }

  if (!ignoreDefense) {
    const defStat = getUnitRoleStat(target, 'defense', settings, 0);
    damage = Math.max(1, damage - Math.floor(defStat * 0.5));
  }

  // Absorb via active shield statuses
  for (const inst of target.statuses) {
    if (inst.shieldRemaining && inst.shieldRemaining > 0 && damage > 0) {
      const absorbed = Math.min(inst.shieldRemaining, damage);
      inst.shieldRemaining -= absorbed;
      damage -= absorbed;
      appendLog(match, 'system', `${target.name}'s shield absorbed ${absorbed} damage.`, 'status');
    }
  }
  target.statuses = target.statuses.filter(
    (inst) => inst.shieldRemaining === undefined || inst.shieldRemaining > 0
  );

  const dealt = Math.min(target.currentHp, Math.max(0, damage));
  target.currentHp -= dealt;
  return dealt;
}

export function evaluateCondition(
  condition: AbilityCondition,
  sourceUnit: BattleUnit,
  ownerPlayer: PlayerBattleState,
  match: MatchState
): boolean {
  switch (condition.kind) {
    case 'always':
      return true;
    case 'self_hp_below_pct': {
      const pct = Number(condition.value) || 50;
      return sourceUnit.maxHp > 0 && (sourceUnit.currentHp / sourceUnit.maxHp) * 100 <= pct;
    }
    case 'has_element':
      return sourceUnit.elementId === String(condition.value);
    case 'has_class':
      return sourceUnit.classId === String(condition.value);
    case 'has_race':
      return sourceUnit.raceId === String(condition.value);
    case 'has_trait':
      return sourceUnit.traitIds.includes(String(condition.value));
    case 'board_count_gte':
      return ownerPlayer.board.length >= (Number(condition.value) || 1);
    case 'has_pet_or_equip': {
      const hasEquip = sourceUnit.attachedEquipment.length > 0;
      const hasPet = ownerPlayer.board.some((u) => u.cardKind === 'pet');
      return hasEquip || hasPet;
    }
    case 'resource_gte': {
      const resId = condition.resourceId || '';
      const needed = Number(condition.value) || 0;
      return (ownerPlayer.resources[resId] ?? 0) >= needed;
    }
    default:
      void match;
      return true;
  }
}

export function processTurnStartStatuses(
  owner: PlayerBattleState,
  ruleset: BattleRuleset,
  settings: WorldSettings,
  match: MatchState
): BattleUnit[] {
  const defeated: BattleUnit[] = [];
  if (!settings.featureToggles.statuses) return defeated;

  for (const unit of owner.board) {
    for (const inst of unit.statuses) {
      const def = settings.statuses.find((s) => s.id === inst.statusId);
      if (!def) continue;
      for (const beh of def.behaviors) {
        if (beh.type === 'damage_over_time') {
          const dmg = beh.isPercentMaxHp
            ? Math.max(1, Math.round((unit.maxHp * beh.amount * inst.stacks) / 100))
            : beh.amount * inst.stacks;
          const dealt = applyDamageToUnit(unit, dmg, settings, match, true);
          appendLog(match, owner.side, `${unit.name} took ${dealt} ${def.name} damage.`, 'status');
        } else if (beh.type === 'heal_over_time') {
          const heal = beh.isPercentMaxHp
            ? Math.max(1, Math.round((unit.maxHp * beh.amount * inst.stacks) / 100))
            : beh.amount * inst.stacks;
          const actual = Math.min(unit.maxHp - unit.currentHp, heal);
          unit.currentHp += actual;
          if (actual > 0) {
            appendLog(match, owner.side, `${unit.name} healed ${actual} HP from ${def.name}.`, 'heal');
          }
        } else if (beh.type === 'resource_per_turn') {
          const resDef = ruleset.resources.find((r) => r.id === beh.resourceId);
          const cap = resDef ? owner.resourceMax[resDef.id] ?? resDef.maxCap : 999;
          const prev = owner.resources[beh.resourceId] ?? 0;
          owner.resources[beh.resourceId] = Math.max(0, Math.min(cap, prev + beh.amount * inst.stacks));
          appendLog(
            match,
            owner.side,
            `${def.name} changed ${resDef?.name ?? beh.resourceId} by ${beh.amount * inst.stacks}.`,
            'resource'
          );
        }
      }
    }

    if (unit.currentHp <= 0) {
      defeated.push(unit);
    }

    // Tick down durations
    unit.statuses = unit.statuses
      .map((s) => ({ ...s, remainingTurns: s.remainingTurns - 1 }))
      .filter((s) => s.remainingTurns > 0);
  }

  return defeated;
}

function getEffectiveTargetEnemies(
  enemyBoard: BattleUnit[],
  settings: WorldSettings
): BattleUnit[] {
  const targetable = enemyBoard.filter((u) => !isUnitUntargetable(u, settings));
  return targetable.length > 0 ? targetable : enemyBoard;
}

function resolveEffect(
  effect: AbilityEffect,
  sourceUnit: BattleUnit,
  ownerSide: 'player' | 'opponent',
  chosenTargetId: string | undefined,
  match: MatchState,
  world: WorldData,
  ruleset: BattleRuleset,
  rng: () => number,
  tokenSpawnDepth = 0,
  sourceMeta?: SourceAttributionMeta
): void {
  const settings = world.settings;
  const owner = ownerSide === 'player' ? match.player : match.opponent;
  const enemy = ownerSide === 'player' ? match.opponent : match.player;
  const enemySide: 'player' | 'opponent' = ownerSide === 'player' ? 'opponent' : 'player';
  const originLabel = formatOriginPrefix(sourceUnit, sourceMeta);
  const attributionMeta: SourceAttributionMeta = sourceMeta ?? {
    sourceCardName: sourceUnit.name,
    sourceCardKind: sourceUnit.cardKind,
  };

  let computedAmount = effect.amount;
  if (effect.scaleByStatId) {
    const scaleStat = getUnitEffectiveStat(sourceUnit, effect.scaleByStatId, settings, 0);
    computedAmount += Math.round(scaleStat * (effect.scaleMultiplier ?? 1));
  }

  // Player-targeted effects
  if (effect.type === 'gain_resource' || effect.type === 'drain_resource') {
    const targetPlayer = effect.target === 'enemy_player' ? enemy : owner;
    const resId = effect.resourceId || ruleset.resources[0]?.id;
    if (!resId) return;
    const resDef = ruleset.resources.find((r) => r.id === resId);
    const maxCap = resDef ? Math.max(targetPlayer.resourceMax[resId] ?? resDef.maxCap, resDef.maxCap) : 999;
    const delta = effect.type === 'gain_resource' ? computedAmount : -computedAmount;
    targetPlayer.resources[resId] = Math.max(0, Math.min(maxCap, (targetPlayer.resources[resId] ?? 0) + delta));
    appendLog(
      match,
      ownerSide,
      `${originLabel}: ${targetPlayer.name} ${delta >= 0 ? 'gained' : 'lost'} ${Math.abs(delta)} ${resDef?.name ?? resId}.`,
      'resource',
      attributionMeta
    );
    return;
  }

  if (effect.type === 'draw_cards') {
    const targetPlayer = effect.target === 'enemy_player' ? enemy : owner;
    let drawn = 0;
    for (let i = 0; i < computedAmount; i++) {
      if (targetPlayer.deck.length === 0 || targetPlayer.hand.length >= ruleset.maxHandSize) break;
      const top = targetPlayer.deck.shift();
      if (top) {
        targetPlayer.hand.push(top);
        drawn++;
      }
    }
    if (drawn > 0) {
      appendLog(match, ownerSide, `${originLabel}: ${targetPlayer.name} drew ${drawn} card(s).`, 'info', attributionMeta);
    }
    return;
  }

  if (effect.type === 'discard_cards') {
    const targetSide: 'player' | 'opponent' =
      effect.target === 'friendly_player' ? ownerSide : ownerSide === 'player' ? 'opponent' : 'player';
    const targetPlayer = targetSide === 'player' ? match.player : match.opponent;
    const discardedNames: string[] = [];
    for (let i = 0; i < computedAmount; i++) {
      if (targetPlayer.hand.length === 0) break;
      const idx = Math.floor(rng() * targetPlayer.hand.length);
      const [removed] = targetPlayer.hand.splice(idx, 1);
      if (removed) {
        pushToGraveyard(targetPlayer, removed, match.turn);
        discardedNames.push(removed.name);
        if (!match.recentEvents) match.recentEvents = [];
        match.recentEvents.push({
          id: makeId('ev'),
          kind: 'discard',
          side: targetSide,
          cardName: removed.name,
          sourceCardName: originLabel,
          createdAt: Date.now(),
        });
      }
    }
    if (discardedNames.length > 0) {
      appendLog(
        match,
        ownerSide,
        `${originLabel}: ${targetPlayer.name} discarded ${discardedNames.join(', ')}.`,
        'discard',
        attributionMeta
      );
    }
    return;
  }

  if (
    effect.type === 'revive_from_graveyard' ||
    effect.type === 'search_deck_discard' ||
    effect.type === 'search_deck_play'
  ) {
    const count = Math.max(1, Math.round(computedAmount || 1));
    const sourceOwner: 'player' | 'opponent' =
      effect.deckSource === 'self'
        ? ownerSide
        : effect.deckSource === 'opponent'
          ? enemySide
          : effect.type === 'search_deck_discard'
            ? (effect.target === 'friendly_player' || effect.target === 'self' ? ownerSide : enemySide)
            : ownerSide;
    const sourcePlayer = sourceOwner === 'player' ? match.player : match.opponent;
    const sourceZone: 'graveyard' | 'deck' = effect.type === 'revive_from_graveyard' ? 'graveyard' : 'deck';
    const dest = effect.reviveDestination ?? 'board';
    const playSide = effect.forcePlaySide ?? (sourceOwner === ownerSide ? 'caster' : 'owner');

    let candidates: BattleCardInstance[] = [];
    if (sourceZone === 'graveyard') {
      candidates =
        dest === 'board'
          ? sourcePlayer.graveyard.filter((c) => c.cardKind !== 'equipment')
          : [...sourcePlayer.graveyard];
    } else if (effect.type === 'search_deck_play') {
      candidates = sourcePlayer.deck.filter((c) => c.cardKind !== 'equipment');
    } else {
      candidates = [...sourcePlayer.deck];
    }

    if (candidates.length === 0) {
      appendLog(
        match,
        ownerSide,
        `${originLabel}: No eligible cards found in ${sourcePlayer.name}'s ${sourceZone}.`,
        'info',
        attributionMeta
      );
      return;
    }

    const pickCount = Math.min(count, candidates.length);
    // Human-controlled action -> prompt with full-card selection modal
    const isHumanActor = match.mode === 'hotseat' || ownerSide === 'player';
    if (isHumanActor && !match.pendingChoice) {
      const choice: BattlePendingChoice = {
        id: makeId('choice'),
        side: ownerSide,
        kind: effect.type,
        sourceZone,
        sourceOwner,
        sourceCardName: attributionMeta.sourceCardName ?? sourceUnit.name,
        sourceEquipmentName: attributionMeta.sourceEquipmentName,
        hostCardName: attributionMeta.hostCardName,
        abilityName: effect.type.replace(/_/g, ' '),
        prompt:
          effect.type === 'revive_from_graveyard'
            ? `Choose ${pickCount} card(s) from ${sourcePlayer.name}'s graveyard to revive (${dest}):`
            : effect.type === 'search_deck_discard'
              ? `Choose ${pickCount} card(s) from ${sourcePlayer.name}'s deck to discard:`
              : `Choose ${pickCount} card(s) from ${sourcePlayer.name}'s deck to play:`,
        minSelect: 1,
        maxSelect: pickCount,
        reviveDestination: dest,
        forcePlaySide: playSide,
        candidates: deepClone(candidates),
      };
      match.pendingChoice = choice;
      return;
    }

    // AI auto-selection (most recently discarded or highest total stats)
    const ranked =
      sourceZone === 'graveyard'
        ? [...candidates].reverse()
        : [...candidates].sort((a, b) => {
            const sa = Object.values(a.stats).reduce((s, v) => s + v, 0);
            const sb = Object.values(b.stats).reduce((s, v) => s + v, 0);
            return sb - sa;
          });
    const chosenIds = ranked.slice(0, pickCount).map((c) => c.instanceId);
    executeChoiceAction(
      match,
      {
        id: makeId('auto'),
        side: ownerSide,
        kind: effect.type,
        sourceZone,
        sourceOwner,
        sourceCardName: attributionMeta.sourceCardName ?? sourceUnit.name,
        sourceEquipmentName: attributionMeta.sourceEquipmentName,
        hostCardName: attributionMeta.hostCardName,
        abilityName: effect.type.replace(/_/g, ' '),
        prompt: '',
        minSelect: 1,
        maxSelect: pickCount,
        reviveDestination: dest,
        forcePlaySide: playSide,
        candidates,
      },
      chosenIds,
      ruleset,
      world,
      rng
    );
    return;
  }

  if (effect.type === 'summon_token') {
    if (owner.board.length >= ruleset.maxBoardUnits) return;
    const hpStat = settings.stats.find((s) => s.battleRole === 'health');
    const atkStat = settings.stats.find((s) => s.battleRole === 'attack');
    const defStat = settings.stats.find((s) => s.battleRole === 'defense');

    const tokenStats: Record<string, number> = {};
    for (const s of settings.stats) {
      if (effect.tokenStats && effect.tokenStats[s.id] !== undefined) {
        tokenStats[s.id] = Math.max(0, effect.tokenStats[s.id]);
      } else if (hpStat && s.id === hpStat.id) {
        tokenStats[s.id] = Math.max(1, effect.tokenHp ?? s.defaultValue);
      } else if (atkStat && s.id === atkStat.id) {
        tokenStats[s.id] = Math.max(0, effect.tokenAtk ?? s.defaultValue);
      } else if (defStat && s.id === defStat.id) {
        tokenStats[s.id] = Math.max(0, effect.tokenDef ?? s.defaultValue);
      } else {
        tokenStats[s.id] = s.defaultValue;
      }
    }

    const tokenHp = hpStat
      ? Math.max(1, tokenStats[hpStat.id] ?? effect.tokenHp ?? 4)
      : Math.max(1, effect.tokenHp ?? (computedAmount || 4));

    const token: BattleUnit = {
      instanceId: makeId('tok'),
      cardKind: 'token',
      entityId: 'token',
      variationId: settings.variations[0]?.id ?? 'var_std',
      name: effect.tokenName || 'Spirit Token',
      image: effect.tokenImage,
      tokenIcon: effect.tokenIcon,
      tokenColor: effect.tokenColor,
      rarityId: settings.rarities[0]?.id ?? 'rar_common',
      traitIds: [],
      currentHp: tokenHp,
      maxHp: tokenHp,
      stats: tokenStats,
      baseStats: { ...tokenStats },
      abilities: deepClone(effect.tokenAbilities ?? []),
      abilityCooldowns: {},
      attachedEquipment: [],
      statuses: [],
      summonedTurn: match.turn,
      hasAttackedThisTurn: false,
      hasUsedAbilityThisTurn: false,
      isActiveSlot: owner.board.length === 0,
      evolutionStage: 1,
    };
    owner.board.push(token);

    const statNotes = settings.stats
      .slice(0, 3)
      .map((s) => `${s.shortLabel} ${tokenStats[s.id] ?? 0}`)
      .join('/');
    appendLog(
      match,
      ownerSide,
      `${originLabel} summoned ${token.name}${statNotes ? ` (${statNotes})` : ''}.`,
      'summon',
      attributionMeta
    );

    if (tokenSpawnDepth < 2 && token.abilities.length > 0) {
      triggerUnitAbilities('on_play', token, ownerSide, chosenTargetId, match, world, ruleset, rng, tokenSpawnDepth + 1);
    }
    return;
  }

  // Handle direct enemy_player / friendly_player damage or heal
  if (effect.target === 'enemy_player' || effect.target === 'friendly_player') {
    const p = effect.target === 'enemy_player' ? enemy : owner;
    if (effect.type === 'damage') {
      p.hp = Math.max(0, p.hp - computedAmount);
      appendLog(match, ownerSide, `${originLabel} dealt ${computedAmount} damage to ${p.name}.`, 'damage', attributionMeta);
    } else if (effect.type === 'heal') {
      const gained = Math.min(p.maxHp - p.hp, computedAmount);
      p.hp += gained;
      appendLog(match, ownerSide, `${originLabel} healed ${p.name} for ${gained} HP.`, 'heal', attributionMeta);
    }
    return;
  }

  // Unit target resolution
  let targets: BattleUnit[] = [];
  const enemyPool = getEffectiveTargetEnemies(enemy.board, settings);

  switch (effect.target) {
    case 'self':
    case 'equipped_host':
      targets = [sourceUnit];
      break;
    case 'chosen_enemy': {
      const found = enemyPool.find((u) => u.instanceId === chosenTargetId);
      if (found) targets = [found];
      else if (enemyPool.length > 0) targets = [enemyPool[0]];
      break;
    }
    case 'random_enemy':
      if (enemyPool.length > 0) {
        targets = [enemyPool[Math.floor(rng() * enemyPool.length)]];
      }
      break;
    case 'all_enemies':
      targets = [...enemy.board];
      break;
    case 'chosen_ally': {
      const found = owner.board.find((u) => u.instanceId === chosenTargetId);
      targets = found ? [found] : [sourceUnit];
      break;
    }
    case 'all_allies':
      targets = [...owner.board];
      break;
  }

  for (const t of targets) {
    const isFriendlyTarget = owner.board.some((u) => u.instanceId === t.instanceId);
    switch (effect.type) {
      case 'damage': {
        const dealt = applyDamageToUnit(t, computedAmount, settings, match, false);
        if (isFriendlyTarget && t.currentHp <= 0) {
          t.selfDestroyed = true;
        }
        appendLog(match, ownerSide, `${originLabel} dealt ${dealt} damage to ${t.name}.`, 'damage', attributionMeta);
        break;
      }
      case 'heal': {
        const healed = Math.min(t.maxHp - t.currentHp, Math.max(0, computedAmount));
        t.currentHp += healed;
        appendLog(match, ownerSide, `${originLabel} healed ${t.name} for ${healed} HP.`, 'heal', attributionMeta);
        break;
      }
      case 'buff_stat':
      case 'debuff_stat': {
        const statId = effect.statId || findStatIdByRole(settings.stats, 'attack');
        if (!statId) break;
        const sign = effect.type === 'buff_stat' ? 1 : -1;
        t.stats[statId] = Math.max(0, (t.stats[statId] ?? 0) + sign * computedAmount);
        const hpStatId = findStatIdByRole(settings.stats, 'health');
        if (statId === hpStatId) {
          t.maxHp = Math.max(1, t.stats[statId]);
          t.currentHp = Math.min(t.maxHp, Math.max(1, t.currentHp + sign * computedAmount));
        }
        const statLabel = settings.stats.find((s) => s.id === statId)?.shortLabel ?? statId;
        appendLog(
          match,
          ownerSide,
          `${originLabel}: ${t.name} ${sign > 0 ? '+' : '-'}${computedAmount} ${statLabel}.`,
          'info',
          attributionMeta
        );
        break;
      }
      case 'apply_status': {
        if (effect.statusId) {
          applyStatusToUnit(t, effect.statusId, effect.durationTurns, settings, match);
        }
        break;
      }
      case 'destroy': {
        if (isFriendlyTarget) {
          t.selfDestroyed = true;
        }
        t.currentHp = 0;
        appendLog(
          match,
          ownerSide,
          t.selfDestroyed
            ? `${originLabel}: ${t.name} sacrificed itself!`
            : `${originLabel} destroyed ${t.name}!`,
          'ko',
          attributionMeta
        );
        break;
      }
      case 'trigger_evolve': {
        if (!ruleset.allowEvolutionInBattle) break;
        const nextForm = world.studio.cards.find((c) => c.evolvesFromId === t.entityId);
        if (nextForm) {
          const hpId = findStatIdByRole(settings.stats, 'health') ?? 'stat_hp';
          const oldMax = t.maxHp;
          t.entityId = nextForm.id;
          t.name = nextForm.name;
          t.image = nextForm.image ?? t.image;
          t.elementId = nextForm.elementId;
          t.classId = nextForm.classId;
          t.raceId = nextForm.raceId;
          t.traitIds = [...nextForm.traitIds];
          t.evolutionStage = nextForm.evolutionStage;
          t.stats = { ...nextForm.stats };
          t.maxHp = Math.max(1, nextForm.stats[hpId] ?? t.maxHp);
          t.currentHp = Math.min(t.maxHp, t.currentHp + Math.max(0, t.maxHp - oldMax));
          t.abilities = [...nextForm.abilities];
          appendLog(match, ownerSide, `${originLabel}: ${t.name} evolved mid-battle!`, 'evolve', attributionMeta);
        }
        break;
      }
    }
  }
}

export function executeChoiceAction(
  match: MatchState,
  choice: BattlePendingChoice,
  selectedInstanceIds: string[],
  ruleset: BattleRuleset,
  world: WorldData,
  rng: () => number = Math.random
): void {
  const sourcePlayer = choice.sourceOwner === 'player' ? match.player : match.opponent;
  const casterPlayer = choice.side === 'player' ? match.player : match.opponent;
  const meta: SourceAttributionMeta = {
    sourceCardName: choice.sourceCardName,
    sourceEquipmentName: choice.sourceEquipmentName,
    hostCardName: choice.hostCardName,
  };
  const originLabel = choice.sourceEquipmentName
    ? `${choice.sourceEquipmentName} (on ${choice.hostCardName ?? choice.sourceCardName})`
    : choice.sourceCardName;
  const selectedSet = new Set(selectedInstanceIds.slice(0, choice.maxSelect));

  if (choice.kind === 'revive_from_graveyard') {
    const dest = choice.reviveDestination ?? 'board';
    const picked = sourcePlayer.graveyard.filter((c) => selectedSet.has(c.instanceId));
    sourcePlayer.graveyard = sourcePlayer.graveyard.filter((c) => !selectedSet.has(c.instanceId));
    // Re-index discardOrder sequentially after extraction
    sourcePlayer.graveyard.forEach((c, idx) => {
      c.discardOrder = idx + 1;
    });

    for (const card of picked) {
      if (dest === 'hand') {
        if (casterPlayer.hand.length < ruleset.maxHandSize) {
          const cleanCard = { ...card, discardOrder: undefined, discardedTurn: undefined };
          casterPlayer.hand.push(cleanCard);
          appendLog(
            match,
            choice.side,
            `${originLabel} returned ${card.name} from graveyard to ${casterPlayer.name}'s hand.`,
            'info',
            meta
          );
        }
      } else {
        if (card.cardKind === 'equipment' || casterPlayer.board.length >= ruleset.maxBoardUnits) continue;
        const unit = createUnitFromCardInstance(
          card,
          match.turn,
          world,
          !casterPlayer.board.some((u) => u.isActiveSlot)
        );
        casterPlayer.board.push(unit);
        if (!match.recentEvents) match.recentEvents = [];
        match.recentEvents.push({
          id: makeId('ev'),
          kind: 'revive',
          side: choice.side,
          unitId: unit.instanceId,
          cardName: unit.name,
          sourceCardName: originLabel,
          createdAt: Date.now(),
        });
        appendLog(
          match,
          choice.side,
          `${originLabel} revived ${unit.name} onto ${casterPlayer.name}'s board!`,
          'summon',
          meta
        );
        triggerUnitAbilities('on_play', unit, choice.side, undefined, match, world, ruleset, rng);
      }
    }
    return;
  }

  if (choice.kind === 'search_deck_discard') {
    const picked = sourcePlayer.deck.filter((c) => selectedSet.has(c.instanceId));
    sourcePlayer.deck = sourcePlayer.deck.filter((c) => !selectedSet.has(c.instanceId));
    for (const card of picked) {
      pushToGraveyard(sourcePlayer, card, match.turn);
      if (!match.recentEvents) match.recentEvents = [];
      match.recentEvents.push({
        id: makeId('ev'),
        kind: 'discard',
        side: choice.sourceOwner,
        cardName: card.name,
        sourceCardName: originLabel,
        createdAt: Date.now(),
      });
      appendLog(
        match,
        choice.side,
        `${originLabel} discarded ${card.name} from ${sourcePlayer.name}'s deck.`,
        'discard',
        meta
      );
    }
    return;
  }

  if (choice.kind === 'search_deck_play') {
    const targetSide: 'player' | 'opponent' =
      choice.forcePlaySide === 'caster' ? choice.side : choice.sourceOwner;
    const targetPlayer = targetSide === 'player' ? match.player : match.opponent;
    const picked = sourcePlayer.deck.filter((c) => selectedSet.has(c.instanceId));
    sourcePlayer.deck = sourcePlayer.deck.filter((c) => !selectedSet.has(c.instanceId));
    for (const card of picked) {
      if (card.cardKind === 'equipment' || targetPlayer.board.length >= ruleset.maxBoardUnits) {
        pushToGraveyard(sourcePlayer, card, match.turn);
        continue;
      }
      const unit = createUnitFromCardInstance(
        card,
        match.turn,
        world,
        !targetPlayer.board.some((u) => u.isActiveSlot)
      );
      targetPlayer.board.push(unit);
      if (!match.recentEvents) match.recentEvents = [];
      match.recentEvents.push({
        id: makeId('ev'),
        kind: targetSide === 'opponent' ? 'opponent_play' : 'player_play',
        side: targetSide,
        unitId: unit.instanceId,
        cardName: unit.name,
        sourceCardName: originLabel,
        createdAt: Date.now(),
      });
      appendLog(
        match,
        choice.side,
        `${originLabel} forcibly played ${unit.name} from ${sourcePlayer.name}'s deck onto ${targetPlayer.name}'s board!`,
        'summon',
        meta
      );
      triggerUnitAbilities('on_play', unit, targetSide, undefined, match, world, ruleset, rng);
    }
  }
}

function recordAbilityVisualFx(
  ability: AbilityDef,
  sourceUnit: BattleUnit,
  ownerSide: 'player' | 'opponent',
  chosenTargetId: string | undefined,
  match: MatchState,
  world: WorldData
): void {
  if (!world.settings.featureToggles.abilityVisualEffects) return;
  if (!ability.visualEffect || ability.visualEffect.kind === 'none') return;

  const isHostile = ability.effects.some(
    (e) =>
      e.target === 'chosen_enemy' ||
      e.target === 'random_enemy' ||
      e.target === 'all_enemies' ||
      e.target === 'enemy_player'
  );
  const targetSide: 'player' | 'opponent' = isHostile
    ? ownerSide === 'player'
      ? 'opponent'
      : 'player'
    : ownerSide;

  if (!match.recentFx) match.recentFx = [];
  match.recentFx.push({
    id: makeId('fx'),
    abilityName: ability.name,
    casterUnitId: sourceUnit.instanceId,
    casterSide: ownerSide,
    targetUnitId: chosenTargetId,
    targetSide,
    effect: ability.visualEffect,
    createdAt: Date.now(),
  });
}

export function triggerUnitAbilities(
  trigger: AbilityDef['trigger'],
  sourceUnit: BattleUnit,
  ownerSide: 'player' | 'opponent',
  chosenTargetId: string | undefined,
  match: MatchState,
  world: WorldData,
  ruleset: BattleRuleset,
  rng: () => number = Math.random,
  tokenSpawnDepth = 0,
  overrideMeta?: SourceAttributionMeta
): void {
  if (!world.settings.featureToggles.abilities) return;
  const owner = ownerSide === 'player' ? match.player : match.opponent;

  const entries: Array<{ ab: AbilityDef; meta: SourceAttributionMeta }> = [
    ...sourceUnit.abilities.map((ab) => ({
      ab,
      meta: overrideMeta ?? {
        sourceCardName: sourceUnit.name,
        sourceCardKind: sourceUnit.cardKind,
      },
    })),
    ...sourceUnit.attachedEquipment.flatMap((eq) =>
      eq.abilities.map((ab) => ({
        ab,
        meta: {
          sourceCardName: eq.name,
          sourceCardKind: 'equipment' as const,
          sourceEquipmentName: eq.name,
          hostCardName: sourceUnit.name,
        },
      }))
    ),
  ];

  for (const { ab, meta } of entries) {
    if (ab.trigger !== trigger) continue;
    if (!evaluateCondition(ab.condition, sourceUnit, owner, match)) continue;
    const prefix = meta.sourceEquipmentName
      ? `${meta.sourceEquipmentName} (on ${meta.hostCardName ?? sourceUnit.name})`
      : meta.sourceCardName ?? sourceUnit.name;
    appendLog(match, ownerSide, `${prefix} triggered [${ab.name}]!`, 'ability', meta);
    recordAbilityVisualFx(ab, sourceUnit, ownerSide, chosenTargetId, match, world);
    for (const eff of ab.effects) {
      resolveEffect(eff, sourceUnit, ownerSide, chosenTargetId, match, world, ruleset, rng, tokenSpawnDepth, meta);
    }
  }
}

export function activateSpecificAbility(
  ability: AbilityDef,
  sourceUnit: BattleUnit,
  ownerSide: 'player' | 'opponent',
  chosenTargetId: string | undefined,
  match: MatchState,
  world: WorldData,
  ruleset: BattleRuleset,
  rng: () => number = Math.random,
  sourceMeta?: SourceAttributionMeta
): { ok: boolean; error?: string } {
  if (!world.settings.featureToggles.abilities) {
    return { ok: false, error: 'Abilities are disabled in World Settings.' };
  }
  if (isUnitActionBlocked(sourceUnit, 'ability', world.settings)) {
    return { ok: false, error: `${sourceUnit.name} is prevented from using abilities.` };
  }
  if (sourceUnit.hasUsedAbilityThisTurn) {
    return { ok: false, error: `${sourceUnit.name} is tapped after using an ability this turn.` };
  }
  const cd = sourceUnit.abilityCooldowns[ability.id] ?? 0;
  if (cd > 0) {
    return { ok: false, error: `${ability.name} is on cooldown (${cd} turn(s) remaining).` };
  }

  const owner = ownerSide === 'player' ? match.player : match.opponent;
  if (!evaluateCondition(ability.condition, sourceUnit, owner, match)) {
    return { ok: false, error: 'Ability condition is not met.' };
  }

  // Check & pay custom resource costs
  for (const [resId, cost] of Object.entries(ability.resourceCosts)) {
    if (cost <= 0) continue;
    // Only require resources that exist in the active ruleset
    if (!ruleset.resources.some((r) => r.id === resId)) continue;
    if ((owner.resources[resId] ?? 0) < cost) {
      const rName = ruleset.resources.find((r) => r.id === resId)?.name ?? resId;
      return { ok: false, error: `Not enough ${rName} (needs ${cost}).` };
    }
  }

  for (const [resId, cost] of Object.entries(ability.resourceCosts)) {
    if (cost <= 0) continue;
    if (!ruleset.resources.some((r) => r.id === resId)) continue;
    owner.resources[resId] = (owner.resources[resId] ?? 0) - cost;
  }

  if (ability.cooldownTurns > 0) {
    sourceUnit.abilityCooldowns[ability.id] = ability.cooldownTurns;
  }

  const meta: SourceAttributionMeta = sourceMeta ?? {
    sourceCardName: sourceUnit.name,
    sourceCardKind: sourceUnit.cardKind,
  };
  const prefix = meta.sourceEquipmentName
    ? `${meta.sourceEquipmentName} (on ${meta.hostCardName ?? sourceUnit.name})`
    : meta.sourceCardName ?? sourceUnit.name;

  appendLog(match, ownerSide, `${prefix} activated [${ability.name}]!`, 'ability', meta);
  recordAbilityVisualFx(ability, sourceUnit, ownerSide, chosenTargetId, match, world);
  for (const eff of ability.effects) {
    resolveEffect(eff, sourceUnit, ownerSide, chosenTargetId, match, world, ruleset, rng, 0, meta);
  }

  return { ok: true };
}
