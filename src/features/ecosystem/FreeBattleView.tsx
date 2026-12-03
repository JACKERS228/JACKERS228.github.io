import React, { useState } from 'react';
import { Crown, Play, Shield, Skull, Swords, Users } from 'lucide-react';
import { InfoTooltip } from '../../components/common/InfoTooltip';
import {
  DEFAULT_ECOSYSTEM_REWARD_CONFIG,
  RewardConfigEditor,
} from '../../components/ecosystem/RewardConfigEditor';
import { ArtworkDisplay } from '../../components/media/MediaDisplay';
import {
  applyEcosystemRewardsToWorld,
  awardCharacterXp,
  getEcosystemCharacterDisplayName,
  getEffectiveEcosystemStats,
  resolveEcosystemRewards,
  simulateFreeBattle,
  type FreeBattleEntry,
  type FreeBattleResult,
} from '../../engine/ecosystemCombatEngine';
import { getActiveProfile } from '../../engine/profileEconomy';
import { useGameStore } from '../../store/useGameStore';
import type { EcosystemRewardConfig } from '../../types';
import { makeId } from '../../utils/id';
import { DramaticBattleModal, type BattleRewardSummary } from './DramaticBattleModal';

interface TeamSlotConfig {
  id: string;
  name: string;
  color: string;
}

const DEFAULT_TEAMS: TeamSlotConfig[] = [
  { id: 'team_a', name: 'Solar Vanguard', color: '#f59e0b' },
  { id: 'team_b', name: 'Dusk Challengers', color: '#a855f7' },
  { id: 'team_c', name: 'Emerald Wardens', color: '#22c55e' },
  { id: 'team_d', name: 'Frost Sentinels', color: '#38bdf8' },
];

