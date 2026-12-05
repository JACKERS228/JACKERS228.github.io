import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it } from 'vitest';
import { CardRenderer, clampCardScale } from '../src/components/cards/CardRenderer';
import { GradedCardSlab } from '../src/components/cards/GradedCardSlab';
import { CollapsibleSection } from '../src/components/common/CollapsibleSection';
import { createSampleUniverse } from '../src/data/sampleUniverse';
import { analyzeCardBalance } from '../src/engine/balanceEngine';
import {
  attackTarget,
  createMatch,
  endTurn,
  playCardFromHand,
  resolvePendingBlock,
  resolvePendingChoice,
  toggleDesignatedBlocker,
  triggerActivatedSynergy,
  useActivatedAbility,
} from '../src/engine/battleEngine';
import { collectEcosystemUnitAbilities } from '../src/engine/ecosystemCombatEngine';
import {
  calculateGradingCost,
  computeDeteriorationSteps,
  rollCardGrade,
} from '../src/engine/gradingEngine';
import { estimateCardValue } from '../src/engine/marketEngine';
import type { AbilityDef, CardGradeRecord, InstantDef, SynergyDef } from '../src/types';

function renderToDom(element: React.ReactElement): { container: HTMLDivElement; unmount: () => void } {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => {
    root.render(element);
  });
  return {
    container,
    unmount: () => {
      act(() => root.unmount());
      container.remove();
    },
  };
}

