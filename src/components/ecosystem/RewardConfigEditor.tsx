import React from 'react';
import { Box, Gift, Layers, Package, PawPrint, Plus, Shield, Swords, Trash2 } from 'lucide-react';
import type { CardKind, EcosystemRewardConfig, WorldData } from '../../types';
import { CurrencyIcon } from '../common/CurrencyBadge';
import { InfoTooltip } from '../common/InfoTooltip';

interface RewardConfigEditorProps {
  world: WorldData;
  value?: EcosystemRewardConfig;
  onChange: (next: EcosystemRewardConfig) => void;
  title?: string;
  hideGrantTo?: boolean;
}

export const DEFAULT_ECOSYSTEM_REWARD_CONFIG: EcosystemRewardConfig = {
  enabled: true,
  grantTo: 'winners_only',
  statBoosts: [],
  equipmentRewards: [],
  petRewards: [],
  currencyRewards: [],
  boosterPackRewards: [],
  boxSetRewards: [],
  cardRewards: [],
};

export const RewardConfigEditor: React.FC<RewardConfigEditorProps> = ({
  world,
  value,
  onChange,
  title = 'Rewards',
  hideGrantTo = false,
}) => {
  const cfg: EcosystemRewardConfig = {
    ...DEFAULT_ECOSYSTEM_REWARD_CONFIG,
    ...(value ?? {}),
  };
  const { settings, studio, tcg } = world;
  const boxSetRewards = cfg.boxSetRewards ?? [];
  const cardRewards = cfg.cardRewards ?? [];

  const getEntitiesForKind = (kind: CardKind) =>
    kind === 'pet' ? studio.pets : kind === 'equipment' ? studio.equipment : studio.cards;

  const getVariationOptions = () =>
    settings.variations.map((v) => ({
      id: v.id,
      name: v.name,
    }));

  const update = (patch: Partial<EcosystemRewardConfig>) => onChange({ ...cfg, ...patch });

  return (
    <div className="rounded-xl bg-slate-950/70 border border-slate-800 p-3.5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Gift size={14} className="text-amber-400" />
          <span className="text-xs font-bold text-slate-100">{title}</span>
          <InfoTooltip text="Stat boosts, equipment, and companions go to fighters. Currencies, packs, box sets, and cards drop to your TCG Profile when a Champion fights." />
        </div>
        <div className="flex items-center gap-3">
          {!hideGrantTo && (
            <select
              value={cfg.grantTo}
              title="Who receives Life Mode rewards"
              onChange={(e) => update({ grantTo: e.target.value as 'winners_only' | 'all_survivors' })}
              className="px-2 py-1 rounded bg-slate-900 border border-slate-700 text-[11px]"
            >
              <option value="winners_only">Winners Only</option>
              <option value="all_survivors">All Survivors</option>
            </select>
          )}
          <label className="flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={cfg.enabled}
              onChange={(e) => update({ enabled: e.target.checked })}
            />
            Enabled
          </label>
        </div>
      </div>

      {cfg.enabled && (
        <div className="space-y-2.5 text-[11px]">
          <p className="text-[10px] text-slate-400">
            Fighter drops apply to Life Mode units. Currencies, Packs, Box Sets, and Cards go to the Player Profile when a Champion participates.
          </p>

          {/* Stat Boosts */}
          <div className="rounded-lg bg-slate-900/70 border border-slate-800 p-2 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-sky-300 inline-flex items-center gap-1">
                <Swords size={12} /> Stat Boosts
              </span>
              <button
                type="button"
                disabled={settings.stats.length === 0}
                onClick={() =>
                  update({
                    statBoosts: [
                      ...cfg.statBoosts,
                      { statId: settings.stats[0].id, amount: 3, chancePct: 100 },
                    ],
                  })
                }
                className="px-2 py-0.5 rounded bg-sky-500/20 hover:bg-sky-500/30 text-sky-200 inline-flex items-center gap-1 disabled:opacity-40"
              >
                <Plus size={11} /> Add Stat
              </button>
            </div>
            {cfg.statBoosts.map((sb, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-1.5 items-center">
                <select
                  value={sb.statId}
                  onChange={(e) =>
                    update({
                      statBoosts: cfg.statBoosts.map((x, i) => (i === idx ? { ...x, statId: e.target.value } : x)),
                    })
                  }
                  className="col-span-5 px-2 py-1 rounded bg-slate-950 border border-slate-700"
                >
                  {settings.stats.map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.name} ({st.shortLabel})
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  value={sb.amount}
                  onChange={(e) =>
                    update({
                      statBoosts: cfg.statBoosts.map((x, i) =>
                        i === idx ? { ...x, amount: Number(e.target.value) } : x
                      ),
                    })
                  }
                  className="col-span-3 px-2 py-1 rounded bg-slate-950 border border-slate-700"
                  title="Stat boost amount"
                />
                <div className="col-span-3 flex items-center gap-1">
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={sb.chancePct}
                    onChange={(e) =>
                      update({
                        statBoosts: cfg.statBoosts.map((x, i) =>
                          i === idx ? { ...x, chancePct: Math.max(1, Math.min(100, Number(e.target.value))) } : x
                        ),
                      })
                    }
                    className="w-full px-2 py-1 rounded bg-slate-950 border border-slate-700"
                  />
                  <span className="text-slate-500">%</span>
                </div>
                <button
                  type="button"
                  onClick={() => update({ statBoosts: cfg.statBoosts.filter((_, i) => i !== idx) })}
                  className="col-span-1 text-rose-400 hover:text-rose-300 flex justify-center"
                >
                  <Trash2 size={12} />
                </button>
              </div>
            ))}
          </div>

          {/* Equipment Drops */}
          <div className="rounded-lg bg-slate-900/70 border border-slate-800 p-2 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-amber-300 inline-flex items-center gap-1">
                <Shield size={12} /> Equipment Drops
              </span>
              <button
                type="button"
                disabled={studio.equipment.length === 0}
                onClick={() =>
                  update({
                    equipmentRewards: [
                      ...cfg.equipmentRewards,
                      { equipmentDefId: studio.equipment[0].id, chancePct: 50 },
                    ],
                  })
                }
                className="px-2 py-0.5 rounded bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 inline-flex items-center gap-1 disabled:opacity-40"
              >
                <Plus size={11} /> Add Gear
              </button>
            </div>
            {cfg.equipmentRewards.map((eq, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-1.5 items-center">
                <select
                  value={eq.equipmentDefId}
                  onChange={(e) =>
                    update({
                      equipmentRewards: cfg.equipmentRewards.map((x, i) =>
                        i === idx ? { ...x, equipmentDefId: e.target.value } : x
                      ),
                    })
                  }
                  className="col-span-8 px-2 py-1 rounded bg-slate-950 border border-slate-700"
                >
                  {studio.equipment.map((e) => (
                    <option key={e.id} value={e.id}>{e.name}</option>
                  ))}
                </select>
                <div className="col-span-3 flex items-center gap-1">
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={eq.chancePct}
                    onChange={(e) =>
                      update({
                        equipmentRewards: cfg.equipmentRewards.map((x, i) =>
                          i === idx ? { ...x, chancePct: Math.max(1, Math.min(100, Number(e.target.value))) } : x
                        ),
                      })
                    }
                    className="w-full px-2 py-1 rounded bg-slate-950 border border-slate-700"
                  />
                  <span className="text-slate-500">%</span>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    update({ equipmentRewards: cfg.equipmentRewards.filter((_, i) => i !== idx) })
                  }
                  className="col-span-1 text-rose-400 hover:text-rose-300 flex justify-center"
                >
                  <Trash2 size={12} />
                </button>
              </div>
            ))}
          </div>

          {/* Pet Drops */}
          <div className="rounded-lg bg-slate-900/70 border border-slate-800 p-2 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-emerald-300 inline-flex items-center gap-1">
                <PawPrint size={12} /> Companions
              </span>
              <button
                type="button"
                disabled={studio.pets.length === 0}
                onClick={() =>
                  update({
                    petRewards: [...cfg.petRewards, { petDefId: studio.pets[0].id, chancePct: 35 }],
                  })
                }
                className="px-2 py-0.5 rounded bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-200 inline-flex items-center gap-1 disabled:opacity-40"
              >
                <Plus size={11} /> Add Companion
              </button>
            </div>
            {cfg.petRewards.map((pt, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-1.5 items-center">
                <select
                  value={pt.petDefId}
                  onChange={(e) =>
                    update({
                      petRewards: cfg.petRewards.map((x, i) =>
                        i === idx ? { ...x, petDefId: e.target.value } : x
                      ),
                    })
                  }
                  className="col-span-8 px-2 py-1 rounded bg-slate-950 border border-slate-700"
                >
                  {studio.pets.map((p) => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
                <div className="col-span-3 flex items-center gap-1">
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={pt.chancePct}
                    onChange={(e) =>
                      update({
                        petRewards: cfg.petRewards.map((x, i) =>
                          i === idx ? { ...x, chancePct: Math.max(1, Math.min(100, Number(e.target.value))) } : x
                        ),
                      })
                    }
                    className="w-full px-2 py-1 rounded bg-slate-950 border border-slate-700"
                  />
                  <span className="text-slate-500">%</span>
                </div>
                <button
                  type="button"
                  onClick={() => update({ petRewards: cfg.petRewards.filter((_, i) => i !== idx) })}
                  className="col-span-1 text-rose-400 hover:text-rose-300 flex justify-center"
                >
                  <Trash2 size={12} />
                </button>
              </div>
            ))}
          </div>

          {/* Champion Currency Rewards */}
          <div className="rounded-lg bg-slate-900/70 border border-amber-500/30 p-2 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-amber-300 inline-flex items-center gap-1">
                <CurrencyIcon currency={settings.currencies[0]} size={12} /> Champion Currencies
                <InfoTooltip text="Awarded to the Champion owner's TCG Profile balance." />
              </span>
              <button
                type="button"
                disabled={settings.currencies.length === 0}
                onClick={() =>
                  update({
                    currencyRewards: [
                      ...cfg.currencyRewards,
                      { currencyId: settings.currencies[0].id, amount: 75, chancePct: 100 },
                    ],
                  })
                }
                className="px-2 py-0.5 rounded bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 inline-flex items-center gap-1 disabled:opacity-40"
              >
                <Plus size={11} /> Add
              </button>
            </div>
            {cfg.currencyRewards.map((cr, idx) => {
              const cur = settings.currencies.find((c) => c.id === cr.currencyId);
              return (
              <div key={idx} className="grid grid-cols-12 gap-1.5 items-center">
                <div className="col-span-5 flex items-center gap-1">
                  <CurrencyIcon currency={cur} size={12} className="shrink-0" />
                  <select
                    value={cr.currencyId}
                    onChange={(e) =>
                      update({
                        currencyRewards: cfg.currencyRewards.map((x, i) =>
                          i === idx ? { ...x, currencyId: e.target.value } : x
                        ),
                      })
                    }
                    className="w-full px-2 py-1 rounded bg-slate-950 border border-slate-700"
                  >
                    {settings.currencies.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </div>
                <input
                  type="number"
                  min={1}
                  value={cr.amount}
                  onChange={(e) =>
                    update({
                      currencyRewards: cfg.currencyRewards.map((x, i) =>
                        i === idx ? { ...x, amount: Math.max(1, Number(e.target.value)) } : x
                      ),
                    })
                  }
                  className="col-span-3 px-2 py-1 rounded bg-slate-950 border border-slate-700"
                />
                <div className="col-span-3 flex items-center gap-1">
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={cr.chancePct}
                    onChange={(e) =>
                      update({
                        currencyRewards: cfg.currencyRewards.map((x, i) =>
                          i === idx ? { ...x, chancePct: Math.max(1, Math.min(100, Number(e.target.value))) } : x
                        ),
                      })
                    }
                    className="w-full px-2 py-1 rounded bg-slate-950 border border-slate-700"
                  />
                  <span className="text-slate-500">%</span>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    update({ currencyRewards: cfg.currencyRewards.filter((_, i) => i !== idx) })
                  }
                  className="col-span-1 text-rose-400 hover:text-rose-300 flex justify-center"
                >
                  <Trash2 size={12} />
                </button>
              </div>
              );
            })}
          </div>

          {/* Champion Booster Pack Rewards */}
          <div className="rounded-lg bg-slate-900/70 border border-purple-500/30 p-2 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-purple-300 inline-flex items-center gap-1">
                <Package size={12} /> Champion Booster Packs
              </span>
              <button
                type="button"
                disabled={tcg.boosterPacks.length === 0}
                onClick={() =>
                  update({
                    boosterPackRewards: [
                      ...cfg.boosterPackRewards,
                      { packId: tcg.boosterPacks[0].id, quantity: 1, chancePct: 50 },
                    ],
                  })
                }
                className="px-2 py-0.5 rounded bg-purple-500/20 hover:bg-purple-500/30 text-purple-200 inline-flex items-center gap-1 disabled:opacity-40"
              >
                <Plus size={11} /> Add Pack
              </button>
            </div>
            {cfg.boosterPackRewards.map((bp, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-1.5 items-center">
                <select
                  value={bp.packId}
                  onChange={(e) =>
                    update({
                      boosterPackRewards: cfg.boosterPackRewards.map((x, i) =>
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
                    update({
                      boosterPackRewards: cfg.boosterPackRewards.map((x, i) =>
                        i === idx ? { ...x, quantity: Math.max(1, Number(e.target.value)) } : x
                      ),
                    })
                  }
                  className="col-span-3 px-2 py-1 rounded bg-slate-950 border border-slate-700"
                  title="Pack quantity"
                />
                <div className="col-span-3 flex items-center gap-1">
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={bp.chancePct}
                    onChange={(e) =>
                      update({
                        boosterPackRewards: cfg.boosterPackRewards.map((x, i) =>
                          i === idx ? { ...x, chancePct: Math.max(1, Math.min(100, Number(e.target.value))) } : x
                        ),
                      })
                    }
                    className="w-full px-2 py-1 rounded bg-slate-950 border border-slate-700"
                  />
                  <span className="text-slate-500">%</span>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    update({ boosterPackRewards: cfg.boosterPackRewards.filter((_, i) => i !== idx) })
                  }
                  className="col-span-1 text-rose-400 hover:text-rose-300 flex justify-center"
                >
                  <Trash2 size={12} />
                </button>
              </div>
            ))}
          </div>

          {/* Champion Collector Box Set Rewards */}
          <div className="rounded-lg bg-slate-900/70 border border-indigo-500/30 p-2 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-indigo-300 inline-flex items-center gap-1">
                <Box size={12} /> Champion Box Sets
                <InfoTooltip text="Adds unopened Collector Box Sets to the Champion owner's inventory." />
              </span>
              <button
                type="button"
                disabled={tcg.boxSets.length === 0}
                onClick={() =>
                  update({
                    boxSetRewards: [
                      ...boxSetRewards,
                      { boxId: tcg.boxSets[0].id, quantity: 1, chancePct: 25 },
                    ],
                  })
                }
                className="px-2 py-0.5 rounded bg-indigo-500/20 hover:bg-indigo-500/30 text-indigo-200 inline-flex items-center gap-1 disabled:opacity-40"
              >
                <Plus size={11} /> Add Box Set
              </button>
            </div>
            {boxSetRewards.map((bx, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-1.5 items-center">
                <select
                  value={bx.boxId}
                  onChange={(e) =>
                    update({
                      boxSetRewards: boxSetRewards.map((x, i) =>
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
                    update({
                      boxSetRewards: boxSetRewards.map((x, i) =>
                        i === idx ? { ...x, quantity: Math.max(1, Number(e.target.value) || 1) } : x
                      ),
                    })
                  }
                  className="col-span-3 px-2 py-1 rounded bg-slate-950 border border-slate-700"
                  title="Box quantity"
                />
                <div className="col-span-3 flex items-center gap-1">
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={bx.chancePct}
                    onChange={(e) =>
                      update({
                        boxSetRewards: boxSetRewards.map((x, i) =>
                          i === idx ? { ...x, chancePct: Math.max(1, Math.min(100, Number(e.target.value) || 1)) } : x
                        ),
                      })
                    }
                    className="w-full px-2 py-1 rounded bg-slate-950 border border-slate-700"
                  />
                  <span className="text-slate-500">%</span>
                </div>
                <button
                  type="button"
                  onClick={() => update({ boxSetRewards: boxSetRewards.filter((_, i) => i !== idx) })}
                  className="col-span-1 text-rose-400 hover:text-rose-300 flex justify-center"
                >
                  <Trash2 size={12} />
                </button>
              </div>
            ))}
          </div>

          {/* Champion Specific Card Rewards */}
          <div className="rounded-lg bg-slate-900/70 border border-cyan-500/30 p-2 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-cyan-300 inline-flex items-center gap-1">
                <Layers size={12} /> Champion Specific Cards
                <InfoTooltip text="Grants specific cards (Character, Companion, or Equipment) directly to the Champion owner's TCG Collection." />
              </span>
              <button
                type="button"
                disabled={studio.cards.length === 0 && studio.pets.length === 0 && studio.equipment.length === 0}
                onClick={() => {
                  const defaultKind: CardKind =
                    studio.cards.length > 0 ? 'character' : studio.pets.length > 0 ? 'pet' : 'equipment';
                  const list = getEntitiesForKind(defaultKind);
                  const first = list[0];
                  const firstVar = settings.variations[0]?.id ?? 'var_standard';
                  update({
                    cardRewards: [
                      ...cardRewards,
                      {
                        cardKind: defaultKind,
                        entityId: first?.id ?? '',
                        variationId: firstVar,
                        quantity: 1,
                        chancePct: 50,
                      },
                    ],
                  });
                }}
                className="px-2 py-0.5 rounded bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-200 inline-flex items-center gap-1 disabled:opacity-40"
              >
                <Plus size={11} /> Add Card
              </button>
            </div>
            {cardRewards.map((cr, idx) => {
              const entities = getEntitiesForKind(cr.cardKind);
              const vars = getVariationOptions();
              return (
                <div key={idx} className="grid grid-cols-12 gap-1.5 items-center">
                  <select
                    value={cr.cardKind}
                    onChange={(e) => {
                      const nextKind = e.target.value as CardKind;
                      const nextList = getEntitiesForKind(nextKind);
                      const nextEnt = nextList[0];
                      const nextVar = settings.variations[0]?.id ?? cr.variationId;
                      update({
                        cardRewards: cardRewards.map((x, i) =>
                          i === idx
                            ? {
                                ...x,
                                cardKind: nextKind,
                                entityId: nextEnt?.id ?? '',
                                variationId: nextVar,
                              }
                            : x
                        ),
                      });
                    }}
                    className="col-span-2 px-1.5 py-1 rounded bg-slate-950 border border-slate-700"
                    title="Card type"
                  >
                    <option value="character">Card</option>
                    <option value="pet">Companion</option>
                    <option value="equipment">Gear</option>
                  </select>
                  <select
                    value={cr.entityId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      const nextVars = getVariationOptions();
                      update({
                        cardRewards: cardRewards.map((x, i) =>
                          i === idx
                            ? {
                                ...x,
                                entityId: nextId,
                                variationId: nextVars[0]?.id ?? x.variationId,
                              }
                            : x
                        ),
                      });
                    }}
                    className="col-span-4 px-2 py-1 rounded bg-slate-950 border border-slate-700"
                  >
                    {entities.map((ent) => (
                      <option key={ent.id} value={ent.id}>{ent.name}</option>
                    ))}
                  </select>
                  <select
                    value={cr.variationId}
                    onChange={(e) =>
                      update({
                        cardRewards: cardRewards.map((x, i) =>
                          i === idx ? { ...x, variationId: e.target.value } : x
                        ),
                      })
                    }
                    className="col-span-2 px-1.5 py-1 rounded bg-slate-950 border border-slate-700"
                    title="Variation"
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
                      update({
                        cardRewards: cardRewards.map((x, i) =>
                          i === idx ? { ...x, quantity: Math.max(1, Number(e.target.value) || 1) } : x
                        ),
                      })
                    }
                    className="col-span-1 px-1.5 py-1 rounded bg-slate-950 border border-slate-700"
                    title="Quantity"
                  />
                  <div className="col-span-2 flex items-center gap-0.5">
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={cr.chancePct}
                      onChange={(e) =>
                        update({
                          cardRewards: cardRewards.map((x, i) =>
                            i === idx
                              ? { ...x, chancePct: Math.max(1, Math.min(100, Number(e.target.value) || 1)) }
                              : x
                          ),
                        })
                      }
                      className="w-full px-1.5 py-1 rounded bg-slate-950 border border-slate-700"
                      title="Drop chance %"
                    />
                    <span className="text-slate-500">%</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => update({ cardRewards: cardRewards.filter((_, i) => i !== idx) })}
                    className="col-span-1 text-rose-400 hover:text-rose-300 flex justify-center"
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
