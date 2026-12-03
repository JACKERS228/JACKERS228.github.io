import { describe, expect, it } from 'vitest';
import { createSampleUniverse } from '../src/data/sampleUniverse';
import {
  attackTarget,
  createMatch,
  endTurn,
  hasAnyAvailableAction,
  isUnitTapped,
  playCardFromHand,
  swapActiveUnit,
  useActivatedAbility,
} from '../src/engine/battleEngine';
import { runFullAITurn } from '../src/engine/battleAI';

describe('battleEngine & battleAI', () => {
  it('supports Lane TCG, equipping standalone Equipment cards, summoning Pets, and AI turns', () => {
    const world = createSampleUniverse();
    const ruleset = { ...world.tcg.rulesets[0], summoningSickness: false };
    let match = createMatch(world.tcg.decks[0], world.tcg.decks[1], ruleset, world, 'ai', () => 0.5);
    match.player.resources.res_mana = 20;

    // Summon a character or pet
    const unitCard = match.player.hand.find((c) => c.cardKind === 'character' || c.cardKind === 'pet')!;
    const playRes = playCardFromHand(match, 'player', unitCard.instanceId, ruleset, world);
    expect(playRes.error).toBeUndefined();
    match = playRes.match;
    expect(match.player.board).toHaveLength(1);

    // Attach equipment if in hand
    const eqCard = match.player.hand.find((c) => c.cardKind === 'equipment');
    if (eqCard) {
      const unitId = match.player.board[0].instanceId;
      const beforeAtk = match.player.board[0].stats.stat_atk;
      const eqRes = playCardFromHand(match, 'player', eqCard.instanceId, ruleset, world, unitId);
      expect(eqRes.error).toBeUndefined();
      match = eqRes.match;
      expect(match.player.board[0].attachedEquipment).toHaveLength(1);
      expect(match.player.board[0].stats.stat_atk).toBeGreaterThanOrEqual(beforeAtk);
    }

    // Direct attack opponent player
    const atkRes = attackTarget(match, 'player', match.player.board[0].instanceId, 'player', ruleset, world);
    expect(atkRes.error).toBeUndefined();
    match = atkRes.match;
    expect(match.opponent.hp).toBeLessThan(ruleset.startingPlayerHp);

    // End turn and run AI turn cleanly
    match = endTurn(match, ruleset, world);
    expect(match.activeSide).toBe('opponent');
    match = runFullAITurn(match, 'opponent', ruleset, world, () => 0.5);
    expect(match.activeSide).toBe('player');
    expect(match.turn).toBe(2);
  });

  it('supports points-based resource_threshold win condition ("X amount of resource Y obtained")', () => {
    const world = createSampleUniverse();
    const crownRuleset = world.tcg.rulesets.find((r) => r.winCondition === 'resource_threshold')!;
    expect(crownRuleset).toBeDefined();

    let match = createMatch(world.tcg.decks[0], world.tcg.decks[1], crownRuleset, world, 'ai', () => 0.25);
    match.player.resources.res_mana = 20;
    match.player.resources.res_vp = 10; // 2 away from target 12

    const unitCard = match.player.hand.find((c) => c.cardKind === 'character' || c.cardKind === 'pet')!;
    const sRes = playCardFromHand(
      match,
      'player',
      unitCard.instanceId,
      { ...crownRuleset, summoningSickness: false },
      world
    );
    match = sRes.match;

    const atkRes = attackTarget(
      match,
      'player',
      match.player.board[0].instanceId,
      'player',
      { ...crownRuleset, summoningSickness: false },
      world
    );
    match = atkRes.match;

    // Direct attack grants +2 Victory Points via resourceRewards hook -> hits 12 -> instant win!
    expect(match.winner).toBe('player');
    expect(match.winReason).toContain('Victory Points');
  });

  it('supports Active + Bench mode and Party RPG mode', () => {
    const world = createSampleUniverse();

    // Active + Bench
    const abRuleset = world.tcg.rulesets.find((r) => r.boardMode === 'active_bench')!;
    let abMatch = createMatch(world.tcg.decks[0], world.tcg.decks[1], abRuleset, world, 'hotseat', () => 0.4);
    abMatch.player.resources.res_mana = 20;
    const chars = abMatch.player.hand.filter((c) => c.cardKind !== 'equipment').slice(0, 2);
    if (chars.length >= 2) {
      abMatch = playCardFromHand(abMatch, 'player', chars[0].instanceId, abRuleset, world).match;
      abMatch = playCardFromHand(abMatch, 'player', chars[1].instanceId, abRuleset, world).match;
      expect(abMatch.player.board[0].isActiveSlot).toBe(true);
      const swapRes = swapActiveUnit(abMatch, 'player', abMatch.player.board[1].instanceId, abRuleset);
      expect(swapRes.error).toBeUndefined();
      expect(swapRes.match.player.board[1].isActiveSlot).toBe(true);
    }

    // Party RPG deploys starting units automatically
    const rpgRuleset = world.tcg.rulesets.find((r) => r.boardMode === 'party_rpg')!;
    const rpgMatch = createMatch(world.tcg.decks[0], world.tcg.decks[1], rpgRuleset, world, 'ai', () => 0.4);
    expect(rpgMatch.player.board.length).toBeGreaterThan(0);
    expect(rpgMatch.opponent.board.length).toBeGreaterThan(0);
  });

  it('carries 2D battler config and gates ability visual FX behind featureToggles.abilityVisualEffects (off by default)', () => {
    const world = createSampleUniverse();
    expect(world.settings.featureToggles.battlers2D).toBe(false);
    expect(world.settings.featureToggles.abilityVisualEffects).toBe(false);

    const card = world.studio.cards[0];
    card.battler2D = {
      image: { kind: 'url', value: 'https://example.com/sprite.png' },
      idleAnimation: 'float',
      scale: 1.1,
    };
    card.abilities[0].visualEffect = {
      kind: 'particle',
      particleStyle: 'bolt',
      color: '#38bdf8',
      secondaryColor: '#ffffff',
    };

    const ruleset = { ...world.tcg.rulesets[0], summoningSickness: false };
    const singleDeck = {
      ...world.tcg.decks[0],
      cards: [{ cardKind: 'character' as const, entityId: card.id, variationId: 'var_std', count: 6 }],
    };

    // Default toggle OFF -> no recentFx emitted when ability triggers
    let mOff = createMatch(singleDeck, singleDeck, ruleset, world, 'ai', () => 0.5);
    mOff.player.resources.res_mana = 20;
    mOff = playCardFromHand(mOff, 'player', mOff.player.hand[0].instanceId, ruleset, world).match;
    expect(mOff.player.board[0].battler2D?.idleAnimation).toBe('float');
    mOff = attackTarget(mOff, 'player', mOff.player.board[0].instanceId, 'player', ruleset, world).match;
    expect(mOff.recentFx?.length ?? 0).toBe(0);

    // Enable toggle ON -> recentFx captures ability visual FX
    world.settings.featureToggles.abilityVisualEffects = true;
    let mOn = createMatch(singleDeck, singleDeck, ruleset, world, 'ai', () => 0.5);
    mOn.player.resources.res_mana = 20;
    mOn = playCardFromHand(mOn, 'player', mOn.player.hand[0].instanceId, ruleset, world).match;
    mOn = attackTarget(mOn, 'player', mOn.player.board[0].instanceId, 'player', ruleset, world).match;
    expect(mOn.recentFx?.length ?? 0).toBeGreaterThan(0);
    expect(mOn.recentFx?.[0].effect.particleStyle).toBe('bolt');
  });

  it('tracks tapping states, hasAnyAvailableAction, discard/opponent_play events, and expressive log kinds', () => {
    const world = createSampleUniverse();
    const ruleset = { ...world.tcg.rulesets[0], summoningSickness: true };
    const abilityCard = {
      ...world.studio.cards[0],
      id: 'card_tap_test',
      name: 'Tap Tester',
      playCosts: { res_mana: 1 },
      abilities: [
        {
          id: 'ab_disc',
          name: 'Mind Sweep',
          trigger: 'activated' as const,
          description: 'Target discards 1 card.',
          condition: { kind: 'always' as const, value: '' },
          effects: [{ id: 'eff_disc', type: 'discard_cards' as const, target: 'enemy_player' as const, amount: 1 }],
          cooldownTurns: 0,
          resourceCosts: {},
        },
      ],
    };
    world.studio.cards.push(abilityCard);
    const deck = {
      ...world.tcg.decks[0],
      cards: [{ cardKind: 'character' as const, entityId: abilityCard.id, variationId: 'var_std', count: 8 }],
    };

    let match = createMatch(deck, deck, ruleset, world, 'ai', () => 0.5);
    expect(match.log[0].kind).toBe('turn');
    match.player.resources.res_mana = 10;

    // Summoning sickness causes tapping on turn played
    match = playCardFromHand(match, 'player', match.player.hand[0].instanceId, ruleset, world).match;
    const summonedUnit = match.player.board[0];
    expect(match.log.some((l) => l.kind === 'summon')).toBe(true);
    expect(isUnitTapped(summonedUnit, ruleset, match)).toEqual({ tapped: true, reason: 'Summoning Sickness' });

    // Using activated ability emits discard event & marks unit tapped
    const abRes = useActivatedAbility(
      match,
      'player',
      summonedUnit.instanceId,
      'ab_disc',
      ruleset,
      world
    );
    expect(abRes.error).toBeUndefined();
    match = abRes.match;
    expect(match.log.some((l) => l.kind === 'ability')).toBe(true);
    expect(match.log.some((l) => l.kind === 'discard')).toBe(true);
    expect(match.recentEvents?.some((ev) => ev.kind === 'discard' && ev.side === 'opponent')).toBe(true);

    // Repeating activated ability while tapped is rejected
    const abRetry = useActivatedAbility(
      match,
      'player',
      summonedUnit.instanceId,
      'ab_disc',
      ruleset,
      world
    );
    expect(abRetry.error).toBeDefined();

    // Remove remaining hand cards & confirm no actions remain (since unit has summoning sickness & used ability)
    match.player.hand = [];
    expect(hasAnyAvailableAction(match, 'player', ruleset, world)).toBe(false);

    // Advance into opponent AI turn and verify runFullAITurn preserves opponent_play slide events
    match = endTurn(match, ruleset, world, () => 0.5);
    expect(match.log.some((l) => l.kind === 'turn' && l.turn === 1)).toBe(true);
    match.opponent.resources.res_mana = 10;
    const afterAi = runFullAITurn(match, 'opponent', ruleset, world, () => 0.5);
    expect(afterAi.recentEvents?.some((ev) => ev.kind === 'opponent_play' && ev.side === 'opponent')).toBe(true);
  });
});
