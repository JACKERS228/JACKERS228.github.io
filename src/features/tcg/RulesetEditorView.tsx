import React, { useEffect, useState } from 'react';
import { Box, Copy, Layers, Package, Plus, Shield, Trash2 } from 'lucide-react';
import { CollapsibleSection } from '../../components/common/CollapsibleSection';
import { CurrencyIcon } from '../../components/common/CurrencyBadge';
import { IconRefPicker } from '../../components/media/MediaPicker';
import { useGameStore } from '../../store/useGameStore';
import type {
  BattleRuleset,
  BattleVictoryRewards,
  BlockingMode,
  BoardMode,
  CardKind,
  CustomResourceDef,
  IconDisplayMode,
  ResourceResetMode,
  ResourceRewardHook,
  ResourceRewardTrigger,
  WinCondition,
} from '../../types';
import { makeId } from '../../utils/id';

export const RulesetEditorView: React.FC = () => {
  const { activeWorld, upsertRuleset, deleteRuleset } = useGameStore();
  const [selectedId, setSelectedId] = useState('');

  useEffect(() => {
    if (activeWorld && !selectedId && activeWorld.tcg.rulesets.length > 0) {
      setSelectedId(activeWorld.tcg.rulesets[0].id);
    }
  }, [activeWorld, selectedId]);

  if (!activeWorld) return null;
  const { tcg } = activeWorld;
  const current = tcg.rulesets.find((r) => r.id === selectedId) ?? tcg.rulesets[0];

  const handleCreate = () => {
    const created: BattleRuleset = {
      id: makeId('rule'),
      name: 'New Custom Ruleset',
      description: 'Fully customized battle rules.',
      boardMode: 'lane_tcg',
      winCondition: 'player_hp_zero',
      targetKoCount: 4,
      startingPlayerHp: 30,
      resources: [
        {
          id: makeId('res'),
          name: 'Energy',
          color: '#38bdf8',
          icon: { kind: 'lucide', value: 'Zap' },
          startingAmount: 3,
          gainPerTurn: 1,
          maxCap: 10,
          scalingMaxPerTurn: 1,
          resetMode: 'refill_to_max',
        },
      ],
      resourceRewards: [],
      deckMinSize: 5,
      deckMaxSize: 60,
      maxCopiesPerCard: 3,
      startingHandSize: 4,
      drawPerTurn: 1,
      maxHandSize: 8,
      maxBoardUnits: 5,
      summoningSickness: true,
      allowDirectPlayerAttack: true,
      useElementalAdvantage: true,
      allowEvolutionInBattle: true,
      allowPetCards: true,
      allowEquipmentCards: true,
      allowInstantCards: true,
      blockingEnabled: true,
      blockingMode: 'player_only',
      blockingOverflowToPlayer: true,
      victoryRewards: {
        currencies: [{ currencyId: activeWorld.settings.currencies[0]?.id ?? 'cur_gold', amount: 100 }],
        boosterPacks: [],
      },
    };
    upsertRuleset(created);
    setSelectedId(created.id);
  };

  const patch = (p: Partial<BattleRuleset>) => current && upsertRuleset({ ...current, ...p });

  return (
    <div className="flex flex-col xl:flex-row gap-6">
      {/* Left list */}
      <div className="xl:w-60 shrink-0 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-100">Rulesets ({tcg.rulesets.length})</h2>
          <button
            type="button"
            onClick={handleCreate}
            className="px-2.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-xs font-bold text-slate-950 inline-flex items-center gap-1"
          >
            <Plus size={14} /> New
          </button>
        </div>
        <div className="space-y-1.5">
          {tcg.rulesets.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => setSelectedId(r.id)}
              className={`w-full text-left px-3 py-2 rounded-lg border text-xs transition ${
                current?.id === r.id
                  ? 'bg-slate-800 border-amber-400 text-white'
                  : 'bg-slate-900/60 border-slate-800 text-slate-300'
              }`}
            >
              <div className="font-semibold truncate">{r.name}</div>
              <div className="text-[10px] text-slate-400">
                {r.boardMode} • {r.winCondition.replace(/_/g, ' ')}
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Main Editor */}
      {current && (
        <div className="flex-1 bg-[#131826] border border-slate-800 rounded-xl p-5 space-y-5">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <h3 className="text-lg font-bold text-slate-100">{current.name}</h3>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  const cloned = { ...current, id: makeId('rule'), name: `${current.name} (Copy)` };
                  upsertRuleset(cloned);
                  setSelectedId(cloned.id);
                }}
                className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300"
                title="Duplicate Ruleset"
              >
                <Copy size={14} />
              </button>
              <button
                type="button"
                disabled={tcg.rulesets.length <= 1}
                onClick={() => deleteRuleset(current.id)}
                className="p-1.5 rounded-lg bg-rose-950/60 text-rose-300 disabled:opacity-30"
              >
                <Trash2 size={14} />
              </button>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs text-slate-400 block mb-1">Ruleset Name</label>
              <input
                type="text"
                value={current.name}
                onChange={(e) => patch({ name: e.target.value })}
                className="w-full px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-sm"
              />
            </div>
            <div>
              <label className="text-xs text-slate-400 block mb-1">Description</label>
              <input
                type="text"
                value={current.description}
                onChange={(e) => patch({ description: e.target.value })}
                className="w-full px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs"
              />
            </div>
          </div>

          {/* Board Mode & Win Condition */}
          <div className="grid sm:grid-cols-2 gap-4 bg-slate-950/60 border border-slate-800 p-4 rounded-xl">
            <div>
              <label className="text-xs font-semibold text-sky-300 block mb-1.5">Board Style</label>
              <select
                value={current.boardMode}
                onChange={(e) => patch({ boardMode: e.target.value as BoardMode })}
                className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs"
              >
                <option value="lane_tcg">Lane / Field TCG (MTG / Hearthstone style)</option>
                <option value="active_bench">Active + Bench (Pokémon style)</option>
                <option value="party_rpg">Party RPG (Pre-deployed Squad Combat)</option>
              </select>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-semibold text-amber-300 block">Win Condition</label>
              <select
                value={current.winCondition}
                onChange={(e) => patch({ winCondition: e.target.value as WinCondition })}
                className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs"
              >
                <option value="player_hp_zero">Reduce Opponent HP to 0</option>
                <option value="ko_count">Reach Target KO Count</option>
                <option value="eliminate_all_units">Eliminate All Opposing Units</option>
                <option value="resource_threshold">Obtain X Amount of Resource Y (Points Race)</option>
              </select>

              {current.winCondition === 'ko_count' && (
                <label className="flex items-center gap-2 text-xs text-slate-300">
                  Target KOs:
                  <input
                    type="number"
                    min={1}
                    value={current.targetKoCount}
                    onChange={(e) => patch({ targetKoCount: Math.max(1, Number(e.target.value) || 1) })}
                    className="w-20 px-2 py-1 rounded bg-slate-900 border border-slate-700"
                  />
                </label>
              )}

              {current.winCondition === 'resource_threshold' && (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <span className="text-xs text-slate-300">Obtain</span>
                  <input
                    type="number"
                    min={1}
                    value={current.targetResourceAmount ?? 12}
                    onChange={(e) => patch({ targetResourceAmount: Math.max(1, Number(e.target.value) || 1) })}
                    className="w-20 px-2 py-1 rounded bg-slate-900 border border-slate-700 text-xs"
                  />
                  <span className="text-xs text-slate-300">of</span>
                  <select
                    value={current.targetResourceId ?? current.resources[0]?.id ?? ''}
                    onChange={(e) => patch({ targetResourceId: e.target.value })}
                    className="px-2 py-1 rounded bg-slate-900 border border-slate-700 text-xs"
                  >
                    {current.resources.map((r) => (
                      <option key={r.id} value={r.id}>{r.name}</option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          </div>

          {/* Custom Resources (collapsible, collapsed by default) */}
          <CollapsibleSection
            title={`Custom Resources (${current.resources.length})`}
            subtitle="Define any resources (Mana, Stamina, Points) used to pay costs or track victory points."
            headerRight={
              <button
                type="button"
                onClick={() => {
                  const res: CustomResourceDef = {
                    id: makeId('res'),
                    name: 'Points',
                    color: '#fbbf24',
                    icon: { kind: 'lucide', value: 'Trophy' },
                    startingAmount: 0,
                    gainPerTurn: 1,
                    maxCap: 99,
                    scalingMaxPerTurn: 0,
                    resetMode: 'add_carryover',
                  };
                  patch({ resources: [...current.resources, res] });
                }}
                className="px-3 py-1 rounded-lg bg-sky-500/20 border border-sky-500/40 text-xs text-sky-200 inline-flex items-center gap-1"
              >
                <Plus size={13} /> Add Resource
              </button>
            }
          >
            <div className="space-y-3">
              {current.resources.map((res, idx) => {
                const updateRes = (partial: Partial<CustomResourceDef>) =>
                  patch({
                    resources: current.resources.map((r, i) => (i === idx ? { ...r, ...partial } : r)),
                  });
                return (
                  <div key={res.id} className="p-3 rounded-lg bg-slate-900/80 border border-slate-800 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="color"
                        title="Resource Base Color"
                        value={res.color}
                        onChange={(e) => updateRes({ color: e.target.value })}
                        className="w-7 h-7 rounded bg-transparent cursor-pointer"
                      />
                      <label className="inline-flex items-center gap-1 text-[10px] text-slate-400">
                        Icon
                        <input
                          type="color"
                          value={res.iconColor || res.color}
                          onChange={(e) => updateRes({ iconColor: e.target.value })}
                          className="w-6 h-6 rounded bg-transparent cursor-pointer"
                        />
                      </label>
                      <label className="inline-flex items-center gap-1 text-[10px] text-slate-400">
                        Label
                        <input
                          type="color"
                          value={res.labelColor || res.color}
                          onChange={(e) => updateRes({ labelColor: e.target.value })}
                          className="w-6 h-6 rounded bg-transparent cursor-pointer"
                        />
                      </label>
                      <input
                        type="text"
                        value={res.name}
                        onChange={(e) => updateRes({ name: e.target.value })}
                        className="w-36 px-2 py-1 rounded bg-slate-950 border border-slate-700 text-xs font-semibold"
                      />
                      <select
                        value={res.resetMode}
                        onChange={(e) => updateRes({ resetMode: e.target.value as ResourceResetMode })}
                        className="px-2 py-1 rounded bg-slate-950 border border-slate-700 text-xs"
                      >
                        <option value="refill_to_max">Refill to Max each turn</option>
                        <option value="add_carryover">Add + Carryover between turns</option>
                        <option value="reset_to_start">Reset to Starting Amount each turn</option>
                      </select>
                      <IconRefPicker
                        worldId={activeWorld.id}
                        label=""
                        value={res.icon}
                        color={res.iconColor ?? res.color}
                        onChange={(icon) => updateRes({ icon })}
                      />
                      <select
                        value={res.iconDisplayMode ?? 'both'}
                        onChange={(e) => updateRes({ iconDisplayMode: e.target.value as IconDisplayMode })}
                        title="Choose whether to show Icon + Label, Icon Only, or Label Only"
                        className="px-2 py-1 rounded bg-slate-950 border border-slate-700 text-xs text-slate-200"
                      >
                        <option value="both">Icon + Label</option>
                        <option value="icon_only">Icon Only</option>
                        <option value="label_only">Label Only</option>
                      </select>
                      <button
                        type="button"
                        disabled={current.resources.length <= 1}
                        onClick={() =>
                          patch({ resources: current.resources.filter((_, i) => i !== idx) })
                        }
                        className="ml-auto p-1 text-rose-400 disabled:opacity-30"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                      <label className="flex items-center justify-between bg-slate-950 px-2 py-1 rounded border border-slate-800">
                        <span className="text-slate-400">Start</span>
                        <input
                          type="number"
                          min={0}
                          value={res.startingAmount}
                          onChange={(e) => updateRes({ startingAmount: Number(e.target.value) || 0 })}
                          className="w-12 bg-transparent text-right"
                        />
                      </label>
                      <label className="flex items-center justify-between bg-slate-950 px-2 py-1 rounded border border-slate-800">
                        <span className="text-slate-400">+Turn</span>
                        <input
                          type="number"
                          min={0}
                          value={res.gainPerTurn}
                          onChange={(e) => updateRes({ gainPerTurn: Number(e.target.value) || 0 })}
                          className="w-12 bg-transparent text-right"
                        />
                      </label>
                      <label className="flex items-center justify-between bg-slate-950 px-2 py-1 rounded border border-slate-800">
                        <span className="text-slate-400">+Max/Turn</span>
                        <input
                          type="number"
                          min={0}
                          value={res.scalingMaxPerTurn}
                          onChange={(e) => updateRes({ scalingMaxPerTurn: Number(e.target.value) || 0 })}
                          className="w-12 bg-transparent text-right"
                        />
                      </label>
                      <label className="flex items-center justify-between bg-slate-950 px-2 py-1 rounded border border-slate-800">
                        <span className="text-slate-400">Cap</span>
                        <input
                          type="number"
                          min={1}
                          value={res.maxCap}
                          onChange={(e) => updateRes({ maxCap: Math.max(1, Number(e.target.value) || 1) })}
                          className="w-12 bg-transparent text-right"
                        />
                      </label>
                    </div>
                  </div>
                );
              })}
            </div>
          </CollapsibleSection>

          {/* Resource Reward Hooks */}
          <CollapsibleSection
            title={`Automatic Resource / Point Rewards (${current.resourceRewards.length})`}
            subtitle="Optionally grant resources or Victory Points on KOs, direct hits, card plays, or turn starts."
            headerRight={
              <button
                type="button"
                onClick={() => {
                  const hook: ResourceRewardHook = {
                    id: makeId('rh'),
                    trigger: 'on_ko',
                    resourceId: current.resources[0]?.id ?? '',
                    amount: 2,
                  };
                  patch({ resourceRewards: [...current.resourceRewards, hook] });
                }}
                className="px-2.5 py-1 rounded bg-amber-500/20 border border-amber-500/40 text-xs text-amber-200 inline-flex items-center gap-1"
              >
                <Plus size={12} /> Add Reward Hook
              </button>
            }
          >
            {current.resourceRewards.map((h, idx) => (
              <div key={h.id} className="flex flex-wrap items-center gap-2 bg-slate-900 p-2 rounded border border-slate-800 text-xs">
                <select
                  value={h.trigger}
                  onChange={(e) =>
                    patch({
                      resourceRewards: current.resourceRewards.map((x, i) =>
                        i === idx ? { ...x, trigger: e.target.value as ResourceRewardTrigger } : x
                      ),
                    })
                  }
                  className="px-2 py-1 rounded bg-slate-950 border border-slate-700"
                >
                  <option value="on_ko">On Enemy Unit KO</option>
                  <option value="on_direct_attack">On Direct Player Attack</option>
                  <option value="on_card_play">On Playing Any Card</option>
                  <option value="on_turn_start">On Turn Start</option>
                </select>
                <span>grant +</span>
                <input
                  type="number"
                  value={h.amount}
                  onChange={(e) =>
                    patch({
                      resourceRewards: current.resourceRewards.map((x, i) =>
                        i === idx ? { ...x, amount: Number(e.target.value) || 0 } : x
                      ),
                    })
                  }
                  className="w-16 px-2 py-1 rounded bg-slate-950 border border-slate-700"
                />
                <select
                  value={h.resourceId}
                  onChange={(e) =>
                    patch({
                      resourceRewards: current.resourceRewards.map((x, i) =>
                        i === idx ? { ...x, resourceId: e.target.value } : x
                      ),
                    })
                  }
                  className="px-2 py-1 rounded bg-slate-950 border border-slate-700"
                >
                  {current.resources.map((r) => (
                    <option key={r.id} value={r.id}>{r.name}</option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() =>
                    patch({ resourceRewards: current.resourceRewards.filter((_, i) => i !== idx) })
                  }
                  className="ml-auto text-rose-400"
                >
                  <Trash2 size={13} />
                </button>
              </div>
            ))}
          </CollapsibleSection>

          {/* TCG Battle Victory Rewards */}
          {(() => {
            const vr: BattleVictoryRewards = {
              currencies: current.victoryRewards?.currencies ?? [],
              boosterPacks: current.victoryRewards?.boosterPacks ?? [],
              boxSets: current.victoryRewards?.boxSets ?? [],
              cards: current.victoryRewards?.cards ?? [],
            };
            const patchRewards = (next: Partial<BattleVictoryRewards>) =>
              patch({ victoryRewards: { ...vr, ...next } });
            const getEntitiesForKind = (kind: CardKind) =>
              kind === 'pet'
                ? activeWorld.studio.pets
                : kind === 'equipment'
                  ? activeWorld.studio.equipment
                  : kind === 'instant'
                    ? (activeWorld.studio.instants ?? [])
                    : activeWorld.studio.cards;
            const getVariationOptions = () =>
              activeWorld.settings.variations.map((v) => ({
                id: v.id,
                name: v.name,
              }));

            return (
              <CollapsibleSection
                title="Victory Rewards"
                icon={<CurrencyIcon currency={activeWorld.settings.currencies[0]} size={13} />}
                subtitle="Winners earn currencies plus chance-based Booster Packs, Box Sets, and Specific Cards."
              >
                <div className="grid md:grid-cols-2 gap-3 text-xs">
                  {/* Currencies */}
                  <div className="rounded-lg bg-slate-900/70 border border-slate-800 p-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-amber-200 inline-flex items-center gap-1">
                        <CurrencyIcon currency={activeWorld.settings.currencies[0]} size={12} /> Currencies
                      </span>
                      <button
                        type="button"
                        disabled={activeWorld.settings.currencies.length === 0}
                        onClick={() =>
                          patchRewards({
                            currencies: [
                              ...vr.currencies,
                              { currencyId: activeWorld.settings.currencies[0].id, amount: 100 },
                            ],
                          })
                        }
                        className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-200 text-[11px] inline-flex items-center gap-1"
                      >
                        <Plus size={11} /> Add
                      </button>
                    </div>
                    {vr.currencies.map((cr, idx) => {
                      const cur = activeWorld.settings.currencies.find((c) => c.id === cr.currencyId);
                      return (
                        <div key={idx} className="grid grid-cols-12 gap-1.5 items-center">
                          <div className="col-span-6 flex items-center gap-1">
                            <CurrencyIcon currency={cur} size={12} className="shrink-0" />
                            <select
                              value={cr.currencyId}
                              onChange={(e) =>
                                patchRewards({
                                  currencies: vr.currencies.map((x, i) =>
                                    i === idx ? { ...x, currencyId: e.target.value } : x
                                  ),
                                })
                              }
                              className="w-full px-2 py-1 rounded bg-slate-950 border border-slate-700"
                            >
                              {activeWorld.settings.currencies.map((c) => (
                                <option key={c.id} value={c.id}>{c.name}</option>
                              ))}
                            </select>
                          </div>
                          <input
                            type="number"
                            min={1}
                            value={cr.amount}
                            onChange={(e) =>
                              patchRewards({
                                currencies: vr.currencies.map((x, i) =>
                                  i === idx ? { ...x, amount: Math.max(1, Number(e.target.value) || 0) } : x
                                ),
                              })
                            }
                            className="col-span-4 px-2 py-1 rounded bg-slate-950 border border-slate-700"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              patchRewards({
                                currencies: vr.currencies.filter((_, i) => i !== idx),
                              })
                            }
                            className="col-span-2 text-rose-400 flex justify-center"
                          >
                            <Trash2 size={12} />
                          </button>
                        </div>
                      );
                    })}
                  </div>

                  {/* Booster Packs */}
                  <div className="rounded-lg bg-slate-900/70 border border-slate-800 p-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-purple-200 inline-flex items-center gap-1">
                        <Package size={12} /> Booster Packs
                      </span>
                      <button
                        type="button"
                        disabled={tcg.boosterPacks.length === 0}
                        onClick={() =>
                          patchRewards({
                            boosterPacks: [
                              ...vr.boosterPacks,
                              { packId: tcg.boosterPacks[0].id, quantity: 1, chancePct: 50 },
                            ],
                          })
                        }
                        className="px-2 py-0.5 rounded bg-purple-500/20 text-purple-200 text-[11px] inline-flex items-center gap-1"
                      >
                        <Plus size={11} /> Add
                      </button>
                    </div>
                    {vr.boosterPacks.map((bp, idx) => (
                      <div key={idx} className="grid grid-cols-12 gap-1.5 items-center">
                        <select
                          value={bp.packId}
                          onChange={(e) =>
                            patchRewards({
                              boosterPacks: vr.boosterPacks.map((x, i) =>
                                i === idx ? { ...x, packId: e.target.value } : x
                              ),
                            })
                          }
                          className="col-span-5 px-2 py-1 rounded bg-slate-950 border border-slate-700"
                        >
                          {tcg.boosterPacks.map((p) => (
                            <option key={p.id} value={p.id}>{p.name}</option>
                          ))}
                        </select>
                        <input
                          type="number"
                          min={1}
                          value={bp.quantity}
                          onChange={(e) =>
                            patchRewards({
                              boosterPacks: vr.boosterPacks.map((x, i) =>
                                i === idx ? { ...x, quantity: Math.max(1, Number(e.target.value) || 1) } : x
                              ),
                            })
                          }
                          className="col-span-2 px-1.5 py-1 rounded bg-slate-950 border border-slate-700"
                          title="Qty"
                        />
                        <div className="col-span-3 flex items-center gap-0.5">
                          <input
                            type="number"
                            min={1}
                            max={100}
                            value={bp.chancePct}
                            onChange={(e) =>
                              patchRewards({
                                boosterPacks: vr.boosterPacks.map((x, i) =>
                                  i === idx
                                    ? { ...x, chancePct: Math.max(1, Math.min(100, Number(e.target.value) || 1)) }
                                    : x
                                ),
                              })
                            }
                            className="w-full px-1.5 py-1 rounded bg-slate-950 border border-slate-700"
                          />
                          <span className="text-[10px] text-slate-400">%</span>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            patchRewards({
                              boosterPacks: vr.boosterPacks.filter((_, i) => i !== idx),
                            })
                          }
                          className="col-span-2 text-rose-400 flex justify-center"
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    ))}
                  </div>

                  {/* Box Sets */}
                  <div className="rounded-lg bg-slate-900/70 border border-slate-800 p-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-indigo-200 inline-flex items-center gap-1">
                        <Box size={12} /> Box Sets
                      </span>
                      <button
                        type="button"
                        disabled={tcg.boxSets.length === 0}
                        onClick={() =>
                          patchRewards({
                            boxSets: [
                              ...(vr.boxSets ?? []),
                              { boxId: tcg.boxSets[0].id, quantity: 1, chancePct: 20 },
                            ],
                          })
                        }
                        className="px-2 py-0.5 rounded bg-indigo-500/20 text-indigo-200 text-[11px] inline-flex items-center gap-1 disabled:opacity-40"
                      >
                        <Plus size={11} /> Add
                      </button>
                    </div>
                    {(vr.boxSets ?? []).map((bx, idx) => (
                      <div key={idx} className="grid grid-cols-12 gap-1.5 items-center">
                        <select
                          value={bx.boxId}
                          onChange={(e) =>
                            patchRewards({
                              boxSets: (vr.boxSets ?? []).map((x, i) =>
                                i === idx ? { ...x, boxId: e.target.value } : x
                              ),
                            })
                          }
                          className="col-span-5 px-2 py-1 rounded bg-slate-950 border border-slate-700"
                        >
                          {tcg.boxSets.map((b) => (
                            <option key={b.id} value={b.id}>{b.name}</option>
                          ))}
                        </select>
                        <input
                          type="number"
                          min={1}
                          value={bx.quantity}
                          onChange={(e) =>
                            patchRewards({
                              boxSets: (vr.boxSets ?? []).map((x, i) =>
                                i === idx ? { ...x, quantity: Math.max(1, Number(e.target.value) || 1) } : x
                              ),
                            })
                          }
                          className="col-span-2 px-1.5 py-1 rounded bg-slate-950 border border-slate-700"
                          title="Qty"
                        />
                        <div className="col-span-3 flex items-center gap-0.5">
                          <input
                            type="number"
                            min={1}
                            max={100}
                            value={bx.chancePct}
                            onChange={(e) =>
                              patchRewards({
                                boxSets: (vr.boxSets ?? []).map((x, i) =>
                                  i === idx
                                    ? { ...x, chancePct: Math.max(1, Math.min(100, Number(e.target.value) || 1)) }
                                    : x
                                ),
                              })
                            }
                            className="w-full px-1.5 py-1 rounded bg-slate-950 border border-slate-700"
                          />
                          <span className="text-[10px] text-slate-400">%</span>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            patchRewards({
                              boxSets: (vr.boxSets ?? []).filter((_, i) => i !== idx),
                            })
                          }
                          className="col-span-2 text-rose-400 flex justify-center"
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    ))}
                  </div>

                  {/* Specific Cards */}
                  <div className="rounded-lg bg-slate-900/70 border border-slate-800 p-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-cyan-200 inline-flex items-center gap-1">
                        <Layers size={12} /> Specific Cards
                      </span>
                      <button
                        type="button"
                        disabled={
                          activeWorld.studio.cards.length === 0 &&
                          activeWorld.studio.pets.length === 0 &&
                          activeWorld.studio.equipment.length === 0
                        }
                        onClick={() => {
                          const defaultKind: CardKind =
                            activeWorld.studio.cards.length > 0
                              ? 'character'
                              : activeWorld.studio.pets.length > 0
                                ? 'pet'
                                : 'equipment';
                          const first = getEntitiesForKind(defaultKind)[0];
                          const firstVar = activeWorld.settings.variations[0]?.id ?? 'var_standard';
                          patchRewards({
                            cards: [
                              ...(vr.cards ?? []),
                              {
                                cardKind: defaultKind,
                                entityId: first?.id ?? '',
                                variationId: firstVar,
                                quantity: 1,
                                chancePct: 40,
                              },
                            ],
                          });
                        }}
                        className="px-2 py-0.5 rounded bg-cyan-500/20 text-cyan-200 text-[11px] inline-flex items-center gap-1 disabled:opacity-40"
                      >
                        <Plus size={11} /> Add
                      </button>
                    </div>
                    {(vr.cards ?? []).map((cr, idx) => {
                      const entities = getEntitiesForKind(cr.cardKind);
                      const vars = getVariationOptions();
                      return (
                        <div key={idx} className="grid grid-cols-12 gap-1 items-center">
                          <select
                            value={cr.cardKind}
                            onChange={(e) => {
                              const nextKind = e.target.value as CardKind;
                              const nextEnt = getEntitiesForKind(nextKind)[0];
                              const nextVar = activeWorld.settings.variations[0]?.id ?? cr.variationId;
                              patchRewards({
                                cards: (vr.cards ?? []).map((x, i) =>
                                  i === idx
                                    ? { ...x, cardKind: nextKind, entityId: nextEnt?.id ?? '', variationId: nextVar }
                                    : x
                                ),
                              });
                            }}
                            className="col-span-2 px-1 py-1 rounded bg-slate-950 border border-slate-700 text-[10px]"
                          >
                            <option value="character">Card</option>
                            <option value="pet">Comp.</option>
                            <option value="equipment">Gear</option>
                            <option value="instant">Instant</option>
                          </select>
                          <select
                            value={cr.entityId}
                            onChange={(e) => {
                              const nextId = e.target.value;
                              const nextVars = getVariationOptions();
                              patchRewards({
                                cards: (vr.cards ?? []).map((x, i) =>
                                  i === idx
                                    ? { ...x, entityId: nextId, variationId: nextVars[0]?.id ?? x.variationId }
                                    : x
                                ),
                              });
                            }}
                            className="col-span-4 px-1.5 py-1 rounded bg-slate-950 border border-slate-700"
                          >
                            {entities.map((ent) => (
                              <option key={ent.id} value={ent.id}>{ent.name}</option>
                            ))}
                          </select>
                          <select
                            value={cr.variationId}
                            onChange={(e) =>
                              patchRewards({
                                cards: (vr.cards ?? []).map((x, i) =>
                                  i === idx ? { ...x, variationId: e.target.value } : x
                                ),
                              })
                            }
                            className="col-span-2 px-1 py-1 rounded bg-slate-950 border border-slate-700 text-[10px]"
                          >
                            {vars.map((v) => (
                              <option key={v.id} value={v.id}>{v.name}</option>
                            ))}
                          </select>
                          <input
                            type="number"
                            min={1}
                            value={cr.quantity}
                            onChange={(e) =>
                              patchRewards({
                                cards: (vr.cards ?? []).map((x, i) =>
                                  i === idx ? { ...x, quantity: Math.max(1, Number(e.target.value) || 1) } : x
                                ),
                              })
                            }
                            className="col-span-1 px-1 py-1 rounded bg-slate-950 border border-slate-700"
                            title="Qty"
                          />
                          <div className="col-span-2 flex items-center gap-0.5">
                            <input
                              type="number"
                              min={1}
                              max={100}
                              value={cr.chancePct}
                              onChange={(e) =>
                                patchRewards({
                                  cards: (vr.cards ?? []).map((x, i) =>
                                    i === idx
                                      ? { ...x, chancePct: Math.max(1, Math.min(100, Number(e.target.value) || 1)) }
                                      : x
                                  ),
                                })
                              }
                              className="w-full px-1 py-1 rounded bg-slate-950 border border-slate-700"
                            />
                            <span className="text-[10px] text-slate-400">%</span>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              patchRewards({ cards: (vr.cards ?? []).filter((_, i) => i !== idx) })
                            }
                            className="col-span-1 text-rose-400 flex justify-center"
                          >
                            <Trash2 size={12} />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </CollapsibleSection>
            );
          })()}

          {/* Blocking Mechanics (toggleable across all rulesets) */}
          <CollapsibleSection
            title="Blocking Mechanics"
            icon={<Shield size={14} className="text-sky-400" />}
            subtitle="Configure how defending cards intercept attacks and whether overflow damage hits the player."
            badge={
              <span className="px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-300 text-[10px] font-bold">
                {current.blockingEnabled !== false
                  ? (current.blockingMode ?? 'player_only').replace(/_/g, ' ')
                  : 'Off'}
              </span>
            }
          >
            <div className="grid sm:grid-cols-2 gap-3 text-xs">
              <label className="flex items-center gap-2 p-2.5 rounded-lg bg-slate-900/70 border border-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={current.blockingEnabled !== false}
                  onChange={(e) => patch({ blockingEnabled: e.target.checked })}
                />
                <span className="font-semibold text-slate-200">Enable Blocking Mechanic</span>
              </label>

              <label className="flex items-center gap-2 p-2.5 rounded-lg bg-slate-900/70 border border-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  disabled={current.blockingEnabled === false}
                  checked={current.blockingOverflowToPlayer !== false}
                  onChange={(e) => patch({ blockingOverflowToPlayer: e.target.checked })}
                />
                <span className="text-slate-200">Overflow Damage Hits Defending Player (Trample)</span>
              </label>
            </div>

            {current.blockingEnabled !== false && (
              <div className="space-y-1 text-xs">
                <label className="text-[11px] text-slate-400 block">Blocking Mode</label>
                <select
                  value={current.blockingMode ?? 'player_only'}
                  onChange={(e) => patch({ blockingMode: e.target.value as BlockingMode })}
                  className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs"
                >
                  <option value="player_only">
                    Player Chooses Blockers (Default) — Defender chooses a card to absorb incoming direct attacks
                  </option>
                  <option value="no_cards_only">
                    No Cards Only — Direct attacks on player/opponent only allowed when no defending units/tokens remain
                  </option>
                  <option value="designated">
                    Designated Blockers — Mark units on your turn to intercept incoming attacks on the opponent&apos;s next turn
                  </option>
                </select>
              </div>
            )}
          </CollapsibleSection>

          {/* Numeric Limits & Combat Toggles */}
          <CollapsibleSection
            title="Deck Limits, Hand Sizes & Combat Toggles"
            subtitle="Configure starting HP, deck/hand/board limits, and card type permissions"
          >
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            {[
              { label: 'Starting HP', key: 'startingPlayerHp' as const },
              { label: 'Starting Hand', key: 'startingHandSize' as const },
              { label: 'Draw / Turn', key: 'drawPerTurn' as const },
              { label: 'Max Hand', key: 'maxHandSize' as const },
              { label: 'Max Board Units', key: 'maxBoardUnits' as const },
              { label: 'Min Deck Size', key: 'deckMinSize' as const },
              { label: 'Max Deck Size', key: 'deckMaxSize' as const },
              { label: 'Max Copies / Card', key: 'maxCopiesPerCard' as const },
            ].map((field) => (
              <label key={field.key} className="p-2.5 rounded-lg bg-slate-950/80 border border-slate-800 space-y-1">
                <span className="text-slate-400 block">{field.label}</span>
                <input
                  type="number"
                  min={0}
                  value={current[field.key]}
                  onChange={(e) => patch({ [field.key]: Math.max(0, Number(e.target.value) || 0) })}
                  className="w-full px-2 py-1 rounded bg-slate-900 border border-slate-700 font-bold"
                />
              </label>
            ))}
            {current.boardMode === 'party_rpg' && (
              <label className="p-2.5 rounded-lg bg-emerald-950/35 border border-emerald-500/40 space-y-1">
                <span className="text-emerald-300 font-semibold block">
                  Starting Party Size
                </span>
                <input
                  type="number"
                  min={1}
                  max={current.maxBoardUnits}
                  value={current.partyStartingSize ?? 3}
                  onChange={(e) =>
                    patch({
                      partyStartingSize: Math.max(
                        1,
                        Math.min(current.maxBoardUnits, Number(e.target.value) || 1)
                      ),
                    })
                  }
                  className="w-full px-2 py-1 rounded bg-slate-900 border border-slate-700 font-bold text-emerald-200"
                />
              </label>
            )}
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
            {[
              { key: 'summoningSickness' as const, label: 'Summoning Sickness (wait 1 turn to attack)' },
              { key: 'allowDirectPlayerAttack' as const, label: 'Allow Direct Attacks on Opponent HP' },
              { key: 'useElementalAdvantage' as const, label: 'Use Elemental Advantage Multipliers' },
              { key: 'allowEvolutionInBattle' as const, label: 'Allow In-Battle Evolutions' },
              { key: 'allowPetCards' as const, label: 'Allow Companion Cards' },
              { key: 'allowEquipmentCards' as const, label: 'Allow Equipment Cards' },
              { key: 'allowInstantCards' as const, label: 'Allow Instant Cards (Spells & Traps)' },
            ].map((tog) => (
              <label key={tog.key} className="flex items-center gap-2 p-2.5 rounded-lg bg-slate-950/60 border border-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={tog.key === 'allowInstantCards' ? current.allowInstantCards !== false : Boolean(current[tog.key])}
                  onChange={(e) => patch({ [tog.key]: e.target.checked })}
                />
                <span>{tog.label}</span>
              </label>
            ))}
          </div>
          </CollapsibleSection>
        </div>
      )}
    </div>
  );
};