export const FreeBattleView: React.FC = () => {
  const { activeWorld, updateWorld } = useGameStore();
  const [mode, setMode] = useState<'teams' | 'ffa'>('teams');
  const [teamCount, setTeamCount] = useState(2);
  const [teams, setTeams] = useState<TeamSlotConfig[]>(DEFAULT_TEAMS);
  const [assignments, setAssignments] = useState<Record<string, string>>({}); // charId -> teamId (or 'ffa')
  const [activeTeamBrush, setActiveTeamBrush] = useState('team_a');
  const [awardXpAndRecords, setAwardXpAndRecords] = useState(true);
  const [permadeath, setPermadeath] = useState(false);
  const [rewardConfig, setRewardConfig] = useState<EcosystemRewardConfig>(DEFAULT_ECOSYSTEM_REWARD_CONFIG);

  const [activeModal, setActiveModal] = useState<{
    result: FreeBattleResult;
    rewards: BattleRewardSummary;
  } | null>(null);

  if (!activeWorld) return null;
  const { ecosystem, studio, settings } = activeWorld;
  const t = settings.featureToggles;
  const living = ecosystem.characters.filter((c) => c.alive);
  const activeTeams = teams.slice(0, teamCount);

  const toggleCharacterAssignment = (charId: string) => {
    setAssignments((prev) => {
      if (mode === 'ffa') {
        const next = { ...prev };
        if (next[charId] === 'ffa') delete next[charId];
        else next[charId] = 'ffa';
        return next;
      }
      const next = { ...prev };
      if (next[charId] === activeTeamBrush) delete next[charId];
      else next[charId] = activeTeamBrush;
      return next;
    });
  };

  const selectedEntries: FreeBattleEntry[] = living
    .filter((ch) => Boolean(assignments[ch.id]))
    .map((ch) => {
      if (mode === 'ffa') {
        return {
          char: ch,
          teamId: ch.id,
          teamName: getEcosystemCharacterDisplayName(ch, activeWorld),
          teamColor: '#38bdf8',
        };
      }
      const team = activeTeams.find((tm) => tm.id === assignments[ch.id]) ?? activeTeams[0];
      return {
        char: ch,
        teamId: team.id,
        teamName: team.name,
        teamColor: team.color,
      };
    });

  const uniqueTeamsInBattle = new Set(selectedEntries.map((e) => e.teamId)).size;
  const canStart = selectedEntries.length >= 2 && uniqueTeamsInBattle >= 2;

  const activeProfile = getActiveProfile(activeWorld);
  const championIds = activeProfile.championCharacterIds;

  const handleLaunchBattle = () => {
    if (!canStart) return;
    const result = simulateFreeBattle(mode, selectedEntries, activeWorld, permadeath);
    const lvCfg = settings.levelingConfig;
    const xpGrants: BattleRewardSummary['xpGrants'] = [];
    const casualtyNames: string[] = [];

    const allParticipants = Object.keys(result.participantOutcome);
    const surviving = allParticipants.filter((id) => !result.casualtyIds.includes(id));
    const winners = surviving.filter((id) => result.participantOutcome[id] === 'win');
    const eligibleRewardIds = rewardConfig.grantTo === 'winners_only' ? winners : surviving;
    const resolvedRewards = resolveEcosystemRewards(
      rewardConfig,
      eligibleRewardIds,
      championIds,
      activeWorld
    );

    updateWorld((w) => {
      let nextWorld = w;
      if (awardXpAndRecords) {
        const eco = w.ecosystem;
        const nextChars = eco.characters.map((ch) => {
          const outcome = result.participantOutcome[ch.id];
          if (!outcome) return ch;

          const name = getEcosystemCharacterDisplayName(ch, w);
          const isCasualty = result.casualtyIds.includes(ch.id);
          if (isCasualty) casualtyNames.push(name);

          let nextLevel = ch.level ?? 1;
          let nextXp = ch.xp ?? 0;
          if (t.ecosystemLevels) {
            const gain = outcome === 'win' ? lvCfg.xpPerWin : lvCfg.xpPerLoss;
            const lvRes = awardCharacterXp(ch, gain, lvCfg);
            xpGrants.push({
              charId: ch.id,
              name,
              xpGained: gain,
              oldLevel: ch.level ?? 1,
              newLevel: lvRes.nextLevel,
            });
            nextLevel = lvRes.nextLevel;
            nextXp = lvRes.nextXp;
          }

          return {
            ...ch,
            level: nextLevel,
            xp: nextXp,
            alive: isCasualty ? false : ch.alive,
            statusTag: isCasualty ? ('fallen' as const) : ch.statusTag,
            deathInfo: isCasualty
              ? { eraLabel: eco.currentEraLabel, causeOfDeath: 'Fell in Free Battle.' }
              : ch.deathInfo,
            record: {
              ...ch.record,
              wins: outcome === 'win' ? ch.record.wins + 1 : ch.record.wins,
              losses: outcome === 'loss' ? ch.record.losses + 1 : ch.record.losses,
            },
          };
        });

        const newMemorials = [...eco.memorials];
        for (const cid of result.casualtyIds) {
          const ch = eco.characters.find((x) => x.id === cid);
          const name = ch ? getEcosystemCharacterDisplayName(ch, w) : 'Fighter';
          if (!newMemorials.some((m) => m.characterId === cid)) {
            newMemorials.push({
              characterId: cid,
              epitaph: `${name} fell in an Ecosystem Free Battle.`,
              candlesLit: 1,
              resurrectedCount: 0,
            });
          }
        }

        nextWorld = {
          ...w,
          ecosystem: {
            ...eco,
            characters: nextChars,
            memorials: newMemorials,
            chronicle: [
              {
                id: makeId('chr'),
                eraLabel: eco.currentEraLabel,
                category: 'custom' as const,
                text: `Free Battle (${mode === 'ffa' ? 'Free-For-All' : 'Team Battle'}): ${result.winnerLabel}${
                  resolvedRewards.summaryLines.length > 0 ? ` — ${resolvedRewards.summaryLines.join('; ')}` : ''
                }`,
                involvedCharacterIds: selectedEntries.map((e) => e.char.id),
                createdAt: Date.now(),
              },
              ...eco.chronicle,
            ],
          },
        };
      }

      return applyEcosystemRewardsToWorld(nextWorld, resolvedRewards);
    });

    setActiveModal({
      result,
      rewards: {
        title: result.winnerLabel,
        subtitle: `${selectedEntries.length} living characters competed using Speed turn order, Level, Companion & Equipment stats.`,
        victory: Boolean(result.winnerTeamId),
        xpGrants,
        casualtyNames,
        titlesEarned: [],
        rewardLines: resolvedRewards.summaryLines,
      },
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-100 flex items-center gap-2">
            <Swords size={20} className="text-amber-400" /> Free Battle
            <InfoTooltip text="Assign characters to custom teams or Free-For-All, configure drops, and run animated combat." />
          </h2>
          <p className="text-xs text-slate-400">
            Run Team or Free-For-All battles.
          </p>
        </div>

        <button
          type="button"
          disabled={!canStart}
          onClick={handleLaunchBattle}
          className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold inline-flex items-center gap-2 shadow-lg disabled:opacity-40"
        >
          <Play size={15} /> Start Battle ({selectedEntries.length})
        </button>
      </div>

      {/* Mode & Battle Settings */}
      <div className="rounded-xl bg-[#131826] border border-slate-800 p-4 space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex bg-slate-950 p-1 rounded-lg border border-slate-800 text-xs">
            <button
              type="button"
              onClick={() => {
                setMode('teams');
                setAssignments({});
              }}
              className={`px-3 py-1.5 rounded-md font-semibold inline-flex items-center gap-1.5 ${
                mode === 'teams' ? 'bg-amber-500 text-slate-950' : 'text-slate-400'
              }`}
            >
              <Users size={13} /> Team Battle
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('ffa');
                setAssignments({});
              }}
              className={`px-3 py-1.5 rounded-md font-semibold inline-flex items-center gap-1.5 ${
                mode === 'ffa' ? 'bg-sky-500 text-slate-950' : 'text-slate-400'
              }`}
            >
              <Shield size={13} /> Free-For-All (Battle Royale)
            </button>
          </div>

          {mode === 'teams' && (
            <label className="flex items-center gap-2 text-xs text-slate-300">
              Teams:
              <select
                value={teamCount}
                onChange={(e) => setTeamCount(Number(e.target.value))}
                className="px-2 py-1 rounded bg-slate-950 border border-slate-700"
              >
                <option value={2}>2 Teams</option>
                <option value={3}>3 Teams</option>
                <option value={4}>4 Teams</option>
              </select>
            </label>
          )}

          <label className="flex items-center gap-1.5 text-xs text-slate-300 cursor-pointer ml-auto">
            <input
              type="checkbox"
              checked={awardXpAndRecords}
              onChange={(e) => setAwardXpAndRecords(e.target.checked)}
            />
            Award XP &amp; Update Records
          </label>

          {t.ecosystemPermadeath && (
            <label className="flex items-center gap-1.5 text-xs text-rose-300 cursor-pointer">
              <input
                type="checkbox"
                checked={permadeath}
                onChange={(e) => setPermadeath(e.target.checked)}
              />
              <Skull size={13} /> Lethal (Permadeath)
            </label>
          )}
        </div>

        {/* Team Brush Selector */}
        {mode === 'teams' && (
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {activeTeams.map((tm, idx) => {
              const count = selectedEntries.filter((e) => e.teamId === tm.id).length;
              const active = activeTeamBrush === tm.id;
              return (
                <div
                  key={tm.id}
                  onClick={() => setActiveTeamBrush(tm.id)}
                  className={`p-3 rounded-xl border-2 cursor-pointer transition space-y-2 ${
                    active ? 'bg-slate-900 ring-2 ring-white/20' : 'bg-slate-950/60 opacity-80'
                  }`}
                  style={{ borderColor: tm.color }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <input
                      type="text"
                      value={tm.name}
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) =>
                        setTeams((prev) =>
                          prev.map((x, i) => (i === idx ? { ...x, name: e.target.value } : x))
                        )
                      }
                      className="flex-1 bg-transparent text-xs font-bold text-slate-100 focus:outline-none border-b border-transparent focus:border-slate-600"
                    />
                    <span
                      className="px-2 py-0.5 rounded-full text-[10px] font-black text-slate-950"
                      style={{ backgroundColor: tm.color }}
                    >
                      {count}
                    </span>
                  </div>
                  <div className="text-[10px] text-slate-400">
                    {active ? 'Selected — click cards to assign' : 'Select team'}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <RewardConfigEditor
          world={activeWorld}
          value={rewardConfig}
          onChange={setRewardConfig}
          title="Free Battle Rewards & Champion Drops"
        />
      </div>

      {/* Visual Character Roster Picker */}
      <div className="flex flex-wrap gap-4">
        {living.map((ch) => {
          const card = studio.cards.find((c) => c.id === ch.cardId);
          const name = getEcosystemCharacterDisplayName(ch, activeWorld);
          const eff = getEffectiveEcosystemStats(ch, activeWorld);
          const assignedId = assignments[ch.id];
          const assignedTeam =
            mode === 'teams' && assignedId
              ? activeTeams.find((tm) => tm.id === assignedId)
              : undefined;
          const borderCol =
            mode === 'ffa' && assignedId === 'ffa'
              ? '#38bdf8'
              : assignedTeam
                ? assignedTeam.color
                : '#1e293b';

          return (
            <button
              key={ch.id}
              type="button"
              onClick={() => toggleCharacterAssignment(ch.id)}
              className="w-48 rounded-2xl bg-[#131826] border-2 p-3 text-left transition card-tilt relative space-y-2"
              style={{
                borderColor: borderCol,
                boxShadow: assignedId ? `0 0 20px ${borderCol}44` : undefined,
              }}
            >
              {assignedId && (
                <div
                  className="absolute -top-2 right-2 px-2 py-0.5 rounded-full text-[9px] font-black text-slate-950 shadow"
                  style={{ backgroundColor: borderCol }}
                >
                  {mode === 'ffa' ? 'FIGHTER' : assignedTeam?.name}
                </div>
              )}

              <div className="flex items-center justify-between gap-1">
                <span className="text-xs font-bold text-slate-100 truncate inline-flex items-center gap-1">
                  {championIds.includes(ch.id) && <Crown size={11} className="text-amber-300 shrink-0" />}
                  {name}
                </span>
                {t.ecosystemLevels && (
                  <span className="text-[10px] font-extrabold text-emerald-300 shrink-0">
                    Lv.{ch.level ?? 1}
                  </span>
                )}
              </div>

              <div className="h-28 rounded-xl overflow-hidden bg-slate-950 border border-slate-800">
                <ArtworkDisplay
                  image={ch.customImageOverride ?? card?.image}
                  name={name}
                  accentColor={borderCol}
                />
              </div>

              <div
                className={`${
                  settings.stats.length < 4
                    ? 'flex flex-wrap justify-center gap-1'
                    : 'grid grid-cols-2 gap-1'
                } ${settings.stats.length > 4 ? 'max-h-24 overflow-y-auto pr-0.5' : ''} text-[10px]`}
              >
                {settings.stats.map((st) => (
                  <div
                    key={st.id}
                    className={`px-1.5 py-0.5 rounded bg-slate-950 flex justify-between gap-1 ${
                      settings.stats.length < 4 ? 'min-w-[60px]' : ''
                    }`}
                  >
                    <span style={{ color: st.color }}>{st.shortLabel}</span>
                    <span className="font-bold text-slate-200">{eff[st.id] ?? 0}</span>
                  </div>
                ))}
              </div>
            </button>
          );
        })}
      </div>

      {activeModal && (
        <DramaticBattleModal
          battleTitle={mode === 'ffa' ? 'Free-For-All Battle Royale' : 'Ecosystem Team Battle'}
          layout={mode}
          initialUnits={activeModal.result.initialUnits}
          steps={activeModal.result.steps}
          rewards={activeModal.rewards}
          onClose={() => setActiveModal(null)}
        />
      )}
    </div>
  );
};
