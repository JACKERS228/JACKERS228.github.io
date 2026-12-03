import React, { useState } from 'react';
import { Crown, Pencil, Plus, Skull, Swords, Trash2, X } from 'lucide-react';
import { AbilityBuilder } from '../../components/cards/AbilityBuilder';
import { CardRenderer } from '../../components/cards/CardRenderer';
import { InfoTooltip } from '../../components/common/InfoTooltip';
import { RewardConfigEditor } from '../../components/ecosystem/RewardConfigEditor';
import { IconDisplay } from '../../components/media/MediaDisplay';
import { IconRefPicker, ImageRefPicker } from '../../components/media/MediaPicker';
import {
  applyEcosystemRewardsToWorld,
  awardCharacterXp,
  getEcosystemCharacterDisplayName,
  resolveEcosystemRewards,
  simulateBossRaid,
  type BossRaidResult,
} from '../../engine/ecosystemCombatEngine';
import { getActiveProfile } from '../../engine/profileEconomy';
import { useGameStore } from '../../store/useGameStore';
import type { WorldBossDef } from '../../types';
import { makeId } from '../../utils/id';
import { DramaticBattleModal, type BattleRewardSummary } from './DramaticBattleModal';

export const WorldBossesView: React.FC = () => {
  const { activeWorld, upsertWorldBoss, deleteWorldBoss, updateWorld } = useGameStore();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [challengingBossId, setChallengingBossId] = useState<string | null>(null);
  const [partyIds, setPartyIds] = useState<string[]>([]);

  const [dramaticBattle, setDramaticBattle] = useState<{
    bossName: string;
    result: BossRaidResult;
    rewards: BattleRewardSummary;
  } | null>(null);

  if (!activeWorld) return null;
  const { ecosystem, settings } = activeWorld;
  const t = settings.featureToggles;
  const editingBoss = editingId ? ecosystem.worldBosses.find((b) => b.id === editingId) : undefined;
  const challengingBoss = challengingBossId
    ? ecosystem.worldBosses.find((b) => b.id === challengingBossId)
    : undefined;
  const livingChars = ecosystem.characters.filter((c) => c.alive);

  const handleCreateBoss = () => {
    const stats: Record<string, number> = {};
    for (const st of settings.stats) {
      stats[st.id] = st.battleRole === 'health' ? 80 : st.defaultValue * 2;
    }
    const created: WorldBossDef = {
      id: makeId('boss'),
      name: 'New World Boss',
      subtitle: 'Custom Calamity',
      lore: 'A terrifying threat waiting to challenge your roster.',
      tierId: settings.bossTiers[0]?.id ?? 'btier_guardian',
      elementId: settings.elements[0]?.id,
      classId: settings.classes[0]?.id,
      raceId: settings.races[0]?.id,
      traitIds: [],
      stats,
      abilities: [],
      slayerTitleReward: 'Boss Slayer',
      permadeathEnabled: false,
      defeatedCount: 0,
      createdAt: Date.now(),
    };
    upsertWorldBoss(created);
    setEditingId(created.id);
  };

  const patch = (p: Partial<WorldBossDef>) => editingBoss && upsertWorldBoss({ ...editingBoss, ...p });

  const activeProfile = getActiveProfile(activeWorld);
  const championIds = activeProfile.championCharacterIds;

  const handleLaunchRaid = () => {
    if (!challengingBoss || partyIds.length === 0) return;
    const party = livingChars.filter((c) => partyIds.includes(c.id));
    if (party.length === 0) return;

    const result = simulateBossRaid(party, challengingBoss, activeWorld);
    const lvCfg = settings.levelingConfig;
    const xpGrants: BattleRewardSummary['xpGrants'] = [];
    const casualtyNames: string[] = [];

    const survivingRaiders = partyIds.filter((id) => !result.casualtyIds.includes(id));
    const resolvedRewards = result.victory
      ? resolveEcosystemRewards(challengingBoss.rewards, survivingRaiders, championIds, activeWorld)
      : {
          charStatBoosts: {},
          charEquipmentDrops: {},
          charPetDrops: {},
          championCurrencies: {},
          championPacks: {},
          championBoxes: {},
          championCards: [],
          championTcgDrops: [],
          summaryLines: [],
        };

    updateWorld((w) => {
      const eco = w.ecosystem;
      const nextCharacters = eco.characters.map((c) => {
        if (!partyIds.includes(c.id)) return c;
        const name = getEcosystemCharacterDisplayName(c, w);
        const fallen = result.casualtyIds.includes(c.id);
        if (fallen) casualtyNames.push(name);

        let nextLevel = c.level ?? 1;
        let nextXp = c.xp ?? 0;
        if (t.ecosystemLevels) {
          const gain = result.victory ? lvCfg.xpPerBossSlain : lvCfg.xpPerLoss;
          const lvRes = awardCharacterXp(c, gain, lvCfg);
          xpGrants.push({
            charId: c.id,
            name,
            xpGained: gain,
            oldLevel: c.level ?? 1,
            newLevel: lvRes.nextLevel,
          });
          nextLevel = lvRes.nextLevel;
          nextXp = lvRes.nextXp;
        }

        if (fallen) {
          return {
            ...c,
            level: nextLevel,
            xp: nextXp,
            alive: false,
            statusTag: 'fallen' as const,
            deathInfo: {
              eraLabel: eco.currentEraLabel,
              causeOfDeath: `Slain by World Boss ${challengingBoss.name}.`,
              executionerName: challengingBoss.name,
            },
          };
        }

        if (result.victory) {
          const nextTitles =
            challengingBoss.slayerTitleReward && !c.titles.includes(challengingBoss.slayerTitleReward)
              ? [...c.titles, challengingBoss.slayerTitleReward]
              : c.titles;
          return {
            ...c,
            level: nextLevel,
            xp: nextXp,
            titles: nextTitles,
            record: { ...c.record, bossesSlain: c.record.bossesSlain + 1 },
          };
        }

        return { ...c, level: nextLevel, xp: nextXp };
      });

      const newMemorials = [...eco.memorials];
      for (const cid of result.casualtyIds) {
        const ch = eco.characters.find((x) => x.id === cid);
        const name = ch ? getEcosystemCharacterDisplayName(ch, w) : 'Hero';
        if (!newMemorials.some((m) => m.characterId === cid)) {
          newMemorials.push({
            characterId: cid,
            epitaph: `${name} fell challenging ${challengingBoss.name}.`,
            candlesLit: 1,
            resurrectedCount: 0,
          });
        }
      }

      const nextWorld = {
        ...w,
        ecosystem: {
          ...eco,
          characters: nextCharacters,
          memorials: newMemorials,
          worldBosses: eco.worldBosses.map((b) =>
            b.id === challengingBoss.id && result.victory
              ? { ...b, defeatedCount: b.defeatedCount + 1 }
              : b
          ),
          chronicle: [
            {
              id: makeId('chr'),
              eraLabel: eco.currentEraLabel,
              category: 'boss' as const,
              text: result.victory
                ? `${party.map((p) => getEcosystemCharacterDisplayName(p, w)).join(', ')} defeated ${challengingBoss.name}!${
                    resolvedRewards.summaryLines.length > 0 ? ` Rewards: ${resolvedRewards.summaryLines.join('; ')}` : ''
                  }`
                : `${challengingBoss.name} repelled the raid party.`,
              involvedCharacterIds: partyIds,
              createdAt: Date.now(),
            },
            ...eco.chronicle,
          ],
        },
      };

      return result.victory ? applyEcosystemRewardsToWorld(nextWorld, resolvedRewards) : nextWorld;
    });

    setChallengingBossId(null);
    setDramaticBattle({
      bossName: challengingBoss.name,
      result,
      rewards: {
        title: result.victory ? `${challengingBoss.name} Vanquished!` : `${challengingBoss.name} Prevailed!`,
        subtitle: result.victory
          ? `Slayer Title Awarded: ${challengingBoss.slayerTitleReward || 'Boss Slayer'}`
          : `${challengingBoss.name} survived with ${result.bossRemainingHp} HP remaining.`,
        victory: result.victory,
        xpGrants,
        casualtyNames,
        titlesEarned: result.victory && challengingBoss.slayerTitleReward ? [challengingBoss.slayerTitleReward] : [],
        rewardLines: resolvedRewards.summaryLines,
      },
    });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-100 flex items-center gap-2">
            Bosses ({ecosystem.worldBosses.length})
            <InfoTooltip text="Click a Boss card to customize its tier, art, stats, abilities, and rewards, or Challenge it with your roster." />
          </h2>
          <p className="text-xs text-slate-400">
            Challenge Bosses in animated turn-by-turn raids, or click any Boss to customize it.
          </p>
        </div>

        <button
          type="button"
          onClick={handleCreateBoss}
          className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-xs font-extrabold text-white inline-flex items-center gap-1.5 shadow-lg"
        >
          <Plus size={15} /> New Boss
        </button>
      </div>

      {/* Boss Poster Gallery */}
      <div className="flex flex-wrap gap-6 items-stretch">
        {ecosystem.worldBosses.map((boss) => (
          <div key={boss.id} className="flex flex-col items-center gap-2.5">
            <CardRenderer
              world={activeWorld}
              kind="boss"
              entity={boss}
              size="md"
              onClick={() => setEditingId(boss.id)}
            />
            <div className="flex items-center gap-2 w-full">
              <button
                type="button"
                onClick={() => {
                  setChallengingBossId(boss.id);
                  setPartyIds(livingChars.slice(0, 3).map((c) => c.id));
                }}
                className="flex-1 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-xs font-extrabold text-white inline-flex items-center justify-center gap-1.5 shadow"
              >
                <Swords size={13} /> Challenge
              </button>
              <button
                type="button"
                onClick={() => setEditingId(boss.id)}
                className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs text-slate-200"
                title="Customize Boss"
              >
                <Pencil size={13} />
              </button>
            </div>
            <div className="text-[10px] text-slate-400">Defeated {boss.defeatedCount} time(s)</div>
          </div>
        ))}

        <button
          type="button"
          onClick={handleCreateBoss}
          className="w-56 min-h-[320px] rounded-xl border-2 border-dashed border-slate-700 hover:border-rose-400 bg-slate-900/40 hover:bg-slate-900/80 flex flex-col items-center justify-center gap-2 text-slate-400 hover:text-rose-300 transition"
        >
          <Skull size={28} />
          <span className="text-xs font-bold">New World Boss</span>
        </button>
      </div>

      {/* Party Picker Modal before Launching Dramatic Raid */}
      {challengingBoss && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-40">
          <div className="w-full max-w-2xl rounded-2xl bg-[#131826] border border-rose-800/60 p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <h3 className="text-base font-bold text-rose-200 flex items-center gap-2">
                  <Swords size={17} /> Challenge {challengingBoss.name}
                </h3>
                <p className="text-xs text-slate-400">
                  Select living characters to enter the dramatic raid battle window!
                </p>
              </div>
              <button
                type="button"
                onClick={() => setChallengingBossId(null)}
                className="p-1.5 rounded bg-slate-800 text-slate-300"
              >
                <X size={15} />
              </button>
            </div>

            <div className="flex flex-wrap gap-2 max-h-60 overflow-y-auto">
              {livingChars.map((ch) => {
                const selected = partyIds.includes(ch.id);
                return (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() =>
                      setPartyIds((prev) =>
                        selected ? prev.filter((id) => id !== ch.id) : [...prev, ch.id]
                      )
                    }
                    className={`px-3 py-2 rounded-xl border text-xs font-semibold transition inline-flex items-center gap-1.5 ${
                      selected
                        ? 'bg-rose-500/25 border-rose-400 text-white'
                        : 'bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-600'
                    }`}
                  >
                    {championIds.includes(ch.id) && <Crown size={12} className="text-amber-300" />}
                    {getEcosystemCharacterDisplayName(ch, activeWorld)}{' '}
                    {t.ecosystemLevels ? `(Lv.${ch.level ?? 1})` : ''}
                  </button>
                );
              })}
            </div>

            <div className="flex justify-end gap-2 border-t border-slate-800 pt-3">
              <button
                type="button"
                onClick={() => setChallengingBossId(null)}
                className="px-3 py-1.5 rounded-lg bg-slate-800 text-xs text-slate-300"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={partyIds.length === 0}
                onClick={handleLaunchRaid}
                className="px-5 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-xs font-extrabold text-white disabled:opacity-40"
              >
                Begin Dramatic Raid ({partyIds.length} Selected)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Boss Editor Modal */}
      {editingBoss && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-40">
          <div className="w-full max-w-5xl max-h-[92vh] overflow-y-auto rounded-2xl bg-[#131826] border border-slate-700 p-5 md:p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3 mb-5">
              <h3 className="text-lg font-bold text-slate-100 flex items-center gap-2">
                <Skull size={18} className="text-rose-400" /> Customize Boss: {editingBoss.name}
              </h3>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    deleteWorldBoss(editingBoss.id);
                    setEditingId(null);
                  }}
                  className="p-1.5 rounded-lg bg-rose-950/60 text-rose-300"
                >
                  <Trash2 size={14} />
                </button>
                <button
                  type="button"
                  onClick={() => setEditingId(null)}
                  className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 inline-flex items-center gap-1"
                >
                  <X size={14} /> Done
                </button>
              </div>
            </div>

            <div className="flex flex-col lg:flex-row gap-6">
              <div className="flex-1 space-y-4">
                <div className="grid sm:grid-cols-3 gap-3">
                  <div>
                    <label className="text-xs text-slate-400 block mb-1">Boss Name</label>
                    <input
                      type="text"
                      value={editingBoss.name}
                      onChange={(e) => patch({ name: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-sm"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-slate-400 block mb-1">Subtitle / Title</label>
                    <input
                      type="text"
                      value={editingBoss.subtitle}
                      onChange={(e) => patch({ subtitle: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-sm"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-slate-400 block mb-1">Boss Tier / Rarity</label>
                    <select
                      value={editingBoss.tierId}
                      onChange={(e) => patch({ tierId: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs"
                    >
                      {settings.bossTiers.map((bt) => (
                        <option key={bt.id} value={bt.id}>{bt.name}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <ImageRefPicker
                  worldId={activeWorld.id}
                  label="Boss Art"
                  value={editingBoss.image}
                  onChange={(image) => patch({ image })}
                  previewName={editingBoss.name}
                  accentColor={settings.bossTiers.find((bt) => bt.id === editingBoss.tierId)?.color ?? '#ef4444'}
                />

                <div className="rounded-lg bg-slate-950/70 border border-slate-800 p-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-3">
                    <label className="inline-flex items-center gap-1.5 text-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={
                          editingBoss.showTypeIcon ??
                          settings.cardAppearance?.cardTypeIcons?.boss?.visible ??
                          true
                        }
                        onChange={(e) => patch({ showTypeIcon: e.target.checked })}
                      />
                      Show Card Type Icon
                    </label>
                    {editingBoss.showTypeIcon !== undefined && (
                      <button
                        type="button"
                        onClick={() => patch({ showTypeIcon: undefined, typeIconOverride: undefined })}
                        className="text-[10px] text-slate-400 hover:text-slate-200 underline"
                      >
                        Use World Default
                      </button>
                    )}
                  </div>
                  {(editingBoss.showTypeIcon ?? settings.cardAppearance?.cardTypeIcons?.boss?.visible ?? true) && (
                    <IconRefPicker
                      worldId={activeWorld.id}
                      label=""
                      value={editingBoss.typeIconOverride ?? settings.cardAppearance?.cardTypeIcons?.boss?.icon}
                      onChange={(typeIconOverride) => patch({ typeIconOverride })}
                    />
                  )}
                </div>

                <div className="grid sm:grid-cols-3 gap-3 text-xs">
                  {t.elements && (
                    <div>
                      <label className="text-slate-400 block mb-1">Element</label>
                      <select
                        value={editingBoss.elementId ?? ''}
                        onChange={(e) => patch({ elementId: e.target.value || undefined })}
                        className="w-full px-2 py-1.5 rounded bg-slate-950 border border-slate-700"
                      >
                        <option value="">None</option>
                        {settings.elements.map((el) => <option key={el.id} value={el.id}>{el.name}</option>)}
                      </select>
                    </div>
                  )}
                  <div>
                    <label className="text-slate-400 block mb-1">Slayer Title Reward</label>
                    <input
                      type="text"
                      value={editingBoss.slayerTitleReward ?? ''}
                      onChange={(e) => patch({ slayerTitleReward: e.target.value })}
                      className="w-full px-2 py-1.5 rounded bg-slate-950 border border-slate-700"
                    />
                  </div>
                  {t.ecosystemPermadeath && (
                    <label className="flex items-center gap-2 pt-5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={editingBoss.permadeathEnabled}
                        onChange={(e) => patch({ permadeathEnabled: e.target.checked })}
                      />
                      <span>Lethal Raid (Permadeath on KO)</span>
                    </label>
                  )}
                </div>

                {t.stats && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 max-h-56 overflow-y-auto pr-1">
                    {settings.stats.map((st) => (
                      <label key={st.id} className="p-2 rounded bg-slate-950 border border-slate-800 text-xs">
                        <span style={{ color: st.color }} className="font-bold inline-flex items-center gap-1">
                          {st.icon && <IconDisplay icon={st.icon} size={10} color={st.color} />}
                          {st.name}
                        </span>
                        <input
                          type="number"
                          value={editingBoss.stats[st.id] ?? st.defaultValue}
                          onChange={(e) =>
                            patch({ stats: { ...editingBoss.stats, [st.id]: Number(e.target.value) || 0 } })
                          }
                          className="w-full bg-transparent font-bold"
                        />
                      </label>
                    ))}
                  </div>
                )}

                {t.abilities && (
                  <AbilityBuilder
                    world={activeWorld}
                    abilities={editingBoss.abilities}
                    onChange={(abilities) => patch({ abilities })}
                    context="boss"
                  />
                )}

                <RewardConfigEditor
                  world={activeWorld}
                  value={editingBoss.rewards}
                  onChange={(rewards) => patch({ rewards })}
                  title="Boss Raid Victory Rewards & Champion Drops"
                  hideGrantTo
                />
              </div>

              <div className="lg:w-76 shrink-0 flex flex-col items-center">
                <CardRenderer world={activeWorld} kind="boss" entity={editingBoss} size="lg" />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Dramatic Raid Battle Theater */}
      {dramaticBattle && (
        <DramaticBattleModal
          battleTitle={`Boss Raid: ${dramaticBattle.bossName}`}
          layout="boss_raid"
          initialUnits={dramaticBattle.result.initialUnits}
          steps={dramaticBattle.result.steps}
          rewards={dramaticBattle.rewards}
          onClose={() => setDramaticBattle(null)}
        />
      )}
    </div>
  );
};
