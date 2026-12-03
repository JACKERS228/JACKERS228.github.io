import { describe, expect, it } from 'vitest';
import { createSampleUniverse } from '../src/data/sampleUniverse';
import { calculatePackOdds, calculateSetCompletion, openBoosterPack } from '../src/engine/packEngine';

describe('packEngine', () => {
  it('opens the exact number of cards and respects guaranteed rarity slots', () => {
    const world = createSampleUniverse();
    const pack = world.tcg.boosterPacks[0]; // Founders Core Pack: 5 cards, slot 1 guaranteed Rare+

    const pulls = openBoosterPack(pack, world.studio, world.settings, () => 0.25);
    expect(pulls).toHaveLength(pack.cardsPerPack);

    const rareOrHigher = ['rar_rare', 'rar_epic', 'rar_mythic'];
    expect(rareOrHigher).toContain(pulls[0].rarityId);
    expect(pulls[0].slotLabel).toBe('Guaranteed Rare+');
  });

  it('includes standalone pets & equipment when enabled and gracefully falls back when a pool rarity is empty', () => {
    const world = createSampleUniverse();
    const customPack = {
      ...world.tcg.boosterPacks[1],
      cardsPerPack: 4,
      poolMode: 'explicit' as const,
      explicitCardIds: ['pet_emberfox', 'eq_sunblade'],
      includeStandalonePets: true,
      includeStandaloneEquipment: true,
      slotRules: [
        {
          id: 'slot_missing',
          label: 'Fallback Slot',
          count: 1,
          allowedRarityIds: ['rar_common'], // Neither pet_emberfox (rare) nor eq_sunblade (epic) is common
          allowCharacters: true,
          allowPets: true,
          allowEquipment: true,
        },
      ],
    };

    const pulls = openBoosterPack(customPack, world.studio, world.settings, () => 0.5);
    expect(pulls).toHaveLength(4);
    expect(pulls.every((p) => p.cardKind === 'pet' || p.cardKind === 'equipment')).toBe(true);
  });

  it('calculates normalized rarity probabilities summing to 100%', () => {
    const world = createSampleUniverse();
    const pack = world.tcg.boosterPacks[0];
    const odds = calculatePackOdds(pack, world.studio, world.settings);
    const totalPct = odds.reduce((sum, o) => sum + o.probabilityPct, 0);
    expect(totalPct).toBeCloseTo(100, 4);
  });

  it('filters packs by setId when poolMode is set and tracks Set Completion accurately', () => {
    const world = createSampleUniverse();
    const setPack = {
      ...world.tcg.boosterPacks[0],
      poolMode: 'set' as const,
      poolSetId: 'set_relics',
      slotRules: [],
    };
    const pulls = openBoosterPack(setPack, world.studio, world.settings, () => 0.3);
    expect(pulls.length).toBeGreaterThan(0);
    // All entities in set_relics are pets or equipment
    expect(pulls.every((p) => p.cardKind === 'pet' || p.cardKind === 'equipment')).toBe(true);

    const summary = calculateSetCompletion('set_core', world.studio, world.tcg.collection, world.settings);
    expect(summary.totalItems).toBeGreaterThan(0);
    expect(summary.isStandardComplete).toBe(true);
    expect(summary.isMasterComplete).toBe(false);
  });

  it('overrides card setId when pack.assignedSetId is defined and counts toward Set Completion', () => {
    const world = createSampleUniverse();
    const packWithSet = {
      ...world.tcg.boosterPacks[0],
      assignedSetId: 'set_relics',
      poolMode: 'all' as const,
      slotRules: [],
      cardsPerPack: 3,
    };

    const pulls = openBoosterPack(packWithSet, world.studio, world.settings, () => 0.1);
    expect(pulls).toHaveLength(3);
    expect(pulls.every((p) => p.setId === 'set_relics')).toBe(true);

    // Put pulled entry into collection with pack's setId and verify set tracker counts it
    const pulled = pulls[0];
    const collectionWithPull = [
      {
        id: 'col_override_test',
        cardKind: pulled.cardKind,
        entityId: pulled.entityId,
        variationId: pulled.variationId,
        setId: pulled.setId,
        quantity: 1,
        obtainedFromPacks: 1,
        obtainedDirect: 0,
        firstObtainedAt: Date.now(),
      },
    ];

    const completion = calculateSetCompletion(
      'set_relics',
      world.studio,
      collectionWithPull,
      world.settings,
      [packWithSet]
    );
    expect(completion.ownedUniqueCount).toBeGreaterThanOrEqual(1);
    expect(completion.totalItems).toBeGreaterThanOrEqual(2);
  });
});
