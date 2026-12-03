import React, { useEffect, useState } from 'react';
import {
  ChevronRight,
  FastForward,
  Gift,
  Heart,
  Pause,
  Play,
  RotateCcw,
  Skull,
  Sparkles,
  Swords,
  Trophy,
  X,
  Zap,
} from 'lucide-react';
import { AbilityFxOverlay } from '../../components/combat/AbilityFxOverlay';
import { BattlerSpriteDisplay } from '../../components/combat/BattlerSpriteDisplay';
import { ArtworkDisplay } from '../../components/media/MediaDisplay';
import type { EcosystemBattleStep, EcosystemBattleUnitSnapshot } from '../../engine/ecosystemCombatEngine';
import { useGameStore } from '../../store/useGameStore';

export interface BattleRewardSummary {
  title: string;
  subtitle: string;
  victory: boolean;
  xpGrants: Array<{
    charId: string;
    name: string;
    xpGained: number;
    oldLevel: number;
    newLevel: number;
  }>;
  casualtyNames: string[];
  titlesEarned: string[];
  rewardLines?: string[];
}

interface DramaticBattleModalProps {
  battleTitle: string;
  layout: 'boss_raid' | 'teams' | 'ffa';
  initialUnits: EcosystemBattleUnitSnapshot[];
  steps: EcosystemBattleStep[];
  rewards: BattleRewardSummary;
  onClose: () => void;
}

