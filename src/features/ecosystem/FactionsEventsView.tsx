import React, { useState } from 'react';
import { Crown, Flag, LayoutList, Plus, Swords, Trash2, Trophy, Users, X } from 'lucide-react';
import { InfoTooltip } from '../../components/common/InfoTooltip';
import { RewardConfigEditor } from '../../components/ecosystem/RewardConfigEditor';
import { ArtworkDisplay, IconDisplay } from '../../components/media/MediaDisplay';
import { IconRefPicker, ImageRefPicker } from '../../components/media/MediaPicker';
import {
  applyEcosystemRewardsToWorld,
  awardCharacterXp,
  computeLeagueStandings,
  getEcosystemCharacterDisplayName,
  resolveEcosystemRewards,
  simulateEcosystemDuel,
  simulateFactionWarClash,
  simulateFreeBattle,
  type EcosystemBattleStep,
  type EcosystemBattleUnitSnapshot,
} from '../../engine/ecosystemCombatEngine';
import { getActiveProfile } from '../../engine/profileEconomy';
import { useGameStore } from '../../store/useGameStore';
import type {
  Faction,
  FactionWarDef,
  LeagueFixture,
  LeagueTeamDef,
  TournamentDef,
  TournamentMatch,
} from '../../types';
import { makeId } from '../../utils/id';
import { DramaticBattleModal, type BattleRewardSummary } from './DramaticBattleModal';
import { FactionHallModal } from './FactionHallModal';

