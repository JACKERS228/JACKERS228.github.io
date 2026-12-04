import React, { useState } from 'react';
import { Copy, Package, Plus, Trash2, X } from 'lucide-react';
import { CollapsibleSection } from '../../components/common/CollapsibleSection';
import { CurrencyIcon } from '../../components/common/CurrencyBadge';
import { InfoTooltip } from '../../components/common/InfoTooltip';
import { ArtworkDisplay } from '../../components/media/MediaDisplay';
import { Box3DObject } from '../../components/media/Box3DObject';
import { ImageRefPicker } from '../../components/media/MediaPicker';
import { Wrap3DEditor } from '../../components/media/Wrap3DEditor';
import { buildPackPool, calculatePackOdds } from '../../engine/packEngine';
import { useGameStore } from '../../store/useGameStore';
import type { BoosterPackDef, PackSlotRule } from '../../types';
import { deepClone, makeId } from '../../utils/id';

export const PackDesignerView: React.FC = () => {
  const { activeWorld, upsertBoosterPack, deleteBoosterPack } = useGameStore();
  const [editingId, setEditingId] = useState<string | null>(null);

  if (!activeWorld) return null;
  const { settings, studio, tcg } = activeWorld;
  const current = editingId ? tcg.boosterPacks.find((p) => p.id === editingId) : undefined;

  const handleCreatePack = () => {
    const weights: Record<string, number> = {};
    for (const r of settings.rarities) weights[r.id] = r.defaultWeight;
    const defaultCur = settings.currencies[0]?.id ?? 'cur_gold';
    const created: BoosterPackDef = {
      id: makeId('pack'),
      name: 'Custom Booster Pack',
      description: 'A custom booster pack drawing from your designed cards.',
      accentColor: '#38bdf8',
      cardsPerPack: 5,
      poolMode: 'all',
      poolTags: [],
      explicitCardIds: [],
      includeStandalonePets: true,
      includeStandaloneEquipment: true,
      includeStandaloneInstants: true,
      rarityWeights: weights,
      slotRules: [],
      rollVariations: true,
      variationChanceOverrides: {},
      prices: [{ currencyId: defaultCur, amount: 100 }],
      createdAt: Date.now(),
    };
    upsertBoosterPack(created);
    setEditingId(created.id);
  };

  const handleDuplicatePack = (source: BoosterPackDef) => {
    const copy: BoosterPackDef = {
      ...deepClone(source),
      id: makeId('pack'),
      name: `${source.name} (Copy)`,
      createdAt: Date.now(),
    };
    upsertBoosterPack(copy);
    setEditingId(copy.id);
  };

  const getPackSetYear = (pack: BoosterPackDef): number | undefined => {
    const setId = pack.assignedSetId || (pack.poolMode === 'set' ? pack.poolSetId : undefined);
    if (!setId) return undefined;
    return settings.sets.find((s) => s.id === setId)?.year;
  };

  const patch = (p: Partial<BoosterPackDef>) => current && upsertBoosterPack({ ...current, ...p });

  const pool = current ? buildPackPool(current, studio) : [];
  const odds = current ? calculatePackOdds(current, studio, settings) : [];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-100 flex items-center gap-2">
            Booster Packs ({tcg.boosterPacks.length})
            <InfoTooltip text="Click any pack wrapper to configure artwork, card pools, sets, prices, and slot odds." />
          </h2>
          <p className="text-xs text-slate-400">
            Click a pack to customize artwork, pool filters, set assignment, weights, and prices.
          </p>
        </div>
        <button
          type="button"
          onClick={handleCreatePack}
          className="px-4 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-xs font-extrabold text-slate-950 inline-flex items-center gap-1.5"
        >
          <Plus size={15} /> New Pack
        </button>
      </div>

      {/* Visual Pack Shelf */}
      <div className="flex flex-wrap gap-6">
        {tcg.boosterPacks.map((pack) => {
          const pCount = buildPackPool(pack, studio).length;
          const packYear = getPackSetYear(pack);
          if (settings.featureToggles.objects3D) {
            return (
              <Box3DObject
                key={pack.id}
                variant="booster_pack"
                frontImage={pack.wrapperImage}
                title={pack.name}
                subtitle={pack.description}
                accentColor={pack.accentColor}
                wrap3D={pack.wrap3D}
                topBadge={
                  <div className="flex justify-between items-center text-[10px] font-bold">
                    <span className="px-2 py-0.5 rounded-full bg-black/70 border border-white/15 text-slate-200">
                      {pCount} in pool
                    </span>
                    <div className="flex items-center gap-1">
                      {packYear && (
                        <span className="px-1.5 py-0.5 rounded bg-black/80 border border-amber-400/50 text-amber-200 font-black">
                          {packYear}
                        </span>
                      )}
                      <span className="px-2 py-0.5 rounded-full text-slate-950" style={{ backgroundColor: pack.accentColor }}>
                        {pack.cardsPerPack} CARDS
                      </span>
                    </div>
                  </div>
                }
                bottomOverlay={<div className="text-[10px] text-amber-300 font-semibold">Click to Customize</div>}
                onClick={() => setEditingId(pack.id)}
              />
            );
          }
          return (
            <div
              key={pack.id}
              onClick={() => setEditingId(pack.id)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => e.key === 'Enter' && setEditingId(pack.id)}
              className="w-52 h-80 rounded-2xl overflow-hidden border-2 relative shadow-2xl cursor-pointer card-tilt flex flex-col justify-between"
              style={{ borderColor: pack.accentColor, boxShadow: `0 12px 30px ${pack.accentColor}33` }}
            >
              <div className="absolute inset-0">
                <ArtworkDisplay
                  image={pack.wrapperImage}
                  name={pack.name}
                  accentColor={pack.accentColor}
                  fallbackIcon={{ kind: 'lucide', value: 'Package' }}
                />
              </div>
              <div className="relative z-10 p-3 bg-gradient-to-b from-black/80 to-transparent flex justify-between items-center text-[10px] font-bold">
                <span className="px-2 py-0.5 rounded-full bg-black/70 border border-white/15 text-slate-200">
                  {pCount} in pool
                </span>
                <div className="flex items-center gap-1">
                  {packYear && (
                    <span className="px-1.5 py-0.5 rounded bg-black/80 border border-amber-400/50 text-amber-200 font-black">
                      {packYear}
                    </span>
                  )}
                  <span className="px-2 py-0.5 rounded-full text-slate-950" style={{ backgroundColor: pack.accentColor }}>
                    {pack.cardsPerPack} CARDS
                  </span>
                </div>
              </div>
              <div className="relative z-10 p-3.5 bg-gradient-to-t from-black/95 via-black/70 to-transparent mt-auto space-y-1">
                <div className="flex flex-wrap gap-1">
                  {settings.featureToggles.sets && pack.assignedSetId && (() => {
                    const st = settings.sets.find((s) => s.id === pack.assignedSetId);
                    if (!st) return null;
                    return (
                      <span
                        className="px-1.5 py-0.5 rounded text-[9px] font-black text-slate-950"
                        style={{ backgroundColor: st.color }}
                      >
                        Set: {st.code}
                      </span>
                    );
                  })()}
                  {settings.featureToggles.currencies &&
                    pack.prices?.map((pr, idx) => {
                      const cur = settings.currencies.find((c) => c.id === pr.currencyId);
                      return (
                        <span
                          key={idx}
                          className="px-1.5 py-0.5 rounded bg-black/75 border border-white/15 text-[9px] font-bold inline-flex items-center gap-1"
                          style={{ color: cur?.color ?? '#fbbf24' }}
                        >
                          <CurrencyIcon currency={cur} size={9} />
                          {pr.amount} {cur?.shortLabel ?? cur?.name ?? pr.currencyId}
                        </span>
                      );
                    })}
                </div>
                <div className="text-sm font-extrabold text-white leading-tight">{pack.name}</div>
                <div className="text-[10px] text-slate-300 line-clamp-2 mt-0.5">{pack.description}</div>
                <div className="text-[10px] text-amber-300 font-semibold mt-1.5">Click to Customize</div>
              </div>
            </div>
          );
        })}

        <button
          type="button"
          onClick={handleCreatePack}
          className="w-52 h-80 rounded-2xl border-2 border-dashed border-slate-700 hover:border-sky-400 bg-slate-900/40 hover:bg-slate-900/80 flex flex-col items-center justify-center gap-2 text-slate-400 hover:text-sky-300 transition"
        >
          <Package size={28} />
          <span className="text-xs font-bold">New Booster Pack</span>
        </button>
      </div>

      {/* Pack Customization Modal */}
      {current && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-40">
          <div className="w-full max-w-5xl max-h-[92vh] overflow-y-auto rounded-2xl bg-[#131826] border border-slate-700 p-5 md:p-6 shadow-2xl space-y-5">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <h3 className="text-lg font-bold text-slate-100">Edit Pack: {current.name}</h3>
                <p className="text-xs text-slate-400">Eligible pool size: {pool.length} unique card(s)</p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => handleDuplicatePack(current)}
                  className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-semibold text-slate-200 inline-flex items-center gap-1"
                  title="Duplicate Booster Pack"
                >
                  <Copy size={13} /> Duplicate
                </button>
                <button
                  type="button"
                  onClick={() => {
                    deleteBoosterPack(current.id);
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

            <div className="grid sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="text-xs text-slate-400 block mb-1">Pack Name</label>
                <input
                  type="text"
                  value={current.name}
                  onChange={(e) => patch({ name: e.target.value })}
                  className="w-full px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-sm"
                />
              </div>
              <div>
                <label className="text-xs text-slate-400 block mb-1">Cards Per Pack</label>
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={current.cardsPerPack}
                  onChange={(e) => patch({ cardsPerPack: Math.max(1, Math.min(20, Number(e.target.value) || 1)) })}
                  className="w-full px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-sm"
                />
              </div>
            </div>

            <div className="grid sm:grid-cols-3 gap-3 items-end">
              <div className="sm:col-span-2">
                <label className="text-xs text-slate-400 block mb-1">Description</label>
                <input
                  type="text"
                  value={current.description}
                  onChange={(e) => patch({ description: e.target.value })}
                  className="w-full px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs"
                />
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-400">Wrapper Color</span>
                <input
                  type="color"
                  value={current.accentColor}
                  onChange={(e) => patch({ accentColor: e.target.value })}
                  className="w-9 h-8 rounded bg-transparent cursor-pointer"
                />
              </div>
            </div>

            <ImageRefPicker
              worldId={activeWorld.id}
              label="Pack Art"
              value={current.wrapperImage}
              onChange={(wrapperImage) => patch({ wrapperImage })}
              previewName={current.name}
              accentColor={current.accentColor}
            />

            <Wrap3DEditor
              worldId={activeWorld.id}
              variant="booster_pack"
              title={current.name}
              frontImage={current.wrapperImage}
              accentColor={current.accentColor}
              value={current.wrap3D}
              onChange={(wrap3D) => patch({ wrap3D })}
              enabledInSettings={Boolean(settings.featureToggles.objects3D)}
            />

            {/* Assigned Set Override & Purchase Prices */}
            <div className="grid md:grid-cols-2 gap-3">
              {settings.featureToggles.sets && (
                <div className="rounded-lg bg-slate-950/60 border border-slate-800 p-3.5 space-y-2">
                  <div className="text-xs font-semibold text-sky-300">Pack Set Assignment (Override)</div>
                  <p className="text-[11px] text-slate-400">
                    Cards pulled from this pack inherit this Set (or keep each card&apos;s Studio Set when set to None).
                  </p>
                  <select
                    value={current.assignedSetId ?? ''}
                    onChange={(e) => patch({ assignedSetId: e.target.value || undefined })}
                    className="w-full px-2.5 py-1.5 rounded bg-slate-900 border border-slate-700 text-xs"
                  >
                    <option value="">None (Use each card&apos;s own Set)</option>
                    {settings.sets.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.code})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="rounded-lg bg-slate-950/60 border border-slate-800 p-3.5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-amber-300 inline-flex items-center gap-1.5">
                    <CurrencyIcon currency={settings.currencies[0]} size={13} /> Shop Prices
                    <InfoTooltip text="Currencies and amounts players can pay to buy this pack in Open." />
                  </span>
                  <button
                    type="button"
                    disabled={settings.currencies.length === 0}
                    onClick={() =>
                      patch({
                        prices: [
                          ...(current.prices ?? []),
                          { currencyId: settings.currencies[0].id, amount: 100 },
                        ],
                      })
                    }
                    className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-200 text-[11px] font-semibold inline-flex items-center gap-1"
                  >
                    <Plus size={11} /> Add
                  </button>
                </div>
                <div className="space-y-1.5">
                  {(current.prices ?? []).map((pr, idx) => {
                    const cur = settings.currencies.find((c) => c.id === pr.currencyId);
                    return (
                      <div key={idx} className="grid grid-cols-12 gap-1.5 items-center text-xs">
                        <div className="col-span-6 flex items-center gap-1.5">
                          <CurrencyIcon currency={cur} size={13} className="shrink-0" />
                          <select
                            value={pr.currencyId}
                            onChange={(e) =>
                              patch({
                                prices: (current.prices ?? []).map((x, i) =>
                                  i === idx ? { ...x, currencyId: e.target.value } : x
                                ),
                              })
                            }
                            className="w-full px-2 py-1 rounded bg-slate-900 border border-slate-700"
                          >
                            {settings.currencies.map((c) => (
                              <option key={c.id} value={c.id}>{c.name}</option>
                            ))}
                          </select>
                        </div>
                        <input
                          type="number"
                          min={0}
                          value={pr.amount}
                          onChange={(e) =>
                            patch({
                              prices: (current.prices ?? []).map((x, i) =>
                                i === idx ? { ...x, amount: Math.max(0, Number(e.target.value) || 0) } : x
                              ),
                            })
                          }
                          className="col-span-4 px-2 py-1 rounded bg-slate-900 border border-slate-700"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            patch({ prices: (current.prices ?? []).filter((_, i) => i !== idx) })
                          }
                          className="col-span-2 text-rose-400 hover:text-rose-300 flex justify-center"
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    );
                  })}
                  {(!current.prices || current.prices.length === 0) && (
                    <div className="text-[11px] text-slate-500">
                      No currency price configured (pack must be earned from rewards or given via Admin Grants).
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Pool Configuration */}
            <div className="rounded-lg bg-slate-950/60 border border-slate-800 p-3.5 space-y-3">
              <div className="text-xs font-semibold text-sky-300">Card Pool &amp; Filters</div>
              <div className="flex flex-wrap gap-3">
                <select
                  value={current.poolMode}
                  onChange={(e) => patch({ poolMode: e.target.value as BoosterPackDef['poolMode'] })}
                  className="px-2.5 py-1.5 rounded bg-slate-900 border border-slate-700 text-xs"
                >
                  <option value="all">All Cards in Studio</option>
                  {settings.featureToggles.sets && <option value="set">By Card Set / Series</option>}
                  <option value="tags">Filter by Tags</option>
                  <option value="explicit">Hand-Picked Explicit Cards</option>
                </select>

                {settings.featureToggles.pets && (
                  <label className="flex items-center gap-1.5 text-xs text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={current.includeStandalonePets}
                      onChange={(e) => patch({ includeStandalonePets: e.target.checked })}
                    />
                    Include Companions
                  </label>
                )}

                {settings.featureToggles.equipment && (
                  <label className="flex items-center gap-1.5 text-xs text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={current.includeStandaloneEquipment}
                      onChange={(e) => patch({ includeStandaloneEquipment: e.target.checked })}
                    />
                    Include Equipment
                  </label>
                )}

                {settings.featureToggles.instants !== false && (
                  <label className="flex items-center gap-1.5 text-xs text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={current.includeStandaloneInstants !== false}
                      onChange={(e) => patch({ includeStandaloneInstants: e.target.checked })}
                    />
                    Include Instants
                  </label>
                )}
              </div>

              {current.poolMode === 'set' && (
                <div>
                  <label className="text-[11px] text-slate-400 block mb-1">Choose Set / Series</label>
                  <select
                    value={current.poolSetId ?? settings.sets[0]?.id ?? ''}
                    onChange={(e) => patch({ poolSetId: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded bg-slate-900 border border-slate-700 text-xs"
                  >
                    {settings.sets.map((s) => (
                      <option key={s.id} value={s.id}>{s.name} ({s.code})</option>
                    ))}
                  </select>
                </div>
              )}

              {current.poolMode === 'tags' && (
                <div>
                  <label className="text-[11px] text-slate-400 block mb-1">Required Tags (comma-separated)</label>
                  <input
                    type="text"
                    value={current.poolTags.join(', ')}
                    onChange={(e) =>
                      patch({ poolTags: e.target.value.split(',').map((s) => s.trim()).filter(Boolean) })
                    }
                    className="w-full px-2.5 py-1 rounded bg-slate-900 border border-slate-700 text-xs"
                  />
                </div>
              )}

              {current.poolMode === 'explicit' && (
                <div className="max-h-40 overflow-y-auto grid sm:grid-cols-2 gap-1.5 p-2 rounded bg-slate-900/80 border border-slate-800">
                  {[
                    ...studio.cards.map((c) => ({ id: c.id, label: `[Card] ${c.name}` })),
                    ...(current.includeStandalonePets
                      ? studio.pets.filter((p) => p.usableAsTcgCard).map((p) => ({ id: p.id, label: `[Companion] ${p.name}` }))
                      : []),
                    ...(current.includeStandaloneEquipment
                      ? studio.equipment.filter((e) => e.usableAsTcgCard).map((e) => ({ id: e.id, label: `[Gear] ${e.name}` }))
                      : []),
                    ...(current.includeStandaloneInstants !== false
                      ? (studio.instants ?? []).map((ins) => ({ id: ins.id, label: `[Instant] ${ins.name}` }))
                      : []),
                  ].map((item) => {
                    const checked = current.explicitCardIds.includes(item.id);
                    return (
                      <label key={item.id} className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) =>
                            patch({
                              explicitCardIds: e.target.checked
                                ? [...current.explicitCardIds, item.id]
                                : current.explicitCardIds.filter((id) => id !== item.id),
                            })
                          }
                        />
                        <span className="truncate">{item.label}</span>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Rarity Weights (collapsible) */}
            {settings.featureToggles.rarities && (
              <CollapsibleSection
                title="Custom Rarity Weights & Live Odds"
                subtitle="Tune pull rates per rarity tier for this booster pack"
              >
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {odds.map((o) => (
                    <div key={o.rarityId} className="p-2 rounded bg-slate-900 border border-slate-800 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-semibold truncate" style={{ color: o.color }}>
                          {o.name}
                        </div>
                        <div className="text-[10px] text-slate-400">
                          {o.candidateCount} in pool • {o.probabilityPct.toFixed(1)}%
                        </div>
                      </div>
                      <input
                        type="number"
                        min={0}
                        value={current.rarityWeights[o.rarityId] ?? 0}
                        onChange={(e) =>
                          patch({
                            rarityWeights: { ...current.rarityWeights, [o.rarityId]: Math.max(0, Number(e.target.value) || 0) },
                          })
                        }
                        className="w-16 px-2 py-1 rounded bg-slate-950 border border-slate-700 text-xs"
                      />
                    </div>
                  ))}
                </div>
              </CollapsibleSection>
            )}

            {/* Slot Rules (collapsible) */}
            <CollapsibleSection
              title={`Slot Rules (${current.slotRules.length})`}
              subtitle="Guarantee specific rarities or card types in dedicated pack slots"
              headerRight={
                <button
                  type="button"
                  onClick={() => {
                    const rule: PackSlotRule = {
                      id: makeId('slotrule'),
                      label: 'Guaranteed Slot',
                      count: 1,
                      allowedRarityIds: settings.rarities.slice(-2).map((r) => r.id),
                      allowCharacters: true,
                      allowPets: true,
                      allowEquipment: true,
                      allowInstants: true,
                    };
                    patch({ slotRules: [...current.slotRules, rule] });
                  }}
                  className="px-2.5 py-1 rounded bg-purple-500/20 border border-purple-500/40 text-xs text-purple-200 inline-flex items-center gap-1"
                >
                  <Plus size={12} /> Add Slot Rule
                </button>
              }
            >
              {current.slotRules.map((rule, idx) => (
                <div key={rule.id} className="p-2.5 rounded bg-slate-900 border border-slate-800 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={rule.label}
                      onChange={(e) =>
                        patch({
                          slotRules: current.slotRules.map((r, i) => (i === idx ? { ...r, label: e.target.value } : r)),
                        })
                      }
                      className="flex-1 px-2 py-1 rounded bg-slate-950 border border-slate-700 text-xs"
                    />
                    <label className="text-xs text-slate-400 flex items-center gap-1">
                      Slots
                      <input
                        type="number"
                        min={1}
                        value={rule.count}
                        onChange={(e) =>
                          patch({
                            slotRules: current.slotRules.map((r, i) =>
                              i === idx ? { ...r, count: Math.max(1, Number(e.target.value) || 1) } : r
                            ),
                          })
                        }
                        className="w-12 px-1.5 py-0.5 rounded bg-slate-950 border border-slate-700 text-xs"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => patch({ slotRules: current.slotRules.filter((_, i) => i !== idx) })}
                      className="p-1 text-rose-400"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {settings.rarities.map((rar) => {
                      const checked = rule.allowedRarityIds.includes(rar.id);
                      return (
                        <button
                          key={rar.id}
                          type="button"
                          onClick={() =>
                            patch({
                              slotRules: current.slotRules.map((r, i) =>
                                i === idx
                                  ? {
                                      ...r,
                                      allowedRarityIds: checked
                                        ? r.allowedRarityIds.filter((id) => id !== rar.id)
                                        : [...r.allowedRarityIds, rar.id],
                                    }
                                  : r
                              ),
                            })
                          }
                          className={`px-2 py-0.5 rounded text-[11px] border ${
                            checked ? 'bg-slate-800 border-amber-400 text-white' : 'bg-slate-950 border-slate-800 text-slate-500'
                          }`}
                        >
                          {rar.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </CollapsibleSection>

            {settings.featureToggles.variations && (
              <CollapsibleSection
                title="Collectible Variations Odds"
                subtitle="Override Foil, Alt Art, and Gilded pull chances for this pack"
              >
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={current.rollVariations}
                    onChange={(e) => patch({ rollVariations: e.target.checked })}
                  />
                  Roll Collectible Variations (Foil / Alt Art / Gilded)
                </label>
                {current.rollVariations && (
                  <div className="flex flex-wrap gap-2">
                    {settings.variations.map((v) => (
                      <label key={v.id} className="flex items-center gap-1.5 px-2 py-1 rounded bg-slate-900 border border-slate-800 text-xs">
                        <span style={{ color: v.color }}>{v.name}</span>
                        <input
                          type="number"
                          min={0}
                          value={current.variationChanceOverrides[v.id] ?? v.pullChance}
                          onChange={(e) =>
                            patch({
                              variationChanceOverrides: {
                                ...current.variationChanceOverrides,
                                [v.id]: Math.max(0, Number(e.target.value) || 0),
                              },
                            })
                          }
                          className="w-12 px-1 py-0.5 rounded bg-slate-950 border border-slate-700 text-xs"
                        />
                      </label>
                    ))}
                  </div>
                )}
              </CollapsibleSection>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
