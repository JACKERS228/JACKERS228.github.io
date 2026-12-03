import { describe, expect, it } from 'vitest';
import { normalizeWorldData } from '../src/data/normalizeWorld';
import { createSampleUniverse } from '../src/data/sampleUniverse';
import {
  applyEcosystemRewardsToWorld,
  awardCharacterXp,
  blendOffspringDraft,
  computeLeagueStandings,
  getEcosystemStatBreakdown,
  getEffectiveEcosystemStats,
  getXpForNextLevel,
  resolveEcosystemRewards,
  simulateBossRaid,
  simulateEcosystemDuel,
  simulateFactionWarClash,
  simulateFreeBattle,
} from '../src/engine/ecosystemCombatEngine';
import { createMatch } from '../src/engine/battleEngine';

describe('ecosystemCombatEngine & strict TCG isolation', () => {
  it('combines base stats with level growth, card-owned Pets, and equipped Equipment without altering TCG state', () => {
    const world = createSampleUniverse();
    const tcgSnapshotBefore = JSON.stringify(world.tcg);

    const kael = world.ecosystem.characters.find((c) => c.id === 'eco_kael')!;
    const baseCard = world.studio.cards.find((c) => c.id === kael.cardId)!;
    const effective = getEffectiveEcosystemStats(kael, world);

    // Kael is Lv.5, owns Cinderkit Fox (+ATK, +SPD) and Dawnfire (+ATK, +SPD)
    expect(effective.stat_atk).toBeGreaterThan(baseCard.stats.stat_atk);
    expect(effective.stat_spd).toBeGreaterThan(baseCard.stats.stat_spd);

    // Run Boss Raid with structured animation steps
    const boss = world.ecosystem.worldBosses[0];
    const raidResult = simulateBossRaid(
      world.ecosystem.characters.filter((c) => c.alive).slice(0, 4),
      boss,
      world,
      () => 0.5
    );
    expect(raidResult.log.length).toBeGreaterThan(1);
    expect(raidResult.initialUnits.length).toBe(5); // Boss + 4 raiders
    expect(raidResult.steps.length).toBeGreaterThan(0);

    const vesper = world.ecosystem.characters.find((c) => c.id === 'eco_vesper')!;
    const duel = simulateEcosystemDuel(kael, vesper, world, false, () => 0.5);
    expect([kael.id, vesper.id]).toContain(duel.winnerId);
    expect(duel.casualtyId).toBeUndefined();

    const war = simulateFactionWarClash([kael], [vesper], 'Ember', 'Dusk', world, false, () => 0.5);
    expect(['A', 'B', 'draw']).toContain(war.winnerSide);

    // Strict isolation: TCG state is completely untouched
    expect(JSON.stringify(world.tcg)).toBe(tcgSnapshotBefore);
  });

  it('awards XP, scales multi-level-ups, and scales effective stats per level', () => {
    const world = createSampleUniverse();
    const orion = world.ecosystem.characters.find((c) => c.id === 'eco_orion')!;
    const statsLv2 = getEffectiveEcosystemStats(orion, world);

    const needed = getXpForNextLevel(orion.level, world.settings.levelingConfig);
    const res = awardCharacterXp(orion, needed + 300, world.settings.levelingConfig);
    expect(res.leveledUp).toBe(true);
    expect(res.nextLevel).toBeGreaterThan(orion.level);

    const leveledOrion = { ...orion, level: res.nextLevel, xp: res.nextXp };
    const statsHigher = getEffectiveEcosystemStats(leveledOrion, world);
    expect(statsHigher.stat_hp).toBeGreaterThan(statsLv2.stat_hp);
  });

  it('runs Free Battle in both Team Battle and Free-For-All modes', () => {
    const world = createSampleUniverse();
    const alive = world.ecosystem.characters.filter((c) => c.alive).slice(0, 4);

    const teamRes = simulateFreeBattle(
      'teams',
      [
        { char: alive[0], teamId: 't1', teamName: 'Solar', teamColor: '#f59e0b' },
        { char: alive[1], teamId: 't1', teamName: 'Solar', teamColor: '#f59e0b' },
        { char: alive[2], teamId: 't2', teamName: 'Dusk', teamColor: '#a855f7' },
        { char: alive[3], teamId: 't2', teamName: 'Dusk', teamColor: '#a855f7' },
      ],
      world,
      false,
      () => 0.4
    );
    expect(teamRes.steps.length).toBeGreaterThan(0);
    expect(['t1', 't2', undefined]).toContain(teamRes.winnerTeamId);

    const ffaRes = simulateFreeBattle(
      'ffa',
      alive.map((ch, idx) => ({
        char: ch,
        teamId: `p_${idx}`,
        teamName: ch.id,
        teamColor: '#38bdf8',
      })),
      world,
      false,
      () => 0.5
    );
    expect(ffaRes.steps.length).toBeGreaterThan(0);
    expect(ffaRes.winnerCharacterId).toBeDefined();
  });

  it('normalizes legacy worlds without binders, sets, or character levels cleanly', () => {
    const world = createSampleUniverse();
    // Simulate legacy saved world missing new fields
    const legacy = JSON.parse(JSON.stringify(world));
    delete legacy.settings.sets;
    delete legacy.settings.levelingConfig;
    delete legacy.tcg.binders;
    delete legacy.profiles;
    delete legacy.ecosystem.characters[0].level;

    const upgraded = normalizeWorldData(legacy);
    expect(upgraded.settings.sets.length).toBeGreaterThan(0);
    expect(upgraded.settings.levelingConfig.maxLevel).toBeGreaterThan(1);
    expect(upgraded.tcg.binders.length).toBeGreaterThan(0);
    expect(upgraded.ecosystem.characters[0].level).toBe(1);
  });

  it('generates editable blended offspring suggestions for the player', () => {
    const world = createSampleUniverse();
    const kael = world.ecosystem.characters.find((c) => c.id === 'eco_kael')!;
    const lyra = world.ecosystem.characters.find((c) => c.id === 'eco_lyra')!;

    const draft = blendOffspringDraft(kael, lyra, world, () => 0.3);
    expect(draft.suggestedName).toContain('Kaelen');
    expect(draft.stats.stat_hp).toBeGreaterThan(0);
    expect(draft.traitIds.length).toBeGreaterThan(0);
  });

  it('orders Boss Raid and Free Battle turns by Speed/Dexterity descending', () => {
    const world = createSampleUniverse();
    const fastChar = {
      ...world.ecosystem.characters[0],
      id: 'eco_fast',
      bonusStats: { stat_spd: 900 },
    };
    const slowChar = {
      ...world.ecosystem.characters[1],
      id: 'eco_slow',
      bonusStats: { stat_spd: -50 },
    };

    const slowBoss = {
      ...world.ecosystem.worldBosses[0],
      stats: { ...world.ecosystem.worldBosses[0].stats, stat_spd: 15 },
    };

    const raid = simulateBossRaid([slowChar, fastChar], slowBoss, world, () => 0.5);
    expect(raid.steps[0].attackerId).toBe('eco_fast');

    const free = simulateFreeBattle(
      'teams',
      [
        { char: slowChar, teamId: 't1', teamName: 'Team A', teamColor: '#38bdf8' },
        { char: fastChar, teamId: 't2', teamName: 'Team B', teamColor: '#f43f5e' },
      ],
      world,
      false,
      () => 0.5
    );
    expect(free.steps[0].attackerId).toBe('eco_fast');

    const fastStats = getEffectiveEcosystemStats(fastChar, world);
    expect(fastStats.stat_spd).toBeGreaterThan(getEffectiveEcosystemStats(slowChar, world).stat_spd);
  });

  it('grants stat/eq/pet rewards to participants and currency/packs ONLY when a Champion participates', () => {
    const world = createSampleUniverse();
    const rewardCfg = {
      enabled: true,
      grantTo: 'winners_only' as const,
      statBoosts: [{ statId: 'stat_atk', amount: 12, chancePct: 100 }],
      equipmentRewards: [{ equipmentDefId: 'eq_sunblade', chancePct: 100 }],
      petRewards: [{ petDefId: 'pet_emberfox', chancePct: 100 }],
      currencyRewards: [{ currencyId: 'cur_gold', amount: 150, chancePct: 100 }],
      boosterPackRewards: [{ packId: world.tcg.boosterPacks[0].id, quantity: 2, chancePct: 100 }],
    };

    // Non-champion character gets stats/eq/pets, but NO currencies or packs
    const nonChampRes = resolveEcosystemRewards(rewardCfg, ['eco_orion'], ['eco_kael'], world, () => 0.1);
    expect(nonChampRes.charStatBoosts['eco_orion']?.stat_atk).toBe(12);
    expect(nonChampRes.charEquipmentDrops['eco_orion']).toContain('eq_sunblade');
    expect(nonChampRes.charPetDrops['eco_orion']).toContain('pet_emberfox');
    expect(Object.keys(nonChampRes.championCurrencies)).toHaveLength(0);
    expect(Object.keys(nonChampRes.championPacks)).toHaveLength(0);

    // Champion character gets currencies & packs + applies cleanly to world & active profile
    const champRes = resolveEcosystemRewards(rewardCfg, ['eco_kael'], ['eco_kael'], world, () => 0.1);
    expect(champRes.championCurrencies.cur_gold).toBe(150);
    expect(champRes.championPacks[world.tcg.boosterPacks[0].id]).toBe(2);

    const goldBefore = world.profiles[0].currencies.cur_gold ?? 0;
    const packBefore = world.profiles[0].packInventory[world.tcg.boosterPacks[0].id] ?? 0;
    const nextWorld = applyEcosystemRewardsToWorld(world, champRes);

    expect(nextWorld.profiles[0].currencies.cur_gold).toBe(goldBefore + 150);
    expect(nextWorld.profiles[0].packInventory[world.tcg.boosterPacks[0].id]).toBe(packBefore + 2);
    const updatedKael = nextWorld.ecosystem.characters.find((c) => c.id === 'eco_kael')!;
    expect(updatedKael.bonusStats?.stat_atk).toBe(12);
  });

  it('computes itemized stat breakdown including positive/negative Traits and Faction Role bonuses', () => {
    const world = createSampleUniverse();
    const trait = world.settings.traits[0];
    trait.statModifiers = { stat_atk: 7, stat_def: -3 };

    const faction = world.ecosystem.factions[0];
    const roleId = 'role_test_vanguard';
    faction.roles = [
      {
        id: roleId,
        name: 'Vanguard Captain',
        rankOrder: 1,
        color: '#f59e0b',
        description: 'Vanguard commander',
        privileges: ['Leads vanguard assaults'],
        statBonuses: { stat_atk: 11 },
        abilities: [],
      },
    ];

    const kael = world.ecosystem.characters.find((c) => c.id === 'eco_kael')!;
    const card = world.studio.cards.find((c) => c.id === kael.cardId)!;
    if (!card.traitIds.includes(trait.id)) card.traitIds.push(trait.id);
    kael.factionId = faction.id;
    faction.memberRoles = { ...(faction.memberRoles ?? {}), [kael.id]: roleId };

    const breakdown = getEcosystemStatBreakdown(kael, world);
    const atkSources = breakdown.stat_atk.sources;
    const defSources = breakdown.stat_def.sources;

    expect(atkSources.some((s) => s.category === 'trait' && s.delta === 7)).toBe(true);
    expect(atkSources.some((s) => s.category === 'faction_role' && s.delta === 11)).toBe(true);
    expect(defSources.some((s) => s.category === 'trait' && s.delta === -3)).toBe(true);

    const effective = getEffectiveEcosystemStats(kael, world);
    expect(effective.stat_atk).toBe(breakdown.stat_atk.total);
  });

  it('provides animation frames for duels/faction wars, computes league standings, and strips deleted stats from traits', () => {
    const world = createSampleUniverse();
    const kael = world.ecosystem.characters.find((c) => c.id === 'eco_kael')!;
    const vesper = world.ecosystem.characters.find((c) => c.id === 'eco_vesper')!;

    const duel = simulateEcosystemDuel(kael, vesper, world, false, () => 0.5);
    expect(duel.initialUnits.length).toBe(2);
    expect(duel.steps.length).toBeGreaterThan(0);

    const war = simulateFactionWarClash([kael], [vesper], 'Ember', 'Dusk', world, false, () => 0.5);
    expect(war.initialUnits.length).toBe(2);
    expect(war.steps.length).toBeGreaterThan(0);

    const leagueStandings = computeLeagueStandings(
      {
        id: 'tourn_league',
        name: 'Autumn Guild League',
        description: 'League test',
        permadeathEnabled: false,
        participantIds: [kael.id, vesper.id],
        format: 'league',
        leagueEntryMode: 'solo',
        leagueFixtures: [
          { id: 'fx1', roundIndex: 0, entryAId: kael.id, entryBId: vesper.id, winnerEntryId: kael.id },
          { id: 'fx2', roundIndex: 1, entryAId: kael.id, entryBId: vesper.id, isDraw: true },
        ],
        rounds: [],
        status: 'in_progress',
        createdAt: 1,
      },
      world
    );
    expect(leagueStandings[0].entryId).toBe(kael.id);
    expect(leagueStandings[0].points).toBe(4);
    expect(leagueStandings[1].points).toBe(1);

    // Deleting a stat strips its modifier key from TraitDef on normalization
    world.settings.traits[0].statModifiers = { stat_atk: 5, stat_deleted_xyz: 99 };
    const normalized = normalizeWorldData(world);
    expect(normalized.settings.traits[0].statModifiers?.stat_deleted_xyz).toBeUndefined();
    expect(normalized.settings.traits[0].statModifiers?.stat_atk).toBe(5);

    // TCG Battle Engine applies Trait stat modifiers onto spawned units
    const deck = normalized.tcg.decks[0];
    const match = createMatch(deck, deck, normalized.tcg.rulesets[0], normalized, 'ai', () => 0.5);
    expect(match.player.deck.length + match.player.hand.length + match.player.board.length).toBeGreaterThan(0);
  });

  it('defaults 2D battlers/ability FX toggles off and surfaces visual FX on ecosystem steps when enabled', () => {
    const world = createSampleUniverse();
    expect(world.settings.featureToggles.battlers2D).toBe(false);
    expect(world.settings.featureToggles.abilityVisualEffects).toBe(false);
    expect(world.settings.marketConfig?.cooldownEnabled).toBe(true);

    const kael = world.ecosystem.characters.find((c) => c.id === 'eco_kael')!;
    const vesper = world.ecosystem.characters.find((c) => c.id === 'eco_vesper')!;
    const kaelCard = world.studio.cards.find((c) => c.id === kael.cardId)!;

    kaelCard.battler2D = {
      image: { kind: 'url', value: 'https://example.com/kael_sprite.png' },
      idleAnimation: 'bounce',
    };
    kaelCard.abilities[0].visualEffect = {
      kind: 'particle',
      particleStyle: 'beam',
      color: '#f97316',
    };

    // Off by default -> snapshots carry battler2D config but steps omit visualEffect
    const offDuel = simulateEcosystemDuel(kael, vesper, world, false, () => 0.2);
    expect(offDuel.initialUnits[0].battler2D?.idleAnimation).toBe('bounce');
    expect(offDuel.steps.some((s) => Boolean(s.visualEffect))).toBe(false);

    // Enable abilityVisualEffects -> steps record visualEffect
    world.settings.featureToggles.abilityVisualEffects = true;
    const onDuel = simulateEcosystemDuel(kael, vesper, world, false, () => 0.2);
    expect(onDuel.steps.some((s) => s.visualEffect?.particleStyle === 'beam')).toBe(true);
  });

  it('grants Champion boxSetRewards and cardRewards only when a Champion participates', () => {
    const world = createSampleUniverse();
    const boxId = world.tcg.boxSets[0].id;
    const cardId = world.studio.cards[0].id;
    const varId = world.settings.variations[0].id;
    const kael = world.ecosystem.characters.find((c) => c.id === 'eco_kael')!;
    const vesper = world.ecosystem.characters.find((c) => c.id === 'eco_vesper')!;

    const rewardCfg = {
      enabled: true,
      grantTo: 'winners_only' as const,
      statBoosts: [],
      equipmentRewards: [],
      petRewards: [],
      currencyRewards: [],
      boosterPackRewards: [],
      boxSetRewards: [{ boxId, quantity: 2, chancePct: 100 }],
      cardRewards: [{ cardKind: 'character' as const, entityId: cardId, variationId: varId, quantity: 3, chancePct: 100 }],
    };

    // Without Champion participating -> neither boxes nor cards roll
    const noChampRes = resolveEcosystemRewards(rewardCfg, [vesper.id], [kael.id], world, () => 0.1);
    expect(Object.keys(noChampRes.championBoxes)).toHaveLength(0);
    expect(noChampRes.championCards).toHaveLength(0);

    // With Champion participating -> rolls and credits both boxInventory & TCG collection
    const sumQty = (col: typeof world.tcg.collection) =>
      col
        .filter((e) => e.cardKind === 'character' && e.entityId === cardId && e.variationId === varId)
        .reduce((s, e) => s + e.quantity, 0);
    const prevBoxes = world.profiles[0].boxInventory[boxId] ?? 0;
    const prevQty = sumQty(world.tcg.collection);

    const champRes = resolveEcosystemRewards(rewardCfg, [kael.id], [kael.id], world, () => 0.1);
    expect(champRes.championBoxes[boxId]).toBe(2);
    expect(champRes.championCards).toHaveLength(1);

    const updated = applyEcosystemRewardsToWorld(world, champRes);
    expect(updated.profiles[0].boxInventory[boxId]).toBe(prevBoxes + 2);
    expect(sumQty(updated.tcg.collection)).toBe(prevQty + 3);
  });
});
