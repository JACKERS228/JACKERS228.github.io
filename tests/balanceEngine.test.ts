import { describe, expect, it } from 'vitest';
import { createBlankWorld } from '../src/data/defaultWorld';
import { createSampleUniverse } from '../src/data/sampleUniverse';
import { analyzeCardBalance } from '../src/engine/balanceEngine';

describe('balanceEngine card meta analyzer', () => {
  it('handles an empty roster gracefully', () => {
    const blank = createBlankWorld('Empty');
    const report = analyzeCardBalance(blank);
    expect(report.cards).toHaveLength(0);
    expect(report.overpoweredCount).toBe(0);
    expect(report.rosterMean).toBe(0);
  });

  it('flags outlier god-cards with warnings while keeping normal cards balanced', () => {
    const world = createSampleUniverse();
    const normalCard = world.studio.cards[0];

    // Clone an ultra-overpowered card at Common rarity + 0 cost + Destroy All Enemies
    world.studio.cards.push({
      ...normalCard,
      id: 'card_god_outlier',
      name: 'Omega Worldender',
      rarityId: world.settings.rarities[0].id, // Common
      playCosts: { res_mana: 0 },
      stats: { stat_hp: 150, stat_atk: 65, stat_def: 35, stat_spd: 30 },
      abilities: [
        {
          id: 'ab_wipe',
          name: 'Obliterate All',
          description: 'Destroy All Enemy Units (AoE)',
          trigger: 'on_play',
          resourceCosts: {},
          cooldownTurns: 0,
          condition: { kind: 'always', value: '' },
          effects: [{ id: 'e_wipe', type: 'destroy', target: 'all_enemies', amount: 1 }],
        },
      ],
    });

    const report = analyzeCardBalance(world);
    const outlier = report.cards.find((c) => c.cardId === 'card_god_outlier');
    expect(outlier).toBeDefined();
    expect(outlier?.status).toBe('overpowered');
    expect(outlier?.warnings.length).toBeGreaterThanOrEqual(2);
    expect(report.overpoweredCount).toBeGreaterThanOrEqual(1);
  });
});