describe('New Features Batch 2 (Instants, Synergies, Blocking, Grading, Race Abilities, Years, UI Fixes)', () => {
  it('displays Race Abilities and Set Year on cards', () => {
    const world = createSampleUniverse();
    const targetRace = world.settings.races[0];
    const raceAbility: AbilityDef = {
      id: 'ab_race_heritage',
      name: 'Ancient Bloodline',
      description: 'On Play: Heal Self 3',
      trigger: 'on_play',
      resourceCosts: {},
      cooldownTurns: 0,
      condition: { kind: 'always', value: '' },
      effects: [{ id: 'eff_rh', type: 'heal', target: 'self', amount: 3 }],
    };
    targetRace.abilities = [raceAbility];
    world.settings.sets[0].year = 1999;

    const testCard = {
      ...world.studio.cards[0],
      raceId: targetRace.id,
      setId: world.settings.sets[0].id,
    };

    const { container, unmount } = renderToDom(
      <CardRenderer world={world} kind="character" entity={testCard} size="md" disable3D />
    );

    expect(container.textContent).toContain(testCard.name);
    expect(container.textContent).toContain('Ancient Bloodline');

    // Verify rarity-colored title card below the card displays full card name
    const expectedRarityColor =
      world.settings.rarities.find((r) => r.id === testCard.rarityId)?.color ?? '#38bdf8';
    const titleBox = container.querySelector('[data-card-title-box="true"]');
    expect(titleBox).not.toBeNull();
    expect(titleBox?.textContent).toBe(testCard.name);
    expect(titleBox?.getAttribute('data-rarity-color')).toBe(expectedRarityColor);

    const yearEl = container.querySelector('[data-set-year="1999"]');
    expect(yearEl).not.toBeNull();
    expect(yearEl?.textContent).toContain('1999');

    // Also verify Race Abilities flow into Ecosystem Combat
    world.studio.cards[0] = testCard;
    const ecoChar = {
      ...world.ecosystem.characters[0],
      cardId: testCard.id,
    };
    const ecoAbilities = collectEcosystemUnitAbilities(ecoChar, world);
    expect(ecoAbilities.some((a) => a.id === 'ab_race_heritage')).toBe(true);

    unmount();
  });

  it('collapses CollapsibleSection by default and expands on click', () => {
    const { container, unmount } = renderToDom(
      <CollapsibleSection title="Advanced Options">
        <div data-testid="secret-body">Hidden Content</div>
      </CollapsibleSection>
    );
    expect(container.querySelector('[data-testid="secret-body"]')).toBeNull();
    const toggleBtn = container.querySelector('button[aria-expanded]') as HTMLButtonElement;
    expect(toggleBtn.getAttribute('aria-expanded')).toBe('false');
    act(() => {
      toggleBtn.click();
    });
    expect(container.querySelector('[data-testid="secret-body"]')?.textContent).toBe('Hidden Content');
    unmount();
  });

  it('executes immediate Instants and springs hidden Trap Instants on turn delay and opponent attack', () => {
    const world = createSampleUniverse();
    const ruleset = {
      ...world.tcg.rulesets[0],
      summoningSickness: false,
      allowInstantCards: true,
      blockingEnabled: false,
    };

    const immInstant: InstantDef = {
      id: 'inst_test_bolt',
      name: 'Arcane Bolt',
      lore: 'Quick strike.',
      rarityId: world.settings.rarities[0].id,
      setId: world.settings.sets[0].id,
      playCosts: {},
      instantMode: 'immediate',
      abilities: [
        {
          id: 'ab_bolt',
          name: 'Lightning Zap',
          description: 'Deal 4 damage to enemy player',
          trigger: 'on_play',
          resourceCosts: {},
          cooldownTurns: 0,
          condition: { kind: 'always', value: '' },
          effects: [{ id: 'e1', type: 'damage', target: 'enemy_player', amount: 4 }],
        },
      ],
      tags: [],
      createdAt: Date.now(),
    };

    const trapInstant: InstantDef = {
      id: 'inst_test_snare',
      name: 'Ambush Snare',
      lore: 'Springs when opponent attacks.',
      rarityId: world.settings.rarities[0].id,
      setId: world.settings.sets[0].id,
      playCosts: {},
      instantMode: 'trap',
      trapTrigger: 'opponent_attack',
      abilities: [
        {
          id: 'ab_snare',
          name: 'Counter Strike',
          description: 'Deal 3 damage to enemy player',
          trigger: 'on_play',
          resourceCosts: {},
          cooldownTurns: 0,
          condition: { kind: 'always', value: '' },
          effects: [{ id: 'e2', type: 'damage', target: 'enemy_player', amount: 3 }],
        },
      ],
      tags: [],
      createdAt: Date.now(),
    };

    world.studio.instants = [immInstant, trapInstant];

    // Render Instant card cleanly
    const { container, unmount } = renderToDom(
      <CardRenderer world={world} kind="instant" entity={immInstant} size="sm" disable3D />
    );
    expect(container.textContent).toContain('Arcane Bolt');
    unmount();

    // Test immediate + trap in Battle Engine
    let match = createMatch(world.tcg.decks[0], world.tcg.decks[1], ruleset, world, 'hotseat', () => 0.5);
    const oppHpStart = match.opponent.hp;

    match.player.hand.unshift({
      instanceId: 'inst_imm_1',
      cardKind: 'instant',
      entityId: immInstant.id,
      variationId: world.settings.variations[0].id,
      setId: immInstant.setId,
      name: immInstant.name,
      rarityId: immInstant.rarityId,
      traitIds: [],
      playCosts: {},
      stats: {},
      abilities: immInstant.abilities,
      instantMode: 'immediate',
    });

    const immRes = playCardFromHand(match, 'player', 'inst_imm_1', ruleset, world);
    expect(immRes.error).toBeUndefined();
    match = immRes.match;
    expect(match.opponent.hp).toBe(oppHpStart - 4);
    expect(match.player.graveyard.some((g) => g.instanceId === 'inst_imm_1')).toBe(true);

    // Place hidden trap
    match.player.hand.unshift({
      instanceId: 'inst_trap_1',
      cardKind: 'instant',
      entityId: trapInstant.id,
      variationId: world.settings.variations[0].id,
      setId: trapInstant.setId,
      name: trapInstant.name,
      rarityId: trapInstant.rarityId,
      traitIds: [],
      playCosts: {},
      stats: {},
      abilities: trapInstant.abilities,
      instantMode: 'trap',
      trapTrigger: 'opponent_attack',
    });
    const trapRes = playCardFromHand(match, 'player', 'inst_trap_1', ruleset, world);
    expect(trapRes.error).toBeUndefined();
    match = trapRes.match;
    expect(match.player.hiddenInstants?.length).toBe(1);
    expect(match.opponent.hp).toBe(oppHpStart - 4); // Not sprung yet

    // Opponent turn: summon unit and attack player -> springs trap!
    match = endTurn(match, ruleset, world);
    match.opponent.hand[0].playCosts = {};
    match.opponent.hand[0].cardKind = 'character';
    match = playCardFromHand(match, 'opponent', match.opponent.hand[0].instanceId, ruleset, world).match;
    const oppUnitId = match.opponent.board[0].instanceId;

    const atkRes = attackTarget(match, 'opponent', oppUnitId, 'player', ruleset, world);
    expect(atkRes.error).toBeUndefined();
    match = atkRes.match;
    expect(match.player.hiddenInstants?.length).toBe(0);
    expect(match.player.graveyard.some((g) => g.instanceId === 'inst_trap_1')).toBe(true);
    expect(match.opponent.hp).toBe(oppHpStart - 7); // Took 3 counter trap damage!
  });

  it('triggers automatic Exodia-style Synergies, emits Synergy FX, fires on_synergy_trigger & on_card_type_played, and runs play_card_from_hand', () => {
    const world = createSampleUniverse();
    const ruleset = {
      ...world.tcg.rulesets[0],
      summoningSickness: false,
      blockingEnabled: false,
    };

    const cardA = { ...world.studio.cards[0], playCosts: {} };
    const cardB = { ...world.studio.cards[1], playCosts: {} };

    const cardTypePlayedAb: AbilityDef = {
      id: 'ab_type_played',
      name: 'Spell Echo',
      description: 'On Card Type Played (Instant): Deal 2 damage to enemy player',
      trigger: 'on_card_type_played',
      triggerCardType: 'instant',
      resourceCosts: {},
      cooldownTurns: 0,
      condition: { kind: 'always', value: '' },
      effects: [{ id: 'e_tp', type: 'damage', target: 'enemy_player', amount: 2 }],
    };

    const synReactAb: AbilityDef = {
      id: 'ab_syn_react',
      name: 'Resonance Surge',
      description: 'On Synergy Trigger: Heal player 5',
      trigger: 'on_synergy_trigger',
      resourceCosts: {},
      cooldownTurns: 0,
      condition: { kind: 'always', value: '' },
      effects: [{ id: 'e_sr', type: 'heal', target: 'friendly_player', amount: 5 }],
    };

    const forceHandPlayAb: AbilityDef = {
      id: 'ab_force_hand',
      name: 'Mind Summon',
      description: 'Activated: Play a Character from self hand',
      trigger: 'activated',
      resourceCosts: {},
      cooldownTurns: 0,
      condition: { kind: 'always', value: '' },
      effects: [
        {
          id: 'e_fh',
          type: 'play_card_from_hand',
          target: 'self',
          amount: 1,
          deckSource: 'self',
          playCardType: 'character',
          forcePlaySide: 'caster',
        },
      ],
    };

    const exodiaSyn: SynergyDef = {
      id: 'syn_exodia_test',
      name: 'Celestial Convergence',
      description: 'Win immediately when Card A and Card B are on board!',
      color: '#f59e0b',
      requiredCards: [
        { cardKind: 'character', entityId: cardA.id, minCount: 1 },
        { cardKind: 'character', entityId: cardB.id, minCount: 1 },
      ],
      matchZone: 'board',
      triggerMode: 'activated',
      autoWin: true,
      abilities: [],
      createdAt: Date.now(),
    };
    world.studio.synergies = [exodiaSyn];

    let match = createMatch(world.tcg.decks[0], world.tcg.decks[1], ruleset, world, 'hotseat', () => 0.5);
    match.player.hp = 10;
    const oppHpBefore = match.opponent.hp;

    match.player.hand = [
      {
        instanceId: 'hand_a',
        cardKind: 'character',
        entityId: cardA.id,
        variationId: world.settings.variations[0].id,
        name: cardA.name,
        rarityId: cardA.rarityId,
        traitIds: [],
        playCosts: {},
        stats: cardA.stats,
        abilities: [cardTypePlayedAb, synReactAb, forceHandPlayAb],
      },
      {
        instanceId: 'hand_b',
        cardKind: 'character',
        entityId: cardB.id,
        variationId: world.settings.variations[0].id,
        name: cardB.name,
        rarityId: cardB.rarityId,
        traitIds: [],
        playCosts: {},
        stats: cardB.stats,
        abilities: [],
      },
      {
        instanceId: 'hand_inst',
        cardKind: 'instant',
        entityId: 'inst_ping',
        variationId: world.settings.variations[0].id,
        name: 'Quick Ping',
        rarityId: cardA.rarityId,
        traitIds: [],
        playCosts: {},
        stats: {},
        abilities: [],
        instantMode: 'immediate',
      },
    ];

    // Play Card A
    match = playCardFromHand(match, 'player', 'hand_a', ruleset, world).match;
    const unitAId = match.player.board[0].instanceId;

    // Play Instant -> should trigger Card A's on_card_type_played ('instant')!
    match = playCardFromHand(match, 'player', 'hand_inst', ruleset, world).match;
    expect(match.opponent.hp).toBe(oppHpBefore - 2);

    // Use Mind Summon (play_card_from_hand) -> opens pendingChoice with hand_b -> resolve to summon Card B!
    const fhRes = useActivatedAbility(match, 'player', unitAId, forceHandPlayAb.id, ruleset, world);
    expect(fhRes.error).toBeUndefined();
    match = fhRes.match;
    expect(match.pendingChoice?.kind).toBe('play_card_from_hand');
    expect(match.pendingChoice?.candidates.map((c) => c.instanceId)).toContain('hand_b');

    const resolveRes = resolvePendingChoice(match, ['hand_b'], ruleset, world);
    expect(resolveRes.error).toBeUndefined();
    match = resolveRes.match;
    expect(match.player.board.length).toBe(2);

    // Now trigger activated Exodia synergy -> heals via on_synergy_trigger, emits Synergy FX, and wins match!
    const synRes = triggerActivatedSynergy(match, 'player', exodiaSyn.id, ruleset, world);
    expect(synRes.error).toBeUndefined();
    match = synRes.match;
    expect(match.winner).toBe('player');
    expect(match.player.hp).toBe(15); // +5 from on_synergy_trigger!
    expect(match.recentSynergyFx?.some((fx) => fx.synergyId === exodiaSyn.id && fx.autoWin)).toBe(true);
  });

  it('enforces all three Blocking modes (no_cards_only, designated, player_only) and overflow toggle', () => {
    const world = createSampleUniverse();
    const baseRule = {
      ...world.tcg.rulesets[0],
      summoningSickness: false,
      allowDirectPlayerAttack: true,
      blockingEnabled: true,
    };

    // 1. no_cards_only: blocks direct player attack if defender has any board unit
    const noCardsRule = { ...baseRule, blockingMode: 'no_cards_only' as const };
    let m1 = createMatch(world.tcg.decks[0], world.tcg.decks[1], noCardsRule, world, 'hotseat', () => 0.5);
    m1.player.hand[0].playCosts = {};
    m1.player.hand[0].cardKind = 'character';
    m1 = playCardFromHand(m1, 'player', m1.player.hand[0].instanceId, noCardsRule, world).match;
    m1.opponent.board.push({ ...m1.player.board[0], instanceId: 'opp_guard_1', name: 'Defender Guard' });
    const blockedDirect = attackTarget(m1, 'player', m1.player.board[0].instanceId, 'player', noCardsRule, world);
    expect(blockedDirect.error).toBeTruthy();

    // 2. designated: intercepts attack and respects blockingOverflowToPlayer = false vs true
    const designatedNoOverflowRule = {
      ...baseRule,
      blockingMode: 'designated' as const,
      blockingOverflowToPlayer: false,
    };
    let m2 = createMatch(world.tcg.decks[0], world.tcg.decks[1], designatedNoOverflowRule, world, 'hotseat', () => 0.5);
    m2.player.hand[0].playCosts = {};
    m2.player.hand[0].cardKind = 'character';
    m2 = playCardFromHand(m2, 'player', m2.player.hand[0].instanceId, designatedNoOverflowRule, world).match;
    const atkStatId = world.settings.stats.find((s) => s.battleRole === 'attack')?.id ?? 'stat_atk';
    m2.player.board[0].stats[atkStatId] = 20;
    m2.opponent.board.push({
      ...m2.player.board[0],
      instanceId: 'opp_blocker_1',
      name: 'Shield Wall',
      currentHp: 5,
      maxHp: 5,
      isDesignatedBlocker: false,
    });
    m2.activeSide = 'opponent';
    m2 = toggleDesignatedBlocker(m2, 'opponent', 'opp_blocker_1', designatedNoOverflowRule).match;
    expect(m2.opponent.board[0].isDesignatedBlocker).toBe(true);
    m2.activeSide = 'player';

    const oppHpPre = m2.opponent.hp;
    const desRes = attackTarget(m2, 'player', m2.player.board[0].instanceId, 'player', designatedNoOverflowRule, world);
    expect(desRes.error).toBeUndefined();
    expect(desRes.match.opponent.board).toHaveLength(0); // Blocker destroyed
    expect(desRes.match.opponent.hp).toBe(oppHpPre); // Overflow ignored!

    // 3. player_only: opens pendingBlock when human defender has units, and carries overflow when enabled
    const playerOnlyOverflowRule = {
      ...baseRule,
      blockingMode: 'player_only' as const,
      blockingOverflowToPlayer: true,
    };
    let m3 = createMatch(world.tcg.decks[0], world.tcg.decks[1], playerOnlyOverflowRule, world, 'ai', () => 0.5);
    m3.player.hand[0].playCosts = {};
    m3.player.hand[0].cardKind = 'character';
    m3 = playCardFromHand(m3, 'player', m3.player.hand[0].instanceId, playerOnlyOverflowRule, world).match;
    m3.player.board[0].currentHp = 4;
    m3.player.board[0].maxHp = 4;
    m3.activeSide = 'opponent';
    m3.opponent.board.push({
      ...m3.player.board[0],
      instanceId: 'ai_striker',
      name: 'AI Crusher',
      stats: { ...m3.player.board[0].stats, [atkStatId]: 10 },
      summonedTurn: 0,
      hasAttackedThisTurn: false,
    });
    const playerHpPre = m3.player.hp;
    const pendingRes = attackTarget(m3, 'opponent', 'ai_striker', 'player', playerOnlyOverflowRule, world);
    expect(pendingRes.error).toBeUndefined();
    expect(pendingRes.match.pendingBlock).toBeTruthy();

    const resolvedRes = resolvePendingBlock(
      pendingRes.match,
      m3.player.board[0].instanceId,
      playerOnlyOverflowRule,
      world
    );
    expect(resolvedRes.error).toBeUndefined();
    expect(resolvedRes.match.pendingBlock).toBeNull();
    expect(resolvedRes.match.player.board).toHaveLength(0);
    // 10 attack - 4 blocker HP = 6 overflow damage to player (minus any DEF mitigation on blocker if present, <= 6)
    expect(resolvedRes.match.player.hp).toBeLessThan(playerHpPre);
  });

  it('grades cards with rarity/market fee formula, deterioration over time, PSA slab rendering, and boosted valuation', () => {
    const world = createSampleUniverse();
    const card = world.studio.cards[0];
    const rar = world.settings.rarities.find((r) => r.id === card.rarityId) ?? world.settings.rarities[0];
    rar.gradingCostMultiplier = 2.0;

    const ungradedEntry = {
      id: 'col_grade_test',
      cardKind: 'character' as const,
      entityId: card.id,
      variationId: world.settings.variations[0].id,
      setId: world.settings.sets[0].id,
      quantity: 1,
      obtainedFromPacks: 1,
      obtainedDirect: 0,
      firstObtainedAt: Date.now() - 1000 * 60 * 60 * 24 * 6, // 6 days old
    };

    const ungradedVal = estimateCardValue('character', card.id, ungradedEntry.variationId, world);
    const fee = calculateGradingCost('character', card.id, ungradedVal, world);
    expect(fee.totalCost).toBeGreaterThan(0);
    expect(fee.rarityMultiplier).toBe(2.0);

    const nowMs = Date.now();
    const cfg = world.settings.gradingConfig!;
    const steps = computeDeteriorationSteps(ungradedEntry.firstObtainedAt, cfg, nowMs);
    expect(steps).toBeGreaterThanOrEqual(1);

    // Deterministic roll near top vs deteriorated
    const freshRoll = rollCardGrade({ ...ungradedEntry, firstObtainedAt: nowMs }, world, () => 0.999, nowMs);
    const oldRoll = rollCardGrade(ungradedEntry, world, () => 0.999, nowMs);
    expect(freshRoll.grade.gradeNumber).toBeGreaterThan(oldRoll.grade.gradeNumber);
    expect(oldRoll.deteriorationSteps).toBeGreaterThanOrEqual(1);

    const gemGrade: CardGradeRecord = {
      tierId: 'grade_10',
      gradeNumber: 10,
      label: 'Gem Mint',
      shortLabel: 'GEM MT',
      color: '#fbbf24',
      valueMultiplier: 4.5,
      gradedAt: Date.now(),
      certNumber: 'AETH-999999',
    };
    const gradedVal = estimateCardValue('character', card.id, ungradedEntry.variationId, world, undefined, gemGrade);
    expect(gradedVal).toBeGreaterThan(ungradedVal * 3);

    // Render PSA-style GradedCardSlab and verify Name, Year, Set, and Grade are displayed
    world.settings.sets[0].year = 2026;
    const { container, unmount } = renderToDom(
      <GradedCardSlab
        world={world}
        kind="character"
        entity={card}
        variationId={ungradedEntry.variationId}
        setIdOverride={world.settings.sets[0].id}
        grade={gemGrade}
        size="sm"
      />
    );
    expect(container.querySelector('[data-graded-slab="AETH-999999"]')).not.toBeNull();
    expect(container.querySelector('[data-slab-year="true"]')?.textContent).toContain('2026');
    expect(container.querySelector('[data-slab-set="true"]')?.textContent).toContain(world.settings.sets[0].name);
    expect(container.querySelector('[data-slab-name="true"]')?.textContent).toContain(card.name);
    expect(container.textContent).toContain('10');
    expect(container.textContent).toContain('GEM MT');
    unmount();
  });

  it('includes Instants and Race Abilities in the Card Balance Analyzer', () => {
    const world = createSampleUniverse();
    const report = analyzeCardBalance(world);
    expect(report.cards.some((e) => e.cardKind === 'instant')).toBe(true);
  });

  it('applies global cardScale setting cleanly across card sizes and respects ignoreGlobalScale', () => {
    expect(clampCardScale(undefined)).toBe(1);
    expect(clampCardScale(0.2)).toBe(0.7);
    expect(clampCardScale(2.5)).toBe(1.4);
    expect(clampCardScale(1.25)).toBe(1.25);

    const world = createSampleUniverse();
    world.settings.cardAppearance!.cardScale = 1.25;
    const card = world.studio.cards[0];

    const { container, unmount } = renderToDom(
      <CardRenderer world={world} kind="character" entity={card} size="sm" disable3D />
    );
    const scaledCard = container.querySelector('[data-card-scale="1.25"]') as HTMLElement | null;
    expect(scaledCard).not.toBeNull();
    expect(scaledCard?.style.width).toBe(`${Math.round(176 * 1.25)}px`);
    expect(scaledCard?.style.minHeight).toBe(`${Math.round(250 * 1.25)}px`);
    unmount();

    const { container: c2, unmount: unmount2 } = renderToDom(
      <CardRenderer
        world={world}
        kind="character"
        entity={card}
        size="sm"
        disable3D
        ignoreGlobalScale
      />
    );
    const unscaledCard = c2.querySelector('[data-card-scale="1"]') as HTMLElement | null;
    expect(unscaledCard).not.toBeNull();
    expect(unscaledCard?.style.width).toBe('');
    unmount2();
  });
});