export const DramaticBattleModal: React.FC<DramaticBattleModalProps> = ({
  battleTitle,
  layout,
  initialUnits,
  steps,
  rewards,
  onClose,
}) => {
  const { activeWorld } = useGameStore();
  const use2DBattlers = Boolean(activeWorld?.settings.featureToggles.battlers2D);
  const useAbilityFx = Boolean(activeWorld?.settings.featureToggles.abilityVisualEffects);

  const [stepIdx, setStepIdx] = useState(-1); // -1 = opening stance
  const [playing, setPlaying] = useState(true);
  const [speedMs, setSpeedMs] = useState(850);
  const [showFullLog, setShowFullLog] = useState(false);

  const isFinished = stepIdx >= steps.length - 1;
  const currentStep = stepIdx >= 0 ? steps[stepIdx] : null;

  useEffect(() => {
    if (!playing || isFinished) return;
    const timer = setTimeout(() => {
      setStepIdx((i) => Math.min(steps.length - 1, i + 1));
    }, speedMs);
    return () => clearTimeout(timer);
  }, [playing, stepIdx, isFinished, speedMs, steps.length]);

  const currentHpFor = (unit: EcosystemBattleUnitSnapshot) => {
    if (!currentStep) return unit.hp;
    return currentStep.hpByUnitId[unit.id] ?? unit.hp;
  };

  const renderFighterCard = (unit: EcosystemBattleUnitSnapshot, isBossTop = false) => {
    const hp = currentHpFor(unit);
    const pct = unit.maxHp > 0 ? Math.max(0, Math.round((hp / unit.maxHp) * 100)) : 0;
    const isAttacking = currentStep?.attackerId === unit.id;
    const isHit = currentStep?.targetId === unit.id;
    const isKo = hp <= 0;
    const isSpriteMode = use2DBattlers && Boolean(unit.battler2D?.image);

    if (isSpriteMode && unit.battler2D) {
      return (
        <div
          key={`${unit.id}_${isAttacking ? `a${stepIdx}` : isHit ? `h${stepIdx}` : 'idle'}`}
          className={`relative p-2 flex flex-col items-center gap-1.5 transition-all ${
            isBossTop ? 'w-64 sm:w-72' : 'w-40 sm:w-44'
          } ${
            isAttacking
              ? isBossTop
                ? 'battle-lunge-down z-10'
                : 'battle-lunge-up z-10'
              : ''
          } ${isHit ? 'battle-hit-shake' : ''} ${isKo ? 'opacity-45 grayscale' : ''}`}
        >
          {isHit && currentStep && (
            <div
              key={`dmg_${stepIdx}`}
              className="absolute -top-4 right-2 px-2.5 py-0.5 rounded-full bg-rose-600 text-white font-black text-sm shadow-lg z-30 animate-float-damage"
            >
              -{currentStep.damage}
            </div>
          )}

          {isKo && (
            <div className="absolute inset-0 flex items-center justify-center z-20 pointer-events-none">
              <span className="px-3 py-1 rounded-lg bg-rose-950/90 border-2 border-rose-500 text-rose-200 font-black text-xs tracking-widest -rotate-12">
                FALLEN
              </span>
            </div>
          )}

          {/* Open 2D Battler standing with no card box */}
          <div className="w-full flex flex-col items-center">
            <BattlerSpriteDisplay
              config={unit.battler2D}
              name={unit.name}
              heightClass={isBossTop ? 'h-36' : 'h-24'}
            />
            <div
              className="w-24 h-2.5 rounded-full -mt-1 blur-[2px] opacity-65"
              style={{ backgroundColor: unit.teamColor }}
            />
          </div>

          <div
            className="w-full rounded-xl bg-[#0e1320]/90 border px-2.5 py-2 space-y-1 shadow-lg"
            style={{ borderColor: isAttacking ? '#fbbf24' : unit.teamColor }}
          >
            <div className="flex items-center justify-between gap-1">
              <span className="text-xs font-bold text-slate-100 truncate">{unit.name}</span>
              {unit.level !== undefined && (
                <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 border border-emerald-500/40 text-[9px] font-extrabold text-emerald-200 shrink-0">
                  Lv.{unit.level}
                </span>
              )}
              {unit.isBoss && (
                <span className="px-1.5 py-0.5 rounded bg-rose-500/20 border border-rose-500/40 text-[9px] font-extrabold text-rose-200 shrink-0">
                  BOSS
                </span>
              )}
            </div>
            <div className="flex items-center justify-between text-[10px] font-bold">
              <span className="text-emerald-300 inline-flex items-center gap-1">
                <Heart size={10} /> {hp}/{unit.maxHp}
              </span>
              <span className="text-rose-300 inline-flex items-center gap-1">
                <Swords size={10} /> {unit.atk}
              </span>
            </div>
            <div className="h-2 rounded-full bg-slate-950 overflow-hidden border border-slate-800">
              <div
                className="h-full transition-all duration-300"
                style={{
                  width: `${pct}%`,
                  backgroundColor: unit.isBoss ? '#ef4444' : pct > 50 ? '#22c55e' : pct > 25 ? '#eab308' : '#ef4444',
                }}
              />
            </div>
          </div>
        </div>
      );
    }

    return (
      <div
        key={`${unit.id}_${isAttacking ? `a${stepIdx}` : isHit ? `h${stepIdx}` : 'idle'}`}
        className={`relative rounded-2xl bg-[#131826] border-2 p-3 transition-all ${
          isBossTop ? 'w-64 sm:w-72' : 'w-40 sm:w-44'
        } ${
          isAttacking
            ? isBossTop
              ? 'battle-lunge-down ring-2 ring-amber-400 shadow-xl shadow-amber-500/30 z-10'
              : 'battle-lunge-up ring-2 ring-amber-400 shadow-xl shadow-amber-500/30 z-10'
            : ''
        } ${isHit ? 'battle-hit-shake ring-2 ring-rose-500' : ''} ${
          isKo ? 'opacity-45 grayscale' : ''
        }`}
        style={{ borderColor: unit.teamColor }}
      >
        {/* Floating Damage Pop-up */}
        {isHit && currentStep && (
          <div
            key={`dmg_${stepIdx}`}
            className="absolute -top-4 right-2 px-2.5 py-0.5 rounded-full bg-rose-600 text-white font-black text-sm shadow-lg z-30 animate-float-damage"
          >
            -{currentStep.damage}
          </div>
        )}

        {/* KO Stamp */}
        {isKo && (
          <div className="absolute inset-0 flex items-center justify-center z-20 pointer-events-none">
            <span className="px-3 py-1 rounded-lg bg-rose-950/90 border-2 border-rose-500 text-rose-200 font-black text-xs tracking-widest -rotate-12">
              FALLEN
            </span>
          </div>
        )}

        <div className="flex items-center justify-between gap-1 mb-1.5">
          <span className="text-xs font-bold text-slate-100 truncate">{unit.name}</span>
          {unit.level !== undefined && (
            <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 border border-emerald-500/40 text-[9px] font-extrabold text-emerald-200 shrink-0">
              Lv.{unit.level}
            </span>
          )}
          {unit.isBoss && (
            <span className="px-1.5 py-0.5 rounded bg-rose-500/20 border border-rose-500/40 text-[9px] font-extrabold text-rose-200 shrink-0">
              BOSS
            </span>
          )}
        </div>

        <div
          className={`rounded-xl overflow-hidden bg-slate-950 border border-white/10 mb-2 ${
            isBossTop ? 'h-36' : 'h-24'
          }`}
        >
          <ArtworkDisplay image={unit.image} name={unit.name} accentColor={unit.teamColor} />
        </div>

        {/* HP Bar */}
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[10px] font-bold">
            <span className="text-emerald-300 inline-flex items-center gap-1">
              <Heart size={10} /> {hp}/{unit.maxHp}
            </span>
            <span className="text-rose-300 inline-flex items-center gap-1">
              <Swords size={10} /> {unit.atk}
            </span>
          </div>
          <div className="h-2 rounded-full bg-slate-950 overflow-hidden border border-slate-800">
            <div
              className="h-full transition-all duration-300"
              style={{
                width: `${pct}%`,
                backgroundColor: unit.isBoss ? '#ef4444' : pct > 50 ? '#22c55e' : pct > 25 ? '#eab308' : '#ef4444',
              }}
            />
          </div>
        </div>
      </div>
    );
  };

  const bossUnit = initialUnits.find((u) => u.isBoss);
  const partyUnits = initialUnits.filter((u) => !u.isBoss);
  const teamIds = Array.from(new Set(initialUnits.map((u) => u.teamId)));

  return (
    <div className="fixed inset-0 bg-black/85 backdrop-blur-md flex items-center justify-center p-3 md:p-5 z-50">
      <div className="w-full max-w-6xl max-h-[94vh] flex flex-col rounded-2xl bg-gradient-to-b from-[#131826] to-[#0a0e18] border border-slate-700 shadow-2xl overflow-hidden">
        {/* Top Control Bar */}
        <div className="px-5 py-3 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-[#0f1422]">
          <div>
            <h3 className="text-base font-extrabold text-slate-100 flex items-center gap-2">
              <Swords size={17} className="text-amber-400" /> {battleTitle}
            </h3>
            <div className="text-[11px] text-slate-400">
              {currentStep
                ? `Round ${currentStep.round} • Action ${stepIdx + 1} / ${steps.length}`
                : 'Battle Ready — Engaging!'}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setStepIdx(-1);
                setPlaying(true);
              }}
              className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200"
              title="Replay"
            >
              <RotateCcw size={14} />
            </button>
            <button
              type="button"
              onClick={() => setPlaying((p) => !p)}
              disabled={isFinished}
              className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold inline-flex items-center gap-1 disabled:opacity-40"
            >
              {playing ? <Pause size={13} /> : <Play size={13} />}
              {playing ? 'Pause' : 'Play'}
            </button>
            <button
              type="button"
              disabled={isFinished}
              onClick={() => {
                setPlaying(false);
                setStepIdx((i) => Math.min(steps.length - 1, i + 1));
              }}
              className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 inline-flex items-center gap-1 disabled:opacity-40"
            >
              Step <ChevronRight size={13} />
            </button>
            <select
              value={speedMs}
              onChange={(e) => setSpeedMs(Number(e.target.value))}
              className="px-2 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-slate-200"
            >
              <option value={1100}>1x Speed</option>
              <option value={650}>2x Speed</option>
              <option value={300}>3x Speed</option>
            </select>
            <button
              type="button"
              disabled={isFinished}
              onClick={() => {
                setPlaying(false);
                setStepIdx(steps.length - 1);
              }}
              className="px-2.5 py-1.5 rounded-lg bg-sky-600/25 border border-sky-500/40 text-xs text-sky-200 inline-flex items-center gap-1 disabled:opacity-40"
            >
              <FastForward size={13} /> Skip
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300"
            >
              <X size={15} />
            </button>
          </div>
        </div>

        {/* Dramatic Arena Stage */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5 relative">
          {useAbilityFx && currentStep?.visualEffect && currentStep.visualEffect.kind !== 'none' && (
            <AbilityFxOverlay
              fxKey={`eco_${stepIdx}`}
              effect={currentStep.visualEffect}
              abilityName={currentStep.abilityName}
            />
          )}
          {/* Speed / Dexterity Initiative Strip */}
          {(() => {
            const ordered = [...initialUnits].sort((a, b) => b.spd - a.spd);
            return (
              <div className="px-3 py-2 rounded-xl bg-slate-950/80 border border-slate-800 flex flex-wrap items-center gap-1.5 text-[11px]">
                <span className="font-bold text-emerald-300 inline-flex items-center gap-1 mr-1">
                  <Zap size={12} /> Speed Turn Order:
                </span>
                {ordered.map((u, idx) => {
                  const isCurrent = currentStep?.attackerId === u.id;
                  const hp = currentHpFor(u);
                  return (
                    <span
                      key={u.id}
                      className={`px-2 py-0.5 rounded-full border inline-flex items-center gap-1 ${
                        hp <= 0
                          ? 'bg-slate-900 border-slate-800 text-slate-600 line-through'
                          : isCurrent
                            ? 'bg-amber-500 text-slate-950 border-amber-300 font-black'
                            : 'bg-slate-900 border-slate-700 text-slate-300'
                      }`}
                    >
                      <span>#{idx + 1}</span>
                      <span>{u.name}</span>
                      <span className={isCurrent ? 'text-slate-900' : 'text-emerald-400'}>({u.spd})</span>
                    </span>
                  );
                })}
              </div>
            );
          })()}

          {/* Action Caption Banner */}
          <div className="px-4 py-2.5 rounded-xl bg-slate-900/90 border border-amber-500/30 text-center text-sm font-semibold text-amber-200 shadow-inner">
            {currentStep ? currentStep.caption : 'Champions take their battle stances!'}
          </div>

          {layout === 'boss_raid' && bossUnit && (
            <div className="space-y-6">
              <div className="flex justify-center">{renderFighterCard(bossUnit, true)}</div>
              <div className="h-px bg-gradient-to-r from-transparent via-rose-500/40 to-transparent" />
              <div className="flex flex-wrap justify-center gap-4">
                {partyUnits.map((u) => renderFighterCard(u, false))}
              </div>
            </div>
          )}

          {layout === 'teams' && (
            <div className="grid md:grid-cols-2 gap-5">
              {teamIds.map((tId) => {
                const members = initialUnits.filter((u) => u.teamId === tId);
                const tColor = members[0]?.teamColor ?? '#38bdf8';
                const tName = members[0]?.teamName ?? 'Team';
                return (
                  <div
                    key={tId}
                    className="rounded-xl p-4 bg-slate-950/60 border space-y-3"
                    style={{ borderColor: `${tColor}66` }}
                  >
                    <div className="text-xs font-extrabold uppercase tracking-wider text-center" style={{ color: tColor }}>
                      {tName}
                    </div>
                    <div className="flex flex-wrap justify-center gap-3">
                      {members.map((u) => renderFighterCard(u, false))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {layout === 'ffa' && (
            <div className="flex flex-wrap justify-center gap-4">
              {initialUnits.map((u) => renderFighterCard(u, false))}
            </div>
          )}

          {/* Final Outcome & XP Rewards Banner */}
          {isFinished && (
            <div
              className={`rounded-2xl border-2 p-5 space-y-3 animate-card-flip ${
                rewards.victory
                  ? 'bg-gradient-to-r from-emerald-950/60 via-[#131826] to-amber-950/50 border-emerald-500/70'
                  : 'bg-gradient-to-r from-rose-950/60 via-[#131826] to-slate-900 border-rose-500/70'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-lg font-extrabold text-amber-300 flex items-center gap-2">
                    <Trophy size={20} /> {rewards.title}
                  </div>
                  <div className="text-xs text-slate-300">{rewards.subtitle}</div>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  className="px-5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold"
                >
                  Collect Rewards &amp; Continue
                </button>
              </div>

              {rewards.xpGrants.length > 0 && (
                <div className="flex flex-wrap gap-2 pt-1">
                  {rewards.xpGrants.map((g) => (
                    <div
                      key={g.charId}
                      className="px-3 py-1.5 rounded-lg bg-slate-950/80 border border-slate-800 text-xs flex items-center gap-2"
                    >
                      <span className="font-semibold text-slate-100">{g.name}</span>
                      <span className="text-emerald-300 font-bold">+{g.xpGained} XP</span>
                      {g.newLevel > g.oldLevel && (
                        <span className="px-1.5 py-0.5 rounded bg-amber-500 text-slate-950 text-[10px] font-black inline-flex items-center gap-0.5">
                          <Sparkles size={10} /> LVL UP! Lv.{g.oldLevel} &rarr; Lv.{g.newLevel}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {rewards.rewardLines && rewards.rewardLines.length > 0 && (
                <div className="space-y-1.5 pt-1">
                  <div className="text-[11px] font-bold text-amber-300 flex items-center gap-1.5">
                    <Gift size={12} /> Combat Loot &amp; Champion Drops
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {rewards.rewardLines.map((line, i) => (
                      <span
                        key={i}
                        className="px-2.5 py-1 rounded-full bg-amber-500/15 border border-amber-400/40 text-[11px] font-semibold text-amber-100"
                      >
                        {line}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {rewards.casualtyNames.length > 0 && (
                <div className="text-xs text-rose-300 flex items-center gap-1.5">
                  <Skull size={14} /> Casualties moved to Memorial Hall: {rewards.casualtyNames.join(', ')}
                </div>
              )}
            </div>
          )}

          {/* Optional Collapsible Log */}
          <div>
            <button
              type="button"
              onClick={() => setShowFullLog((s) => !s)}
              className="text-[11px] text-slate-400 hover:text-slate-200 underline"
            >
              {showFullLog ? 'Hide Turn-by-Turn Transcript' : 'Show Turn-by-Turn Transcript'}
            </button>
            {showFullLog && (
              <div className="mt-2 p-3 rounded-xl bg-slate-950 border border-slate-800 max-h-40 overflow-y-auto text-[11px] space-y-1 text-slate-300">
                {steps.slice(0, stepIdx + 1).map((s, idx) => (
                  <div key={idx}>
                    <span className="text-slate-500 mr-1.5">[R{s.round}]</span>
                    {s.caption}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