export const FactionsEventsView: React.FC = () => {
  const {
    activeWorld,
    upsertFaction,
    deleteFaction,
    upsertTournament,
    deleteTournament,
    upsertWar,
    deleteWar,
    updateEcosystem,
    updateWorld,
  } = useGameStore();
  const [subMode, setSubMode] = useState<'factions' | 'tournaments' | 'wars'>('factions');
  const [editingFactionId, setEditingFactionId] = useState<string | null>(null);
  const [hallFactionId, setHallFactionId] = useState<string | null>(null);
  const [activeBattleModal, setActiveBattleModal] = useState<{
    battleTitle: string;
    layout: 'boss_raid' | 'teams' | 'ffa';
    initialUnits: EcosystemBattleUnitSnapshot[];
    steps: EcosystemBattleStep[];
    rewards: BattleRewardSummary;
  } | null>(null);

  if (!activeWorld) return null;
  const { ecosystem, studio, settings } = activeWorld;
  const activeProfile = getActiveProfile(activeWorld);
  const championIds = activeProfile.championCharacterIds;
  const t = settings.featureToggles;
  const living = ecosystem.characters.filter((c) => c.alive);
  const editingFaction = editingFactionId
    ? ecosystem.factions.find((f) => f.id === editingFactionId)
    : undefined;
  const hallFaction = hallFactionId
    ? ecosystem.factions.find((f) => f.id === hallFactionId)
    : undefined;

  const createFaction = () => {
    const f: Faction = {
      id: makeId('fac'),
      name: 'New Faction',
      motto: 'Honor and Glory.',
      lore: 'A newly founded banner in the Living Ecosystem.',
      color: '#38bdf8',
      emblem: { kind: 'lucide', value: 'Flag' },
      memberCharacterIds: [],
      diplomacy: {},
      titles: [],
    };
    upsertFaction(f);
    setEditingFactionId(f.id);
  };

  const createTournament = () => {
    const participants = living.slice(0, 4).map((c) => c.id);
    const round0: TournamentMatch[] = [];
    for (let i = 0; i < participants.length; i += 2) {
      if (participants[i] && participants[i + 1]) {
        round0.push({
          id: makeId('tm'),
          roundIndex: 0,
          participantAId: participants[i],
          participantBId: participants[i + 1],
          log: [],
        });
      }
    }
    const created: TournamentDef = {
      id: makeId('tourn'),
      name: 'Custom Grand Tournament',
      description: 'Hand-picked championship bracket.',
      trophyIcon: { kind: 'lucide', value: 'Trophy' },
      format: 'single_elimination',
      championTitleReward: 'Arena Sovereign',
      permadeathEnabled: false,
      participantIds: participants,
      rounds: round0.length > 0 ? [round0] : [],
      status: 'setup',
      createdAt: Date.now(),
    };
    upsertTournament(created);
  };

  const buildBracketRounds = (participantIds: string[]): TournamentMatch[][] => {
    const clean = participantIds.filter((id) => ecosystem.characters.some((c) => c.id === id));
    const round0: TournamentMatch[] = [];
    for (let i = 0; i < clean.length; i += 2) {
      round0.push({
        id: makeId('tm'),
        roundIndex: 0,
        participantAId: clean[i],
        participantBId: clean[i + 1],
        winnerId: clean[i + 1] ? undefined : clean[i],
        log: clean[i + 1] ? [] : ['Advanced via bye.'],
      });
    }
    const rounds: TournamentMatch[][] = round0.length > 0 ? [round0] : [];
    let matchCount = Math.ceil(round0.length / 2);
    let rIdx = 1;
    while (round0.length > 1 && matchCount >= 1) {
      const nextRound: TournamentMatch[] = [];
      for (let m = 0; m < matchCount; m++) {
        nextRound.push({ id: makeId('tm'), roundIndex: rIdx, log: [] });
      }
      rounds.push(nextRound);
      if (matchCount === 1) break;
      matchCount = Math.ceil(matchCount / 2);
      rIdx++;
    }
    return rounds;
  };

  const resolveTournamentMatch = (
    tourn: TournamentDef,
    roundIdx: number,
    matchIdx: number,
    manualWinnerId?: string
  ) => {
    const m = tourn.rounds[roundIdx]?.[matchIdx];
    if (!m || !m.participantAId || !m.participantBId) return;

    const charA = ecosystem.characters.find((c) => c.id === m.participantAId);
    const charB = ecosystem.characters.find((c) => c.id === m.participantBId);
    if (!charA || !charB) return;

    let winnerId = manualWinnerId;
    let loserId = winnerId === charA.id ? charB.id : charA.id;
    let casualtyId: string | undefined;
    let log = ['Manual Winner selected by player.'];
    let simResult: ReturnType<typeof simulateEcosystemDuel> | null = null;

    if (!manualWinnerId) {
      simResult = simulateEcosystemDuel(charA, charB, activeWorld, tourn.permadeathEnabled);
      winnerId = simResult.winnerId;
      loserId = simResult.loserId;
      casualtyId = simResult.casualtyId;
      log = simResult.log;
    }

    const updatedRounds = tourn.rounds.map((r) => r.map((x) => ({ ...x })));
    updatedRounds[roundIdx][matchIdx] = { ...m, winnerId, loserId, casualtyId, log };

    if (updatedRounds[roundIdx + 1]) {
      const nextMatchIdx = Math.floor(matchIdx / 2);
      const isSlotA = matchIdx % 2 === 0;
      if (isSlotA) updatedRounds[roundIdx + 1][nextMatchIdx].participantAId = winnerId;
      else updatedRounds[roundIdx + 1][nextMatchIdx].participantBId = winnerId;
    }

    const isFinal = roundIdx === updatedRounds.length - 1;
    const championId = isFinal ? winnerId : tourn.championId;

    const lvCfg = settings.levelingConfig;
    const xpGrants: BattleRewardSummary['xpGrants'] = [];
    const survivingParticipants = tourn.participantIds.filter((id) => id !== casualtyId);
    const eligibleRewardIds =
      isFinal && tourn.rewards?.enabled
        ? tourn.rewards.grantTo === 'all_survivors'
          ? survivingParticipants
          : winnerId
            ? [winnerId]
            : []
        : [];
    const resolvedRewards = resolveEcosystemRewards(
      tourn.rewards,
      eligibleRewardIds,
      championIds,
      activeWorld
    );

    if (t.ecosystemLevels) {
      const wChar = ecoCharById(winnerId);
      const lChar = ecoCharById(loserId);
      if (wChar) {
        const res = awardCharacterXp(wChar, lvCfg.xpPerWin, lvCfg);
        xpGrants.push({
          charId: wChar.id,
          name: getEcosystemCharacterDisplayName(wChar, activeWorld),
          xpGained: lvCfg.xpPerWin,
          oldLevel: wChar.level ?? 1,
          newLevel: res.nextLevel,
        });
      }
      if (lChar) {
        const res = awardCharacterXp(lChar, lvCfg.xpPerLoss, lvCfg);
        xpGrants.push({
          charId: lChar.id,
          name: getEcosystemCharacterDisplayName(lChar, activeWorld),
          xpGained: lvCfg.xpPerLoss,
          oldLevel: lChar.level ?? 1,
          newLevel: res.nextLevel,
        });
      }
    }

    function ecoCharById(cid?: string) {
      return cid ? ecosystem.characters.find((x) => x.id === cid) : undefined;
    }

    updateWorld((w) => {
      const eco = w.ecosystem;
      const nextTournaments = eco.tournaments.map((tr) =>
        tr.id === tourn.id
          ? {
              ...tr,
              rounds: updatedRounds,
              championId,
              status: isFinal ? ('completed' as const) : ('in_progress' as const),
            }
          : tr
      );

      const nextChars = eco.characters.map((c) => {
        if (c.id === winnerId) {
          const titles =
            isFinal && tourn.championTitleReward && !c.titles.includes(tourn.championTitleReward)
              ? [...c.titles, tourn.championTitleReward]
              : c.titles;
          const lv = t.ecosystemLevels
            ? awardCharacterXp(c, lvCfg.xpPerWin, lvCfg)
            : { nextLevel: c.level ?? 1, nextXp: c.xp ?? 0 };
          return {
            ...c,
            level: lv.nextLevel,
            xp: lv.nextXp,
            titles,
            record: {
              ...c.record,
              wins: c.record.wins + 1,
              tournamentsWon: isFinal ? c.record.tournamentsWon + 1 : c.record.tournamentsWon,
            },
          };
        }
        if (c.id === loserId) {
          const fallen = c.id === casualtyId;
          const lv = t.ecosystemLevels
            ? awardCharacterXp(c, lvCfg.xpPerLoss, lvCfg)
            : { nextLevel: c.level ?? 1, nextXp: c.xp ?? 0 };
          return {
            ...c,
            level: lv.nextLevel,
            xp: lv.nextXp,
            alive: fallen ? false : c.alive,
            statusTag: fallen ? ('fallen' as const) : c.statusTag,
            deathInfo: fallen
              ? {
                  eraLabel: eco.currentEraLabel,
                  causeOfDeath: `Fell in ${tourn.name}.`,
                  executionerCharacterId: winnerId,
                  executionerName: eco.characters.find((x) => x.id === winnerId)
                    ? getEcosystemCharacterDisplayName(
                        eco.characters.find((x) => x.id === winnerId)!,
                        w
                      )
                    : undefined,
                }
              : c.deathInfo,
            record: { ...c.record, losses: c.record.losses + 1 },
          };
        }
        return c;
      });

      const nextWorld = {
        ...w,
        ecosystem: {
          ...eco,
          tournaments: nextTournaments,
          characters: nextChars,
          chronicle: isFinal
            ? [
                {
                  id: makeId('chr'),
                  eraLabel: eco.currentEraLabel,
                  category: 'tournament' as const,
                  text: `${getEcosystemCharacterDisplayName(
                    eco.characters.find((x) => x.id === winnerId)!,
                    w
                  )} won ${tourn.name}!${
                    resolvedRewards.summaryLines.length > 0
                      ? ` Rewards: ${resolvedRewards.summaryLines.join('; ')}`
                      : ''
                  }`,
                  involvedCharacterIds: winnerId ? [winnerId] : [],
                  createdAt: Date.now(),
                },
                ...eco.chronicle,
              ]
            : eco.chronicle,
        },
      };

      return isFinal ? applyEcosystemRewardsToWorld(nextWorld, resolvedRewards) : nextWorld;
    });

    if (simResult) {
      const winnerChar = ecoCharById(winnerId);
      const loserChar = ecoCharById(casualtyId);
      setActiveBattleModal({
        battleTitle: `${tourn.name} — Round ${roundIdx + 1} Matchup`,
        layout: 'ffa',
        initialUnits: simResult.initialUnits,
        steps: simResult.steps,
        rewards: {
          title: winnerChar
            ? `${getEcosystemCharacterDisplayName(winnerChar, activeWorld)} Advances!`
            : 'Match Complete',
          subtitle: isFinal ? `Crowned ${tourn.championTitleReward || 'Tournament Champion'}!` : 'Bracket Matchup Complete',
          victory: true,
          xpGrants,
          casualtyNames: loserChar ? [getEcosystemCharacterDisplayName(loserChar, activeWorld)] : [],
          titlesEarned: isFinal && tourn.championTitleReward ? [tourn.championTitleReward] : [],
          rewardLines: isFinal ? resolvedRewards.summaryLines : [],
        },
      });
    }
  };

  const generateLeagueSchedule = (tourn: TournamentDef) => {
    const entryIds =
      tourn.leagueEntryMode === 'teams'
        ? (tourn.leagueTeams ?? []).filter((tm) => tm.memberIds.length > 0).map((tm) => tm.id)
        : tourn.participantIds;
    const fixtures: LeagueFixture[] = [];
    let roundIdx = 0;
    for (let i = 0; i < entryIds.length; i++) {
      for (let j = i + 1; j < entryIds.length; j++) {
        fixtures.push({
          id: makeId('lfx'),
          roundIndex: (roundIdx++ % Math.max(1, entryIds.length - 1)),
          entryAId: entryIds[i],
          entryBId: entryIds[j],
        });
      }
    }
    upsertTournament({
      ...tourn,
      leagueFixtures: fixtures,
      championId: undefined,
      status: 'in_progress',
    });
  };

  const resolveLeagueFixture = (
    tourn: TournamentDef,
    fixture: LeagueFixture,
    manualOutcome?: 'A' | 'B' | 'draw'
  ) => {
    const isTeamLeague = tourn.leagueEntryMode === 'teams';
    const teamA = isTeamLeague ? tourn.leagueTeams?.find((tm) => tm.id === fixture.entryAId) : undefined;
    const teamB = isTeamLeague ? tourn.leagueTeams?.find((tm) => tm.id === fixture.entryBId) : undefined;
    const membersA = isTeamLeague
      ? ecosystem.characters.filter((c) => c.alive && teamA?.memberIds.includes(c.id))
      : ecosystem.characters.filter((c) => c.id === fixture.entryAId);
    const membersB = isTeamLeague
      ? ecosystem.characters.filter((c) => c.alive && teamB?.memberIds.includes(c.id))
      : ecosystem.characters.filter((c) => c.id === fixture.entryBId);
    if (membersA.length === 0 || membersB.length === 0) return;

    let winnerSide: 'A' | 'B' | 'draw' = manualOutcome ?? 'draw';
    let casualtyIds: string[] = [];
    let modalUnits: EcosystemBattleUnitSnapshot[] | null = null;
    let modalSteps: EcosystemBattleStep[] | null = null;

    if (!manualOutcome) {
      if (!isTeamLeague && membersA[0] && membersB[0]) {
        const sim = simulateEcosystemDuel(membersA[0], membersB[0], activeWorld, tourn.permadeathEnabled);
        winnerSide = sim.winnerId === membersA[0].id ? 'A' : 'B';
        casualtyIds = sim.casualtyId ? [sim.casualtyId] : [];
        modalUnits = sim.initialUnits;
        modalSteps = sim.steps;
      } else {
        const res = simulateFreeBattle(
          'teams',
          [
            ...membersA.map((ch) => ({
              char: ch,
              teamId: teamA!.id,
              teamName: teamA!.name,
              teamColor: teamA!.color,
            })),
            ...membersB.map((ch) => ({
              char: ch,
              teamId: teamB!.id,
              teamName: teamB!.name,
              teamColor: teamB!.color,
            })),
          ],
          activeWorld,
          tourn.permadeathEnabled
        );
        winnerSide = res.winnerTeamId === teamA?.id ? 'A' : res.winnerTeamId === teamB?.id ? 'B' : 'draw';
        casualtyIds = res.casualtyIds;
        modalUnits = res.initialUnits;
        modalSteps = res.steps;
      }
    }

    const winnerEntryId =
      winnerSide === 'A' ? fixture.entryAId : winnerSide === 'B' ? fixture.entryBId : undefined;
    const isDraw = winnerSide === 'draw';
    const winnerChars = winnerSide === 'A' ? membersA : winnerSide === 'B' ? membersB : [];
    const loserChars = winnerSide === 'A' ? membersB : winnerSide === 'B' ? membersA : [];
    const lvCfg = settings.levelingConfig;
    const xpGrants: BattleRewardSummary['xpGrants'] = [];

    for (const ch of [...membersA, ...membersB]) {
      if (!t.ecosystemLevels) continue;
      const gain = isDraw
        ? lvCfg.xpPerLoss
        : winnerChars.some((wc) => wc.id === ch.id)
          ? lvCfg.xpPerWin
          : lvCfg.xpPerLoss;
      const lv = awardCharacterXp(ch, gain, lvCfg);
      xpGrants.push({
        charId: ch.id,
        name: getEcosystemCharacterDisplayName(ch, activeWorld),
        xpGained: gain,
        oldLevel: ch.level ?? 1,
        newLevel: lv.nextLevel,
      });
    }

    updateWorld((w) => {
      const eco = w.ecosystem;
      const nextFixtures = (tourn.leagueFixtures ?? []).map((fx) =>
        fx.id === fixture.id ? { ...fx, winnerEntryId, isDraw, casualtyIds } : fx
      );
      return {
        ...w,
        ecosystem: {
          ...eco,
          tournaments: eco.tournaments.map((tr) =>
            tr.id === tourn.id ? { ...tr, leagueFixtures: nextFixtures, status: 'in_progress' } : tr
          ),
          characters: eco.characters.map((c) => {
            const inA = membersA.some((x) => x.id === c.id);
            const inB = membersB.some((x) => x.id === c.id);
            if (!inA && !inB) return c;
            const isWin = winnerChars.some((wc) => wc.id === c.id);
            const isLoss = loserChars.some((lc) => lc.id === c.id);
            const fallen = casualtyIds.includes(c.id);
            const gain = isWin ? lvCfg.xpPerWin : lvCfg.xpPerLoss;
            const lv = t.ecosystemLevels
              ? awardCharacterXp(c, gain, lvCfg)
              : { nextLevel: c.level ?? 1, nextXp: c.xp ?? 0 };
            return {
              ...c,
              level: lv.nextLevel,
              xp: lv.nextXp,
              alive: fallen ? false : c.alive,
              statusTag: fallen ? ('fallen' as const) : c.statusTag,
              record: {
                ...c.record,
                wins: isWin ? c.record.wins + 1 : c.record.wins,
                losses: isLoss ? c.record.losses + 1 : c.record.losses,
              },
            };
          }),
        },
      };
    });

    if (modalUnits && modalSteps) {
      const sideALabel = isTeamLeague ? teamA?.name ?? 'Side A' : getEcosystemCharacterDisplayName(membersA[0], activeWorld);
      const sideBLabel = isTeamLeague ? teamB?.name ?? 'Side B' : getEcosystemCharacterDisplayName(membersB[0], activeWorld);
      setActiveBattleModal({
        battleTitle: `${tourn.name} — League Fixture`,
        layout: isTeamLeague ? 'teams' : 'ffa',
        initialUnits: modalUnits,
        steps: modalSteps,
        rewards: {
          title: isDraw ? 'League Draw!' : `${winnerSide === 'A' ? sideALabel : sideBLabel} Wins Fixture!`,
          subtitle: `${sideALabel} vs ${sideBLabel}`,
          victory: !isDraw,
          xpGrants,
          casualtyNames: [],
          titlesEarned: [],
        },
      });
    }
  };

  const crownLeagueChampion = (tourn: TournamentDef) => {
    const standings = computeLeagueStandings(tourn, activeWorld);
    const leader = standings[0];
    if (!leader) return;
    const isTeamLeague = tourn.leagueEntryMode === 'teams';
    const winnerChars = isTeamLeague
      ? ecosystem.characters.filter(
          (c) => tourn.leagueTeams?.find((tm) => tm.id === leader.entryId)?.memberIds.includes(c.id)
        )
      : ecosystem.characters.filter((c) => c.id === leader.entryId);
    const winnerIds = winnerChars.map((c) => c.id);
    const allIds = isTeamLeague
      ? Array.from(new Set((tourn.leagueTeams ?? []).flatMap((tm) => tm.memberIds)))
      : tourn.participantIds;
    const eligibleRewardIds =
      tourn.rewards?.grantTo === 'all_survivors' ? allIds : winnerIds;
    const resolvedRewards = resolveEcosystemRewards(
      tourn.rewards,
      eligibleRewardIds,
      championIds,
      activeWorld
    );

    updateWorld((w) => {
      const eco = w.ecosystem;
      const nextWorld = {
        ...w,
        ecosystem: {
          ...eco,
          tournaments: eco.tournaments.map((tr) =>
            tr.id === tourn.id ? { ...tr, championId: winnerIds[0], status: 'completed' as const } : tr
          ),
          characters: eco.characters.map((c) =>
            winnerIds.includes(c.id)
              ? {
                  ...c,
                  titles:
                    tourn.championTitleReward && !c.titles.includes(tourn.championTitleReward)
                      ? [...c.titles, tourn.championTitleReward]
                      : c.titles,
                  record: { ...c.record, tournamentsWon: c.record.tournamentsWon + 1 },
                }
              : c
          ),
          chronicle: [
            {
              id: makeId('chr'),
              eraLabel: eco.currentEraLabel,
              category: 'tournament' as const,
              text: `${leader.name} won the ${tourn.name} League with ${leader.points} points!${
                resolvedRewards.summaryLines.length > 0 ? ` Rewards: ${resolvedRewards.summaryLines.join('; ')}` : ''
              }`,
              involvedCharacterIds: winnerIds,
              createdAt: Date.now(),
            },
            ...eco.chronicle,
          ],
        },
      };
      return applyEcosystemRewardsToWorld(nextWorld, resolvedRewards);
    });
  };

  const createWar = () => {
    const fA = ecosystem.factions[0];
    const fB = ecosystem.factions[1];
    const war: FactionWarDef = {
      id: makeId('war'),
      name: 'Border Conflict',
      description: 'A customizable war between rival factions or hand-picked squads.',
      sideAName: fA?.name ?? 'Vanguard Side A',
      sideBName: fB?.name ?? 'Challenger Side B',
      sideAFactionIds: fA ? [fA.id] : [],
      sideBFactionIds: fB ? [fB.id] : [],
      sideACharacterIds: [],
      sideBCharacterIds: [],
      victoryTitleReward: 'War Veteran',
      permadeathEnabled: false,
      status: 'setup',
      battleLog: [],
      createdAt: Date.now(),
    };
    upsertWar(war);
  };

  const runWar = (war: FactionWarDef, manualWinner?: 'A' | 'B' | 'draw') => {
    const gatherSide = (fIds: string[], cIds: string[]) => {
      const fromFactions = ecosystem.characters
        .filter((c) => c.alive && c.factionId && fIds.includes(c.factionId))
        .map((c) => c.id);
      const unique = Array.from(new Set([...fromFactions, ...cIds]));
      return ecosystem.characters.filter((c) => c.alive && unique.includes(c.id));
    };

    const sideAChars = gatherSide(war.sideAFactionIds, war.sideACharacterIds);
    const sideBChars = gatherSide(war.sideBFactionIds, war.sideBCharacterIds);

    let winnerSide: 'A' | 'B' | 'draw' = manualWinner ?? 'draw';
    let casualtyIds: string[] = [];
    let battleLog = [`Manual War Outcome selected: ${manualWinner}`];
    let clashRes: ReturnType<typeof simulateFactionWarClash> | null = null;

    if (!manualWinner) {
      clashRes = simulateFactionWarClash(
        sideAChars,
        sideBChars,
        war.sideAName,
        war.sideBName,
        activeWorld,
        war.permadeathEnabled
      );
      winnerSide = clashRes.winnerSide;
      casualtyIds = clashRes.casualtyIds;
      battleLog = clashRes.log;
    }

    const winnerIds =
      winnerSide === 'A'
        ? sideAChars.map((c) => c.id)
        : winnerSide === 'B'
          ? sideBChars.map((c) => c.id)
          : [];
    const loserIds =
      winnerSide === 'A'
        ? sideBChars.map((c) => c.id)
        : winnerSide === 'B'
          ? sideAChars.map((c) => c.id)
          : [];
    const survivingAll = [...sideAChars, ...sideBChars]
      .map((c) => c.id)
      .filter((id) => !casualtyIds.includes(id));
    const survivingWinners = winnerIds.filter((id) => !casualtyIds.includes(id));
    const eligibleRewardIds =
      war.rewards?.grantTo === 'all_survivors' ? survivingAll : survivingWinners;
    const resolvedRewards = resolveEcosystemRewards(
      war.rewards,
      eligibleRewardIds,
      championIds,
      activeWorld
    );
    const finalLog =
      resolvedRewards.summaryLines.length > 0
        ? [...battleLog, ...resolvedRewards.summaryLines.map((l) => `Reward: ${l}`)]
        : battleLog;
    const lvCfg = settings.levelingConfig;

    updateWorld((w) => {
      const eco = w.ecosystem;
      const nextWorld = {
        ...w,
        ecosystem: {
          ...eco,
          wars: eco.wars.map((wr) =>
            wr.id === war.id
              ? { ...wr, status: 'completed' as const, winnerSide, battleLog: finalLog }
              : wr
          ),
          characters: eco.characters.map((c) => {
            const isWinner = winnerIds.includes(c.id);
            const isLoser = loserIds.includes(c.id);
            const fallen = casualtyIds.includes(c.id);
            let lvRes = { nextLevel: c.level ?? 1, nextXp: c.xp ?? 0 };
            if (t.ecosystemLevels && (isWinner || isLoser)) {
              lvRes = awardCharacterXp(c, isWinner ? lvCfg.xpPerWin : lvCfg.xpPerLoss, lvCfg);
            }
            return {
              ...c,
              level: lvRes.nextLevel,
              xp: lvRes.nextXp,
              alive: fallen ? false : c.alive,
              statusTag: fallen ? ('fallen' as const) : c.statusTag,
              deathInfo: fallen
                ? { eraLabel: eco.currentEraLabel, causeOfDeath: `Fell during ${war.name}.` }
                : c.deathInfo,
              titles:
                isWinner && war.victoryTitleReward && !c.titles.includes(war.victoryTitleReward)
                  ? [...c.titles, war.victoryTitleReward]
                  : c.titles,
            };
          }),
          chronicle: [
            {
              id: makeId('chr'),
              eraLabel: eco.currentEraLabel,
              category: 'war' as const,
              text: `${
                winnerSide === 'draw'
                  ? `${war.name} ended in a stalemate.`
                  : `${winnerSide === 'A' ? war.sideAName : war.sideBName} triumphed in ${war.name}!`
              }${resolvedRewards.summaryLines.length > 0 ? ` Rewards: ${resolvedRewards.summaryLines.join('; ')}` : ''}`,
              involvedCharacterIds: winnerIds,
              createdAt: Date.now(),
            },
            ...eco.chronicle,
          ],
        },
      };

      return applyEcosystemRewardsToWorld(nextWorld, resolvedRewards);
    });

    if (clashRes && clashRes.initialUnits.length > 0) {
      const xpGrants: BattleRewardSummary['xpGrants'] = [];
      if (t.ecosystemLevels) {
        for (const ch of [...sideAChars, ...sideBChars]) {
          const gain = winnerIds.includes(ch.id) ? lvCfg.xpPerWin : lvCfg.xpPerLoss;
          const lv = awardCharacterXp(ch, gain, lvCfg);
          xpGrants.push({
            charId: ch.id,
            name: getEcosystemCharacterDisplayName(ch, activeWorld),
            xpGained: gain,
            oldLevel: ch.level ?? 1,
            newLevel: lv.nextLevel,
          });
        }
      }
      setActiveBattleModal({
        battleTitle: `Faction War: ${war.name}`,
        layout: 'teams',
        initialUnits: clashRes.initialUnits,
        steps: clashRes.steps,
        rewards: {
          title:
            winnerSide === 'draw'
              ? `${war.name} Ended in Stalemate!`
              : `${winnerSide === 'A' ? war.sideAName : war.sideBName} Claims Victory!`,
          subtitle: `${sideAChars.length} vs ${sideBChars.length} Faction Combatants Clashed Live`,
          victory: winnerSide !== 'draw',
          xpGrants,
          casualtyNames: casualtyIds.map((cid) => {
            const c = ecosystem.characters.find((x) => x.id === cid);
            return c ? getEcosystemCharacterDisplayName(c, activeWorld) : 'Hero';
          }),
          titlesEarned: war.victoryTitleReward ? [war.victoryTitleReward] : [],
          rewardLines: resolvedRewards.summaryLines,
        },
      });
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-100 flex items-center gap-2">
            Factions &amp; Events
            <InfoTooltip text="Manage Faction hierarchies and diplomacy, run bracket or league Tournaments, and simulate Faction Wars." />
          </h2>
          <p className="text-xs text-slate-400">
            Manage Faction banners, hierarchies, bracket/league Tournaments, and live Faction Wars.
          </p>
        </div>

        <div className="flex gap-1.5 bg-slate-900 p-1 rounded-xl border border-slate-800">
          {[
            { id: 'factions' as const, label: 'Factions', icon: Flag, hidden: !t.ecosystemFactions },
            { id: 'tournaments' as const, label: 'Tournaments', icon: Trophy },
            { id: 'wars' as const, label: 'Wars', icon: Swords },
          ]
            .filter((tab) => !tab.hidden)
            .map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSubMode(tab.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 ${
                    subMode === tab.id ? 'bg-amber-500 text-slate-950' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Icon size={13} /> {tab.label}
                </button>
              );
            })}
        </div>
      </div>

      {/* FACTIONS SHOWCASE BANNERS */}
      {subMode === 'factions' && (
        <div className="space-y-5">
          <button
            type="button"
            onClick={createFaction}
            className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-extrabold text-white inline-flex items-center gap-1.5 shadow"
          >
            <Plus size={15} /> Create Faction Banner
          </button>

          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-5">
            {ecosystem.factions.map((fac) => {
              const leader = ecosystem.characters.find((c) => c.id === fac.leaderCharacterId);
              const members = ecosystem.characters.filter((c) => fac.memberCharacterIds.includes(c.id));
              const warFactions = Object.entries(fac.diplomacy)
                .filter(([, stance]) => stance === 'war')
                .map(([fid]) => ecosystem.factions.find((f) => f.id === fid)?.name)
                .filter(Boolean);

              return (
                <div
                  key={fac.id}
                  onClick={() => setEditingFactionId(fac.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => e.key === 'Enter' && setEditingFactionId(fac.id)}
                  className="rounded-2xl bg-[#131826] border-2 overflow-hidden cursor-pointer card-tilt shadow-xl flex flex-col justify-between"
                  style={{ borderColor: fac.color, boxShadow: `0 10px 28px ${fac.color}25` }}
                >
                  {/* Heraldic Banner Top with Optional Custom Banner Art */}
                  <div
                    className="p-5 flex flex-col items-center text-center gap-2 relative overflow-hidden"
                    style={{
                      background: `radial-gradient(circle at top, ${fac.color}40, #0f1422 85%)`,
                    }}
                  >
                    {fac.bannerImage && (
                      <div className="absolute inset-0 opacity-40 pointer-events-none">
                        <ArtworkDisplay image={fac.bannerImage} name={fac.name} accentColor={fac.color} />
                        <div className="absolute inset-0 bg-gradient-to-b from-black/40 via-black/45 to-[#131826]" />
                      </div>
                    )}
                    <div
                      className="relative z-10 w-14 h-14 rounded-2xl flex items-center justify-center border-2 shadow-lg backdrop-blur-sm"
                      style={{ borderColor: fac.color, backgroundColor: `${fac.color}30` }}
                    >
                      <IconDisplay icon={fac.emblem} size={28} color={fac.color} />
                    </div>
                    <h3 className="relative z-10 text-base font-extrabold text-slate-100">{fac.name}</h3>
                    <p className="relative z-10 text-xs italic text-slate-300">&ldquo;{fac.motto}&rdquo;</p>
                    {warFactions.length > 0 && (
                      <span className="relative z-10 px-2 py-0.5 rounded-full bg-rose-600/30 border border-rose-500/50 text-[10px] font-bold text-rose-200">
                        At War: {warFactions.join(', ')}
                      </span>
                    )}
                  </div>

                  {/* Leader & Member Portrait Strip */}
                  <div className="p-4 space-y-3 border-t border-slate-800/80">
                    <p className="text-xs text-slate-400 line-clamp-2">{fac.lore || 'No faction lore written yet.'}</p>

                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-400 inline-flex items-center gap-1">
                        <Crown size={12} className="text-amber-400" />{' '}
                        {leader ? getEcosystemCharacterDisplayName(leader, activeWorld) : 'No Leader'}
                      </span>
                      <span className="text-emerald-300 font-semibold inline-flex items-center gap-1">
                        <Users size={12} /> {members.length} Members
                      </span>
                    </div>

                    {members.length > 0 && (
                      <div className="flex -space-x-2 pt-1">
                        {members.slice(0, 6).map((m) => {
                          const card = studio.cards.find((c) => c.id === m.cardId);
                          const mName = getEcosystemCharacterDisplayName(m, activeWorld);
                          return (
                            <div
                              key={m.id}
                              title={mName}
                              className="w-8 h-8 rounded-full overflow-hidden border-2 border-[#131826] bg-slate-900"
                            >
                              <ArtworkDisplay image={m.customImageOverride ?? card?.image} name={mName} accentColor={fac.color} />
                            </div>
                          );
                        })}
                        {members.length > 6 && (
                          <div className="w-8 h-8 rounded-full bg-slate-800 border-2 border-[#131826] flex items-center justify-center text-[10px] font-bold">
                            +{members.length - 6}
                          </div>
                        )}
                      </div>
                    )}

                    <div className="flex items-center justify-between gap-2 pt-1">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setHallFactionId(fac.id);
                        }}
                        className="px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/35 border border-amber-500/40 text-[11px] font-bold text-amber-200 inline-flex items-center gap-1.5"
                      >
                        <LayoutList size={12} /> Faction Hall &amp; Hierarchy
                      </button>
                      <span className="text-[10px] text-slate-400 font-semibold">
                        Click Banner to Edit
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Customize Faction Modal */}
      {editingFaction && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl bg-[#131826] border border-slate-700 p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-base font-bold text-slate-100">Edit Faction: {editingFaction.name}</h3>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    deleteFaction(editingFaction.id);
                    setEditingFactionId(null);
                  }}
                  className="p-1.5 rounded bg-rose-950/60 text-rose-300"
                >
                  <Trash2 size={14} />
                </button>
                <button
                  type="button"
                  onClick={() => setEditingFactionId(null)}
                  className="px-3 py-1 rounded bg-slate-800 text-xs text-slate-200 inline-flex items-center gap-1"
                >
                  <X size={13} /> Done
                </button>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <input
                type="color"
                value={editingFaction.color}
                onChange={(e) => upsertFaction({ ...editingFaction, color: e.target.value })}
                className="w-9 h-9 rounded bg-transparent cursor-pointer"
              />
              <input
                type="text"
                value={editingFaction.name}
                onChange={(e) => upsertFaction({ ...editingFaction, name: e.target.value })}
                className="flex-1 px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-sm font-bold"
              />
            </div>

            <div className="grid sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="text-slate-400 block mb-1">Motto</label>
                <input
                  type="text"
                  value={editingFaction.motto}
                  onChange={(e) => upsertFaction({ ...editingFaction, motto: e.target.value })}
                  className="w-full px-2.5 py-1.5 rounded bg-slate-950 border border-slate-700"
                />
              </div>
              <IconRefPicker
                worldId={activeWorld.id}
                label="Faction Emblem"
                value={editingFaction.emblem}
                color={editingFaction.color}
                onChange={(emblem) => upsertFaction({ ...editingFaction, emblem })}
              />
            </div>

            <ImageRefPicker
              worldId={activeWorld.id}
              label="Banner Art"
              value={editingFaction.bannerImage}
              onChange={(bannerImage) => upsertFaction({ ...editingFaction, bannerImage })}
              previewName={editingFaction.name}
              accentColor={editingFaction.color}
            />

            <div>
              <label className="text-xs text-slate-400 block mb-1">Lore</label>
              <textarea
                rows={2}
                value={editingFaction.lore}
                onChange={(e) => upsertFaction({ ...editingFaction, lore: e.target.value })}
                className="w-full px-2.5 py-1.5 rounded bg-slate-950 border border-slate-700 text-xs"
              />
            </div>

            <div className="text-xs space-y-1.5">
              <label className="text-slate-400 block">Leader</label>
              <select
                value={editingFaction.leaderCharacterId ?? ''}
                onChange={(e) =>
                  upsertFaction({ ...editingFaction, leaderCharacterId: e.target.value || undefined })
                }
                className="w-full px-2.5 py-1.5 rounded bg-slate-950 border border-slate-700"
              >
                <option value="">No Leader</option>
                {ecosystem.characters.map((c) => (
                  <option key={c.id} value={c.id}>
                    {getEcosystemCharacterDisplayName(c, activeWorld)}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <div className="text-xs text-slate-400">Assign Members ({editingFaction.memberCharacterIds.length})</div>
              <div className="flex flex-wrap gap-1.5">
                {ecosystem.characters.map((c) => {
                  const inFac = editingFaction.memberCharacterIds.includes(c.id);
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => {
                        const nextMembers = inFac
                          ? editingFaction.memberCharacterIds.filter((id) => id !== c.id)
                          : [...editingFaction.memberCharacterIds, c.id];
                        upsertFaction({ ...editingFaction, memberCharacterIds: nextMembers });
                        updateEcosystem((eco) => ({
                          ...eco,
                          characters: eco.characters.map((ch) =>
                            ch.id === c.id ? { ...ch, factionId: inFac ? undefined : editingFaction.id } : ch
                          ),
                        }));
                      }}
                      className={`px-2.5 py-1 rounded-lg text-xs border ${
                        inFac
                          ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                          : 'bg-slate-950 border-slate-800 text-slate-500'
                      }`}
                    >
                      {getEcosystemCharacterDisplayName(c, activeWorld)}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TOURNAMENTS TAB */}
      {subMode === 'tournaments' && (
        <div className="space-y-4">
          <button
            type="button"
            onClick={createTournament}
            className="px-3.5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-xs font-bold text-slate-950 inline-flex items-center gap-1.5"
          >
            <Plus size={14} /> Create Custom Tournament
          </button>

          {ecosystem.tournaments.map((tourn) => (
            <div key={tourn.id} className="rounded-xl bg-[#131826] border border-slate-800 p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
                <div className="flex items-center gap-2.5">
                  <IconDisplay icon={tourn.trophyIcon} size={20} color="#fbbf24" />
                  <input
                    type="text"
                    value={tourn.name}
                    onChange={(e) => upsertTournament({ ...tourn, name: e.target.value })}
                    className="px-2.5 py-1 rounded bg-slate-950 border border-slate-700 text-sm font-bold"
                  />
                  {tourn.championId && (
                    <span className="px-2.5 py-1 rounded-full bg-amber-500/20 border border-amber-400 text-xs font-bold text-amber-200 inline-flex items-center gap-1">
                      <Crown size={12} /> Champion:{' '}
                      {ecosystem.characters.find((c) => c.id === tourn.championId)
                        ? getEcosystemCharacterDisplayName(
                            ecosystem.characters.find((c) => c.id === tourn.championId)!,
                            activeWorld
                          )
                        : 'Unknown'}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <IconRefPicker
                    worldId={activeWorld.id}
                    label=""
                    value={tourn.trophyIcon}
                    color="#fbbf24"
                    onChange={(trophyIcon) => upsertTournament({ ...tourn, trophyIcon })}
                  />
                  <button type="button" onClick={() => deleteTournament(tourn.id)} className="p-1.5 text-rose-400">
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>

              <div className="grid sm:grid-cols-4 gap-3 text-xs">
                <div>
                  <label className="text-slate-400 block mb-1">Tournament Mode</label>
                  <select
                    value={tourn.format}
                    onChange={(e) =>
                      upsertTournament({
                        ...tourn,
                        format: e.target.value as TournamentDef['format'],
                      })
                    }
                    className="w-full px-2.5 py-1.5 rounded bg-slate-950 border border-slate-700"
                  >
                    <option value="single_elimination">Sideways Knockout Bracket</option>
                    <option value="league">League Mode (Scoreboard)</option>
                  </select>
                </div>
                <div>
                  <label className="text-slate-400 block mb-1">Champion Title Reward</label>
                  <input
                    type="text"
                    value={tourn.championTitleReward ?? ''}
                    onChange={(e) => upsertTournament({ ...tourn, championTitleReward: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded bg-slate-950 border border-slate-700"
                  />
                </div>
                {t.ecosystemPermadeath && (
                  <label className="flex items-center gap-2 pt-4 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={tourn.permadeathEnabled}
                      onChange={(e) => upsertTournament({ ...tourn, permadeathEnabled: e.target.checked })}
                    />
                    <span>Lethal Matches (Permadeath)</span>
                  </label>
                )}
                <div className="flex items-end gap-2">
                  {tourn.format === 'league' ? (
                    <button
                      type="button"
                      onClick={() => generateLeagueSchedule(tourn)}
                      className="px-3 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white"
                    >
                      Generate League Schedule
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() =>
                        upsertTournament({
                          ...tourn,
                          rounds: buildBracketRounds(tourn.participantIds),
                          championId: undefined,
                          status: 'in_progress',
                        })
                      }
                      className="px-3 py-1.5 rounded bg-sky-600 hover:bg-sky-500 text-xs font-semibold text-white"
                    >
                      Generate / Reset Bracket
                    </button>
                  )}
                </div>
              </div>

              {tourn.format === 'league' && (
                <div className="rounded-xl bg-slate-950/70 border border-emerald-500/30 p-3.5 space-y-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-emerald-300">League Mode Setup:</span>
                      <select
                        value={tourn.leagueEntryMode ?? 'solo'}
                        onChange={(e) =>
                          upsertTournament({
                            ...tourn,
                            leagueEntryMode: e.target.value as 'solo' | 'teams',
                          })
                        }
                        className="px-2 py-1 rounded bg-slate-900 border border-slate-700"
                      >
                        <option value="solo">Solo League (Individual Fighters)</option>
                        <option value="teams">Team League (Custom Squads)</option>
                      </select>
                    </div>
                    <button
                      type="button"
                      onClick={() => crownLeagueChampion(tourn)}
                      className="px-3 py-1 rounded bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold inline-flex items-center gap-1"
                    >
                      <Crown size={12} /> Crown League Leader
                    </button>
                  </div>

                  {tourn.leagueEntryMode === 'teams' && (
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] text-slate-400">Custom League Teams</span>
                        <button
                          type="button"
                          onClick={() => {
                            const nextTeam: LeagueTeamDef = {
                              id: makeId('lteam'),
                              name: `Squad ${(tourn.leagueTeams?.length ?? 0) + 1}`,
                              color: (tourn.leagueTeams?.length ?? 0) % 2 === 0 ? '#38bdf8' : '#f43f5e',
                              memberIds: [],
                            };
                            upsertTournament({
                              ...tourn,
                              leagueTeams: [...(tourn.leagueTeams ?? []), nextTeam],
                            });
                          }}
                          className="px-2.5 py-1 rounded bg-sky-500/20 border border-sky-500/40 text-sky-200 font-semibold inline-flex items-center gap-1"
                        >
                          <Plus size={11} /> Add Custom Team
                        </button>
                      </div>
                      <div className="grid md:grid-cols-2 gap-2.5">
                        {(tourn.leagueTeams ?? []).map((tm, idx) => (
                          <div key={tm.id} className="p-2.5 rounded-lg bg-slate-900 border space-y-2" style={{ borderColor: tm.color }}>
                            <div className="flex items-center gap-2">
                              <input
                                type="color"
                                value={tm.color}
                                onChange={(e) =>
                                  upsertTournament({
                                    ...tourn,
                                    leagueTeams: (tourn.leagueTeams ?? []).map((x, i) =>
                                      i === idx ? { ...x, color: e.target.value } : x
                                    ),
                                  })
                                }
                                className="w-6 h-6 rounded bg-transparent cursor-pointer"
                              />
                              <input
                                type="text"
                                value={tm.name}
                                onChange={(e) =>
                                  upsertTournament({
                                    ...tourn,
                                    leagueTeams: (tourn.leagueTeams ?? []).map((x, i) =>
                                      i === idx ? { ...x, name: e.target.value } : x
                                    ),
                                  })
                                }
                                className="flex-1 px-2 py-1 rounded bg-slate-950 border border-slate-700 font-bold"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  upsertTournament({
                                    ...tourn,
                                    leagueTeams: (tourn.leagueTeams ?? []).filter((_, i) => i !== idx),
                                  })
                                }
                                className="text-rose-400 p-1"
                              >
                                <Trash2 size={12} />
                              </button>
                            </div>
                            <div className="flex flex-wrap gap-1">
                              {living.map((ch) => {
                                const inTm = tm.memberIds.includes(ch.id);
                                return (
                                  <button
                                    key={ch.id}
                                    type="button"
                                    onClick={() =>
                                      upsertTournament({
                                        ...tourn,
                                        leagueTeams: (tourn.leagueTeams ?? []).map((x, i) =>
                                          i === idx
                                            ? {
                                                ...x,
                                                memberIds: inTm
                                                  ? x.memberIds.filter((id) => id !== ch.id)
                                                  : [...x.memberIds, ch.id],
                                              }
                                            : x
                                        ),
                                      })
                                    }
                                    className={`px-2 py-0.5 rounded text-[10px] border ${
                                      inTm
                                        ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                                        : 'bg-slate-950 border-slate-800 text-slate-500'
                                    }`}
                                  >
                                    {getEcosystemCharacterDisplayName(ch, activeWorld)}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div className="space-y-1">
                <div className="text-[11px] text-slate-400">Participants ({tourn.participantIds.length})</div>
                <div className="flex flex-wrap gap-1.5">
                  {living.map((ch) => {
                    const selected = tourn.participantIds.includes(ch.id);
                    return (
                      <button
                        key={ch.id}
                        type="button"
                        onClick={() =>
                          upsertTournament({
                            ...tourn,
                            participantIds: selected
                              ? tourn.participantIds.filter((id) => id !== ch.id)
                              : [...tourn.participantIds, ch.id],
                          })
                        }
                        className={`px-2 py-0.5 rounded text-[11px] border ${
                          selected
                            ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                            : 'bg-slate-950 border-slate-800 text-slate-500'
                        }`}
                      >
                        {championIds.includes(ch.id) && <Crown size={10} className="inline mr-1 text-amber-300" />}
                        {getEcosystemCharacterDisplayName(ch, activeWorld)}
                      </button>
                    );
                  })}
                </div>
              </div>

              <RewardConfigEditor
                world={activeWorld}
                value={tourn.rewards}
                onChange={(rewards) => upsertTournament({ ...tourn, rewards })}
                title="Tournament Victory Rewards & Champion Drops"
              />

              {/* LEAGUE SCOREBOARD OR SIDEWAYS TREE BRACKET */}
              {tourn.format === 'league' ? (
                <div className="space-y-4">
                  {/* Live League Standings Scoreboard */}
                  {(() => {
                    const standings = computeLeagueStandings(tourn, activeWorld);
                    return (
                      <div className="rounded-xl bg-slate-950/80 border border-slate-800 overflow-hidden">
                        <div className="px-4 py-2.5 border-b border-slate-800 flex items-center justify-between text-xs font-bold text-amber-300">
                          <span className="inline-flex items-center gap-1.5">
                            <Trophy size={13} /> League Standings Scoreboard
                          </span>
                          <span className="text-[11px] text-slate-400">
                            W: {tourn.leaguePointsWin ?? 3}pt • D: {tourn.leaguePointsDraw ?? 1}pt
                          </span>
                        </div>
                        <div className="overflow-x-auto">
                          <table className="w-full text-xs">
                            <thead>
                              <tr className="bg-slate-900/70 text-[10px] uppercase tracking-wider text-slate-400 text-left">
                                <th className="py-2 px-3">#</th>
                                <th className="py-2 px-3">Competitor</th>
                                <th className="py-2 px-3 text-center">P</th>
                                <th className="py-2 px-3 text-center">W</th>
                                <th className="py-2 px-3 text-center">D</th>
                                <th className="py-2 px-3 text-center">L</th>
                                <th className="py-2 px-3 text-center">Win%</th>
                                <th className="py-2 px-3 text-right">Pts</th>
                              </tr>
                            </thead>
                            <tbody>
                              {standings.map((row, idx) => (
                                <tr key={row.entryId} className="border-t border-slate-800/80 hover:bg-slate-900/40">
                                  <td className="py-2 px-3 font-black text-amber-300">{idx + 1}</td>
                                  <td className="py-2 px-3 font-bold text-slate-100 flex items-center gap-2">
                                    <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: row.color }} />
                                    {row.name}
                                  </td>
                                  <td className="py-2 px-3 text-center text-slate-300">{row.played}</td>
                                  <td className="py-2 px-3 text-center text-emerald-300 font-semibold">{row.wins}</td>
                                  <td className="py-2 px-3 text-center text-slate-400">{row.draws}</td>
                                  <td className="py-2 px-3 text-center text-rose-300">{row.losses}</td>
                                  <td className="py-2 px-3 text-center text-slate-300">{row.winPct}%</td>
                                  <td className="py-2 px-3 text-right font-black text-amber-300">{row.points}</td>
                                </tr>
                              ))}
                              {standings.length === 0 && (
                                <tr>
                                  <td colSpan={8} className="py-6 text-center text-slate-500">
                                    Select participants or custom teams above, then click Generate League Schedule.
                                  </td>
                                </tr>
                              )}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    );
                  })()}

                  {/* League Fixtures */}
                  <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {(tourn.leagueFixtures ?? []).map((fx) => {
                      const resolveLabel = (eid: string) => {
                        if (tourn.leagueEntryMode === 'teams') {
                          return tourn.leagueTeams?.find((tm) => tm.id === eid)?.name ?? 'Team';
                        }
                        const ch = ecosystem.characters.find((c) => c.id === eid);
                        return ch ? getEcosystemCharacterDisplayName(ch, activeWorld) : 'Fighter';
                      };
                      const nameA = resolveLabel(fx.entryAId);
                      const nameB = resolveLabel(fx.entryBId);
                      const done = Boolean(fx.winnerEntryId || fx.isDraw);

                      return (
                        <div key={fx.id} className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-2 text-xs">
                          <div className="flex justify-between items-center text-[10px] text-slate-500">
                            <span>Fixture</span>
                            <span>{done ? (fx.isDraw ? 'Draw' : 'Final') : 'Scheduled'}</span>
                          </div>
                          <div className={`flex justify-between ${fx.winnerEntryId === fx.entryAId ? 'text-emerald-300 font-bold' : ''}`}>
                            <span>{nameA}</span>
                            {!done && (
                              <button
                                type="button"
                                onClick={() => resolveLeagueFixture(tourn, fx, 'A')}
                                className="text-[10px] text-sky-400 hover:underline"
                              >
                                Pick Winner
                              </button>
                            )}
                          </div>
                          <div className={`flex justify-between ${fx.winnerEntryId === fx.entryBId ? 'text-emerald-300 font-bold' : ''}`}>
                            <span>{nameB}</span>
                            {!done && (
                              <button
                                type="button"
                                onClick={() => resolveLeagueFixture(tourn, fx, 'B')}
                                className="text-[10px] text-sky-400 hover:underline"
                              >
                                Pick Winner
                              </button>
                            )}
                          </div>
                          {!done && (
                            <div className="flex gap-1.5 pt-1">
                              <button
                                type="button"
                                onClick={() => resolveLeagueFixture(tourn, fx)}
                                className="flex-1 py-1 rounded bg-amber-500/20 hover:bg-amber-500/35 border border-amber-500/40 text-[11px] font-bold text-amber-200"
                              >
                                Simulate Matchup
                              </button>
                              <button
                                type="button"
                                onClick={() => resolveLeagueFixture(tourn, fx, 'draw')}
                                className="px-2 py-1 rounded bg-slate-800 text-[10px] text-slate-300"
                              >
                                Draw
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : (
                /* Sideways Tree Bracket */
                <div className="flex items-stretch gap-6 overflow-x-auto pb-3 pt-1">
                  {tourn.rounds.map((round, rIdx) => (
                    <div key={rIdx} className="min-w-[260px] flex flex-col justify-around gap-4 relative">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-amber-300/80 border-b border-slate-800 pb-1">
                        {rIdx === tourn.rounds.length - 1 ? 'Grand Final' : `Round ${rIdx + 1}`}
                      </div>
                      <div className="flex-1 flex flex-col justify-around gap-4">
                        {round.map((m, mIdx) => {
                          const cA = ecosystem.characters.find((c) => c.id === m.participantAId);
                          const cB = ecosystem.characters.find((c) => c.id === m.participantBId);
                          const nameA = cA ? getEcosystemCharacterDisplayName(cA, activeWorld) : 'TBD';
                          const nameB = cB ? getEcosystemCharacterDisplayName(cB, activeWorld) : 'TBD';

                          return (
                            <div key={m.id} className="relative flex items-center">
                              <div className="w-full p-3 rounded-xl bg-slate-950 border border-slate-700/80 space-y-2 text-xs shadow-lg">
                                <div className={`flex justify-between items-center px-2 py-1 rounded ${m.winnerId === m.participantAId ? 'bg-emerald-500/15 text-emerald-300 font-bold' : 'bg-slate-900/60'}`}>
                                  <span className="truncate">{nameA}</span>
                                  {cA && cB && !m.winnerId && (
                                    <button
                                      type="button"
                                      onClick={() => resolveTournamentMatch(tourn, rIdx, mIdx, cA.id)}
                                      className="text-[10px] text-sky-400 hover:underline shrink-0 ml-2"
                                    >
                                      Win
                                    </button>
                                  )}
                                </div>
                                <div className={`flex justify-between items-center px-2 py-1 rounded ${m.winnerId === m.participantBId ? 'bg-emerald-500/15 text-emerald-300 font-bold' : 'bg-slate-900/60'}`}>
                                  <span className="truncate">{nameB}</span>
                                  {cA && cB && !m.winnerId && (
                                    <button
                                      type="button"
                                      onClick={() => resolveTournamentMatch(tourn, rIdx, mIdx, cB.id)}
                                      className="text-[10px] text-sky-400 hover:underline shrink-0 ml-2"
                                    >
                                      Win
                                    </button>
                                  )}
                                </div>

                                {cA && cB && !m.winnerId && (
                                  <button
                                    type="button"
                                    onClick={() => resolveTournamentMatch(tourn, rIdx, mIdx)}
                                    className="w-full py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/35 border border-amber-500/40 text-[11px] font-bold text-amber-200 inline-flex items-center justify-center gap-1"
                                  >
                                    <Swords size={12} /> Simulate Matchup
                                  </button>
                                )}
                              </div>
                              {/* Horizontal Bracket Tree Connector */}
                              {rIdx < tourn.rounds.length - 1 && (
                                <div className="w-6 h-0.5 bg-amber-500/40 shrink-0" />
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}

                  {tourn.championId && (() => {
                    const champ = ecosystem.characters.find((c) => c.id === tourn.championId);
                    if (!champ) return null;
                    return (
                      <div className="min-w-[200px] flex flex-col items-center justify-center p-4 rounded-2xl bg-gradient-to-b from-amber-500/20 to-slate-950 border-2 border-amber-400 shadow-xl text-center gap-2">
                        <Crown size={28} className="text-amber-300" />
                        <div className="text-[10px] uppercase tracking-widest text-amber-200/80 font-bold">
                          Champion
                        </div>
                        <div className="text-sm font-black text-white">
                          {getEcosystemCharacterDisplayName(champ, activeWorld)}
                        </div>
                      </div>
                    );
                  })()}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* WARS TAB */}
      {subMode === 'wars' && (
        <div className="space-y-4">
          <button
            type="button"
            onClick={createWar}
            className="px-3.5 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-xs font-bold text-white inline-flex items-center gap-1.5"
          >
            <Plus size={14} /> Declare Custom Faction War
          </button>

          {ecosystem.wars.map((war) => (
            <div key={war.id} className="rounded-xl bg-[#131826] border border-slate-800 p-5 space-y-4">
              <div className="flex items-center justify-between">
                <input
                  type="text"
                  value={war.name}
                  onChange={(e) => upsertWar({ ...war, name: e.target.value })}
                  className="px-2.5 py-1 rounded bg-slate-950 border border-slate-700 text-sm font-bold"
                />
                <button type="button" onClick={() => deleteWar(war.id)} className="p-1 text-rose-400">
                  <Trash2 size={14} />
                </button>
              </div>

              <div className="grid md:grid-cols-2 gap-4 text-xs">
                <div className="p-3 rounded-lg bg-slate-950/70 border border-slate-800 space-y-2">
                  <input
                    type="text"
                    value={war.sideAName}
                    onChange={(e) => upsertWar({ ...war, sideAName: e.target.value })}
                    className="w-full px-2 py-1 rounded bg-slate-900 border border-slate-700 font-bold text-sky-300"
                  />
                  <div className="flex flex-wrap gap-1.5">
                    {ecosystem.factions.map((f) => {
                      const inc = war.sideAFactionIds.includes(f.id);
                      return (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() =>
                            upsertWar({
                              ...war,
                              sideAFactionIds: inc
                                ? war.sideAFactionIds.filter((id) => id !== f.id)
                                : [...war.sideAFactionIds, f.id],
                            })
                          }
                          className={`px-2 py-0.5 rounded border ${inc ? 'bg-sky-500/20 border-sky-400' : 'bg-slate-900 border-slate-800 text-slate-500'}`}
                        >
                          {f.name}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="p-3 rounded-lg bg-slate-950/70 border border-slate-800 space-y-2">
                  <input
                    type="text"
                    value={war.sideBName}
                    onChange={(e) => upsertWar({ ...war, sideBName: e.target.value })}
                    className="w-full px-2 py-1 rounded bg-slate-900 border border-slate-700 font-bold text-rose-300"
                  />
                  <div className="flex flex-wrap gap-1.5">
                    {ecosystem.factions.map((f) => {
                      const inc = war.sideBFactionIds.includes(f.id);
                      return (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() =>
                            upsertWar({
                              ...war,
                              sideBFactionIds: inc
                                ? war.sideBFactionIds.filter((id) => id !== f.id)
                                : [...war.sideBFactionIds, f.id],
                            })
                          }
                          className={`px-2 py-0.5 rounded border ${inc ? 'bg-rose-500/20 border-rose-400' : 'bg-slate-900 border-slate-800 text-slate-500'}`}
                        >
                          {f.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 text-xs">
                {t.ecosystemPermadeath && (
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={war.permadeathEnabled}
                      onChange={(e) => upsertWar({ ...war, permadeathEnabled: e.target.checked })}
                    />
                    <span>Permadeath Enabled</span>
                  </label>
                )}
                <button
                  type="button"
                  onClick={() => runWar(war)}
                  className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 font-extrabold text-white inline-flex items-center gap-1.5 shadow-lg"
                >
                  <Swords size={14} /> Launch Live Faction War Battle
                </button>
                <button
                  type="button"
                  onClick={() => runWar(war, 'A')}
                  className="px-2.5 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-sky-300"
                >
                  Declare {war.sideAName} Victorious
                </button>
                <button
                  type="button"
                  onClick={() => runWar(war, 'B')}
                  className="px-2.5 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-rose-300"
                >
                  Declare {war.sideBName} Victorious
                </button>
              </div>

              <RewardConfigEditor
                world={activeWorld}
                value={war.rewards}
                onChange={(rewards) => upsertWar({ ...war, rewards })}
                title="War Clash Rewards & Champion Drops"
              />

              {war.status === 'completed' && (
                <div className="px-4 py-2.5 rounded-xl bg-amber-500/10 border border-amber-500/35 text-xs flex items-center justify-between">
                  <span className="font-bold text-amber-200">
                    Outcome:{' '}
                    {war.winnerSide === 'draw'
                      ? 'Stalemate Draw'
                      : `${war.winnerSide === 'A' ? war.sideAName : war.sideBName} Triumphed!`}
                  </span>
                  <span className="text-[11px] text-slate-400">
                    Click &ldquo;Launch Live Faction War Battle&rdquo; anytime to clash again in the Arena!
                  </span>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Faction Hall Statistics & Hierarchy Modal */}
      {hallFaction && (
        <FactionHallModal
          world={activeWorld}
          faction={hallFaction}
          onUpdateFaction={upsertFaction}
          onClose={() => setHallFactionId(null)}
        />
      )}

      {/* Independent Immersive Live Battle Theater for Faction Wars & Tournament Matchups */}
      {activeBattleModal && (
        <DramaticBattleModal
          battleTitle={activeBattleModal.battleTitle}
          layout={activeBattleModal.layout}
          initialUnits={activeBattleModal.initialUnits}
          steps={activeBattleModal.steps}
          rewards={activeBattleModal.rewards}
          onClose={() => setActiveBattleModal(null)}
        />
      )}
    </div>
  );
};
