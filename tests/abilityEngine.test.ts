import { describe, expect, it } from 'vitest';
import { createSampleUniverse } from '../src/data/sampleUniverse';
import { createMatch, endTurn, playCardFromHand } from '../src/engine/battleEngine';
import { applyStatusToUnit, getUnitEffectiveStat, processTurnStartStatuses } from '../src/engine/abilityEngine';
import type { StatusDef } from '../src/types';

describe('abilityEngine & custom statuses', () => {
  it('executes user-defined custom Statuses with multiple mechanical behaviors', () => {
    const world = createSampleUniverse();

    // Add a custom user-defined status: "Frostbite Fury" (+4 ATK, -2 DoT, blocks abilities)
    const customStatus: StatusDef = {
      id: 'sts_custom_fury',
      name: 'Frostbite Fury',
      description: 'Boosts ATK by +4, deals 2 DoT, and blocks activated abilities.',
      color: '#06b6d4',
      icon: { kind: 'lucide', value: 'Snowflake' },
      polarity: 'neutral',
      stackable: true,
      defaultDuration: 3,
      behaviors: [
        { type: 'stat_modifier', statId: 'stat_atk', amount: 4, isPercent: false },
        { type: 'damage_over_time', amount: 2, isPercentMaxHp: false },
        { type: 'prevent_action', blocksAttack: false, blocksAbility: true },
      ],
    };
    world.settings.statuses.push(customStatus);

    const ruleset = world.tcg.rulesets[0];
    const match = createMatch(world.tcg.decks[0], world.tcg.decks[1], ruleset, world, 'ai', () => 0.4);
    match.player.resources.res_mana = 10;

    const firstChar = match.player.hand.find((c) => c.cardKind === 'character')!;
    const { match: afterPlay } = playCardFromHand(match, 'player', firstChar.instanceId, ruleset, world);
    const unit = afterPlay.player.board[0];
    const baseAtk = unit.stats.stat_atk;
    const baseHp = unit.currentHp;

    applyStatusToUnit(unit, 'sts_custom_fury', 2, world.settings, afterPlay);
    expect(getUnitEffectiveStat(unit, 'stat_atk', world.settings)).toBe(baseAtk + 4);

    processTurnStartStatuses(afterPlay.player, ruleset, world.settings, afterPlay);
    expect(unit.currentHp).toBe(baseHp - 2);
  });

  it('respects feature toggle when statuses are disabled', () => {
    const world = createSampleUniverse();
    world.settings.featureToggles.statuses = false;

    const ruleset = world.tcg.rulesets[0];
    const match = createMatch(world.tcg.decks[0], world.tcg.decks[1], ruleset, world, 'ai', () => 0.3);
    match.player.resources.res_mana = 10;
    const firstChar = match.player.hand.find((c) => c.cardKind === 'character')!;
    const { match: afterPlay } = playCardFromHand(match, 'player', firstChar.instanceId, ruleset, world);

    const unit = afterPlay.player.board[0];
    applyStatusToUnit(unit, 'sts_burn', 3, world.settings, afterPlay);
    expect(unit.statuses).toHaveLength(0);

    const ended = endTurn(afterPlay, ruleset, world);
    expect(ended.activeSide).toBe('opponent');
  });

  it('summons tokens with configured HP/DEF stats, only creates defined stats, and executes token abilities', () => {
    const world = createSampleUniverse();
    const ruleset = world.tcg.rulesets[0];
    // Keep only Health and Defense stats defined in world settings
    world.settings.stats = world.settings.stats.filter(
      (s) => s.battleRole === 'health' || s.battleRole === 'defense'
    );
    const hpStat = world.settings.stats.find((s) => s.battleRole === 'health')!;
    const defStat = world.settings.stats.find((s) => s.battleRole === 'defense')!;

    const match = createMatch(world.tcg.decks[0], world.tcg.decks[1], ruleset, world, 'ai', () => 0.4);
    match.player.resources.res_mana = 10;
    const card = match.player.hand.find((c) => c.cardKind === 'character')!;
    card.abilities = [
      {
        id: 'ab_summon_guardian',
        name: 'Raise Bastion',
        description: 'Summons an Iron Ward token',
        trigger: 'on_play',
        resourceCosts: {},
        cooldownTurns: 0,
        condition: { kind: 'always', value: '' },
        effects: [
          {
            id: 'eff_tok',
            type: 'summon_token',
            target: 'self',
            amount: 1,
            tokenName: 'Iron Ward',
            tokenHp: 7,
            tokenDef: 6,
            tokenColor: '#22c55e',
            tokenStats: {
              [hpStat.id]: 7,
              [defStat.id]: 6,
            },
            tokenAbilities: [
              {
                id: 'ab_tok_aura',
                name: 'Ward Shield',
                description: 'Grants +2 DEF on summon',
                trigger: 'on_play',
                resourceCosts: {},
                cooldownTurns: 0,
                condition: { kind: 'always', value: '' },
                effects: [
                  {
                    id: 'eff_tok_buff',
                    type: 'buff_stat',
                    target: 'self',
                    statId: defStat.id,
                    amount: 2,
                  },
                ],
              },
            ],
          },
        ],
      },
    ];

    const { match: afterPlay } = playCardFromHand(match, 'player', card.instanceId, ruleset, world);
    const token = afterPlay.player.board.find((u) => u.cardKind === 'token')!;
    expect(token).toBeDefined();
    expect(token.name).toBe('Iron Ward');
    expect(token.currentHp).toBe(7);
    expect(token.maxHp).toBe(7);
    // Token only carries defined HP and DEF keys (no phantom stat_atk key)
    expect(Object.keys(token.stats).sort()).toEqual([hpStat.id, defStat.id].sort());
    // Token ability ran on summon and boosted its DEF from 6 -> 8
    expect(token.stats[defStat.id]).toBe(8);
    expect(token.abilities).toHaveLength(1);
    expect(token.abilities[0].name).toBe('Ward Shield');
  });
});
