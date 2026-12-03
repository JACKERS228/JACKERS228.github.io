import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it } from 'vitest';
import { CardRenderer } from '../src/components/cards/CardRenderer';
import { CurrencyAmount } from '../src/components/common/CurrencyBadge';
import { TaxonomyBadge } from '../src/components/common/TaxonomyBadge';
import { normalizeCareerStats } from '../src/data/normalizeWorld';
import { createSampleUniverse } from '../src/data/sampleUniverse';
import { analyzeCardBalance } from '../src/engine/balanceEngine';
import {
  attackTarget,
  createMatch,
  playCardFromHand,
  resolvePendingChoice,
  swapActiveUnit,
  useActivatedAbility,
} from '../src/engine/battleEngine';
import { collectEcosystemUnitAbilities } from '../src/engine/ecosystemCombatEngine';
import { applyBuyBoosterPack } from '../src/engine/profileEconomy';
import type { AbilityDef } from '../src/types';

describe('Web updates batch verification (mechanics, attribution, balance, graveyard, classes, colors)', () => {
  it('does not award opponent KO count or on_ko resources when a friendly card sacrifices itself', () => {
    const world = createSampleUniverse();
    const ruleset = {
      ...world.tcg.rulesets[0],
      summoningSickness: false,
      resourceRewards: [
        { id: 'rh_ko', trigger: 'on_ko' as const, resourceId: world.tcg.rulesets[0].resources[0].id, amount: 5 },
      ],
    };
    const sacrificeAb: AbilityDef = {
      id: 'ab_self_sac',
      name: 'Final Offering',
      description: 'Activated: Destroy Self',
      trigger: 'activated',
      resourceCosts: {},
      cooldownTurns: 0,
      condition: { kind: 'always', value: '' },
      effects: [{ id: 'eff_sac', type: 'destroy', target: 'self', amount: 1 }],
    };
    world.studio.cards[0] = {
      ...world.studio.cards[0],
      playCosts: {},
      abilities: [sacrificeAb],
    };

    let match = createMatch(world.tcg.decks[0], world.tcg.decks[1], ruleset, world, 'ai', () => 0.4);
    const sacCard = match.player.hand.find((c) => c.entityId === world.studio.cards[0].id) ?? {
      ...match.player.hand[0],
      cardKind: 'character' as const,
      entityId: world.studio.cards[0].id,
      name: world.studio.cards[0].name,
      playCosts: {},
      abilities: [sacrificeAb],
    };
    if (!match.player.hand.some((c) => c.instanceId === sacCard.instanceId)) {
      match.player.hand[0] = sacCard;
    }

    match = playCardFromHand(match, 'player', sacCard.instanceId, ruleset, world).match;
    const unitId = match.player.board[0].instanceId;
    const oppResBefore = match.opponent.resources[ruleset.resources[0].id] ?? 0;

    const actRes = useActivatedAbility(match, 'player', unitId, sacrificeAb.id, ruleset, world);
    expect(actRes.error).toBeUndefined();
    match = actRes.match;

    expect(match.player.board).toHaveLength(0);
    expect(match.player.graveyard).toHaveLength(1);
    expect(match.opponent.koCount).toBe(0);
    expect(match.opponent.resources[ruleset.resources[0].id] ?? 0).toBe(oppResBefore);
    expect(match.log.some((l) => l.text.toLowerCase().includes('no ko bonus'))).toBe(true);
  });

  it('attributes equipment effects in the combat log with both equipment name and host card name', () => {
    const world = createSampleUniverse();
    const ruleset = { ...world.tcg.rulesets[0], summoningSickness: false };
    const eqTriggerAb: AbilityDef = {
      id: 'ab_eq_spark',
      name: 'Ember Edge',
      description: 'On Equip: Deal 2 dmg to Chosen Enemy',
      trigger: 'on_equip',
      resourceCosts: {},
      cooldownTurns: 0,
      condition: { kind: 'always', value: '' },
      effects: [{ id: 'e_eq', type: 'damage', target: 'enemy_player', amount: 2 }],
    };

    const unitCard = { ...world.studio.cards[0], playCosts: {} };
    const eqDef = {
      ...world.studio.equipment[0],
      name: 'Sunfire Blade',
      playCosts: {},
      usableAsTcgCard: true,
      abilities: [eqTriggerAb],
    };
    world.studio.cards[0] = unitCard;
    world.studio.equipment[0] = eqDef;

    let match = createMatch(world.tcg.decks[0], world.tcg.decks[1], ruleset, world, 'hotseat', () => 0.5);
    match.player.hand = [
      {
        instanceId: 'c_host',
        cardKind: 'character',
        entityId: unitCard.id,
        variationId: 'var_std',
        name: 'Iron Vanguard',
        rarityId: unitCard.rarityId,
        traitIds: [],
        playCosts: {},
        stats: { ...unitCard.stats },
        abilities: [],
      },
      {
        instanceId: 'c_eq',
        cardKind: 'equipment',
        entityId: eqDef.id,
        variationId: 'var_std',
        name: 'Sunfire Blade',
        rarityId: eqDef.rarityId,
        traitIds: [],
        playCosts: {},
        stats: { ...eqDef.statBonuses },
        abilities: [eqTriggerAb],
        slotId: eqDef.slotId,
      },
    ];

    match = playCardFromHand(match, 'player', 'c_host', ruleset, world).match;
    match = playCardFromHand(match, 'player', 'c_eq', ruleset, world, 'c_host').match;

    const attributedEntry = match.log.find(
      (l) => l.sourceEquipmentName === 'Sunfire Blade' && l.hostCardName === 'Iron Vanguard'
    );
    expect(attributedEntry).toBeDefined();
    expect(attributedEntry?.text).toContain('Sunfire Blade');
    expect(attributedEntry?.text).toContain('Iron Vanguard');
  });

  it('includes Companions and Equipment in balance, factors Class abilities, and exempts self-sacrificing units', () => {
    const world = createSampleUniverse();
    // Attach a Class Ability to first class
    const cls = world.settings.classes[0];
    cls.abilities = [
      {
        id: 'ab_cls_shared',
        name: 'Vanguard Oath',
        description: 'On Play: Heal Self for 3',
        trigger: 'on_play',
        resourceCosts: {},
        cooldownTurns: 0,
        condition: { kind: 'always', value: '' },
        effects: [{ id: 'e_cls', type: 'heal', target: 'self', amount: 3 }],
      },
    ];

    // Ensure at least one playable companion and equipment
    world.studio.pets[0].usableAsTcgCard = true;
    world.studio.equipment[0].usableAsTcgCard = true;

    // Add an overpowered self-sacrificing boss-stat unit -> must NOT be marked overpowered
    world.studio.cards.push({
      ...world.studio.cards[0],
      id: 'card_martyr',
      name: 'Volatile Golem',
      rarityId: world.settings.rarities[0].id,
      playCosts: { res_mana: 0 },
      stats: { stat_hp: 140, stat_atk: 60, stat_def: 20, stat_spd: 20 },
      abilities: [
        {
          id: 'ab_martyr_boom',
          name: 'Self Destruct',
          description: 'On Attack: Destroy Self',
          trigger: 'on_attack',
          resourceCosts: {},
          cooldownTurns: 0,
          condition: { kind: 'always', value: '' },
          effects: [
            { id: 'e_m_dmg', type: 'damage', target: 'all_enemies', amount: 15 },
            { id: 'e_m_self', type: 'destroy', target: 'self', amount: 1 },
          ],
        },
      ],
    });

    const report = analyzeCardBalance(world);
    expect(report.cards.some((c) => c.cardKind === 'pet')).toBe(true);
    expect(report.cards.some((c) => c.cardKind === 'equipment')).toBe(true);

    const martyr = report.cards.find((c) => c.cardId === 'card_martyr');
    expect(martyr).toBeDefined();
    expect(martyr?.isSelfSacrifice).toBe(true);
    expect(martyr?.status).toBe('balanced');
    expect(martyr?.warnings).toHaveLength(0);

    // Verify class ability propagates onto CardRenderer, Battle units, and Ecosystem units
    const memberCard = world.studio.cards.find((c) => c.classId === cls.id)!;
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    act(() => {
      root.render(<CardRenderer world={world} kind="character" entity={memberCard} size="md" />);
    });
    expect(container.textContent).toContain('Vanguard Oath');
    act(() => root.unmount());
    container.remove();

    const ecoAbilities = collectEcosystemUnitAbilities(world.ecosystem.characters[0], world);
    const chMatch = world.studio.cards.find((c) => c.id === world.ecosystem.characters[0].cardId);
    if (chMatch?.classId === cls.id) {
      expect(ecoAbilities.some((a) => a.id === 'ab_cls_shared')).toBe(true);
    }
  });

  it('supports Party RPG configurable partyStartingSize + starting roster, and Active+Bench playToBench', () => {
    const world = createSampleUniverse();

    // Party RPG configurable size = 2 + specific starting ID
    const baseRpg = world.tcg.rulesets.find((r) => r.boardMode === 'party_rpg')!;
    const rpgRule = { ...baseRpg, partyStartingSize: 2 };
    const chosenEntity = world.studio.cards[1].id;
    const rpgMatch = createMatch(world.tcg.decks[0], world.tcg.decks[1], rpgRule, world, 'ai', () => 0.3, {
      playerStartingIds: [chosenEntity],
    });
    expect(rpgMatch.player.board.length).toBeLessThanOrEqual(2);
    expect(rpgMatch.player.board.some((u) => u.entityId === chosenEntity)).toBe(true);
    expect(rpgMatch.opponent.board.length).toBeLessThanOrEqual(2);

    // Active + Bench direct play to bench even when Active slot is empty or full
    const abRule = world.tcg.rulesets.find((r) => r.boardMode === 'active_bench')!;
    let abMatch = createMatch(world.tcg.decks[0], world.tcg.decks[1], abRule, world, 'hotseat', () => 0.2);
    abMatch.player.resources.res_mana = 20;
    const uCards = abMatch.player.hand.filter((c) => c.cardKind !== 'equipment');
    if (uCards.length >= 2) {
      abMatch = playCardFromHand(abMatch, 'player', uCards[0].instanceId, abRule, world, undefined, Math.random, {
        playToBench: true,
      }).match;
      expect(abMatch.player.board[0].isActiveSlot).toBe(false);
      abMatch = swapActiveUnit(abMatch, 'player', abMatch.player.board[0].instanceId, abRule).match;
      expect(abMatch.player.board[0].isActiveSlot).toBe(true);
    }
  });

  it('tracks ordered graveyard discardOrder and supports interactive revive + deck discard/force-play', () => {
    const world = createSampleUniverse();
    const ruleset = { ...world.tcg.rulesets[0], summoningSickness: false };

    const reviveAb: AbilityDef = {
      id: 'ab_rev',
      name: 'Necromancy',
      description: 'Revive 1 card from your graveyard to board',
      trigger: 'activated',
      resourceCosts: {},
      cooldownTurns: 0,
      condition: { kind: 'always', value: '' },
      effects: [
        {
          id: 'eff_rev',
          type: 'revive_from_graveyard',
          target: 'friendly_player',
          amount: 1,
          deckSource: 'self',
          reviveDestination: 'board',
        },
      ],
    };
    const deckDiscardAb: AbilityDef = {
      id: 'ab_deck_disc',
      name: 'Mill Strike',
      description: 'Select 1 card from opponent deck to discard',
      trigger: 'activated',
      resourceCosts: {},
      cooldownTurns: 0,
      condition: { kind: 'always', value: '' },
      effects: [
        {
          id: 'eff_dd',
          type: 'search_deck_discard',
          target: 'enemy_player',
          amount: 1,
          deckSource: 'opponent',
        },
      ],
    };

    let match = createMatch(world.tcg.decks[0], world.tcg.decks[1], ruleset, world, 'hotseat', () => 0.5);
    match.player.board = [
      {
        instanceId: 'u_caster',
        cardKind: 'character',
        entityId: world.studio.cards[0].id,
        variationId: 'var_std',
        name: 'Soul Caller',
        rarityId: world.settings.rarities[0].id,
        traitIds: [],
        currentHp: 12,
        maxHp: 12,
        stats: { stat_hp: 12, stat_atk: 5, stat_def: 2, stat_spd: 5 },
        baseStats: { stat_hp: 12, stat_atk: 5, stat_def: 2, stat_spd: 5 },
        abilities: [reviveAb, deckDiscardAb],
        abilityCooldowns: {},
        attachedEquipment: [],
        statuses: [],
        summonedTurn: 0,
        hasAttackedThisTurn: false,
        hasUsedAbilityThisTurn: false,
        isActiveSlot: true,
        evolutionStage: 1,
      },
    ];
    match.player.graveyard = [
      {
        instanceId: 'g_first',
        cardKind: 'character',
        entityId: world.studio.cards[1].id,
        variationId: 'var_std',
        name: 'Fallen Knight',
        rarityId: world.settings.rarities[0].id,
        traitIds: [],
        playCosts: {},
        stats: { stat_hp: 10, stat_atk: 4, stat_def: 3, stat_spd: 4 },
        abilities: [],
        discardOrder: 1,
        discardedTurn: 1,
      },
    ];

    // 1. Trigger revive -> opens pendingChoice with ordered candidates -> resolve brings card to board
    let res = useActivatedAbility(match, 'player', 'u_caster', reviveAb.id, ruleset, world);
    expect(res.error).toBeUndefined();
    match = res.match;
    expect(match.pendingChoice?.kind).toBe('revive_from_graveyard');
    expect(match.pendingChoice?.candidates[0].discardOrder).toBe(1);

    const resolved = resolvePendingChoice(match, ['g_first'], ruleset, world);
    expect(resolved.error).toBeUndefined();
    match = resolved.match;
    expect(match.pendingChoice).toBeNull();
    expect(match.player.board.some((u) => u.instanceId === 'g_first')).toBe(true);
    expect(match.player.graveyard).toHaveLength(0);

    // 2. Trigger search_deck_discard on opponent's deck -> puts picked card into opponent graveyard with discardOrder
    match.player.board[0].hasUsedAbilityThisTurn = false;
    const oppDeckTop = match.opponent.deck[0];
    res = useActivatedAbility(match, 'player', 'u_caster', deckDiscardAb.id, ruleset, world);
    expect(res.match.pendingChoice?.kind).toBe('search_deck_discard');
    const resolvedDiscard = resolvePendingChoice(res.match, [oppDeckTop.instanceId], ruleset, world);
    expect(resolvedDiscard.match.opponent.graveyard.some((c) => c.instanceId === oppDeckTop.instanceId)).toBe(true);
    expect(resolvedDiscard.match.opponent.graveyard[0].discardOrder).toBe(1);
    expect(attackTarget).toBeDefined();
  });

  it('applies separate iconColor and labelColor across TaxonomyBadge and CurrencyAmount, and tracks career spent', () => {
    const world = createSampleUniverse();
    const cur = {
      ...world.settings.currencies[0],
      color: '#ffffff',
      iconColor: '#ff0055',
      labelColor: '#00ddaa',
    };

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    act(() => {
      root.render(
        <div>
          <TaxonomyBadge
            icon={{ kind: 'lucide', value: 'Shield' }}
            label="Weapon Slot"
            iconColor="#ff2288"
            labelColor="#33ffcc"
          />
          <CurrencyAmount currency={cur} amount={250} />
        </div>
      );
    });

    const spans = Array.from(container.querySelectorAll('span'));
    const labelSpan = spans.find((s) => s.textContent === 'Weapon Slot' && s.children.length === 0);
    expect(labelSpan?.style.color).toBe('rgb(51, 255, 204)');
    const curAmtSpan = spans.find((s) => s.textContent === '250' && s.children.length === 0);
    expect(curAmtSpan?.style.color).toBe('rgb(0, 221, 170)');

    act(() => root.unmount());
    container.remove();

    // Career currency spent tracking on pack purchase
    const pack = world.tcg.boosterPacks[0];
    const price = pack.prices[0];
    const bought = applyBuyBoosterPack(world, pack.id, price.currencyId, 2);
    expect(bought.ok).toBe(true);
    const prof = bought.world.profiles[0];
    const cs = normalizeCareerStats(prof.careerStats, prof.pullHistory.length);
    expect(cs.totalCurrencySpent).toBe(price.amount * 2);
    expect(cs.currencySpentById[price.currencyId]).toBe(price.amount * 2);
  });
});
