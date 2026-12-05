import React, { useState } from 'react';
import { Box, Copy, Package, Plus, Sparkles, Trash2, X } from 'lucide-react';
import { CardRenderer } from '../../components/cards/CardRenderer';
import { CurrencyIcon } from '../../components/common/CurrencyBadge';
import { InfoTooltip } from '../../components/common/InfoTooltip';
import { ArtworkDisplay } from '../../components/media/MediaDisplay';
import { Box3DObject } from '../../components/media/Box3DObject';
import { ImageRefPicker } from '../../components/media/MediaPicker';
import { Wrap3DEditor } from '../../components/media/Wrap3DEditor';
import { estimateBoxSetValue } from '../../engine/marketEngine';
import { getActiveProfile } from '../../engine/profileEconomy';
import { useGameStore } from '../../store/useGameStore';
import type { BoxSetDef, CardKind } from '../../types';
import { deepClone, makeId } from '../../utils/id';

export const BoxSetDesignerView: React.FC = () => {
  const { activeWorld, upsertBoxSet, deleteBoxSet, addProfileBoxes } = useGameStore();
  const [editingId, setEditingId] = useState<string | null>(null);

  if (!activeWorld) return null;
  const { settings, studio, tcg } = activeWorld;
  const activeProfile = getActiveProfile(activeWorld);
  const current = editingId ? tcg.boxSets.find((b) => b.id === editingId) : undefined;
  const primaryCurrency = settings.currencies[0];

  const handleCreateBox = () => {
    const firstCard = studio.cards[0];
    const firstPack = tcg.boosterPacks[0];
    const created: BoxSetDef = {
      id: makeId('box'),
      name: "Collector's Edition Box Set",
      description: 'Includes a guaranteed featured promo card with bonus stats plus curated booster packs.',
      accentColor: '#f59e0b',
      prices: [{ currencyId: primaryCurrency?.id ?? 'cur_gold', amount: 300 }],
      featuredPromo: firstCard
        ? {
            cardKind: 'character',
            entityId: firstCard.id,
            variationId: settings.variations[1]?.id ?? settings.variations[0]?.id ?? 'var_std',
            badgeLabel: 'BOX PROMO',
            statBoosts: settings.stats[0] ? { [settings.stats[0].id]: 4 } : {},
          }
        : undefined,
      includedPacks: firstPack ? [{ packId: firstPack.id, quantity: 3 }] : [],
      createdAt: Date.now(),
    };
    upsertBoxSet(created);
    setEditingId(created.id);
  };

  const handleDuplicateBox = (source: BoxSetDef) => {
    const copy: BoxSetDef = {
      ...deepClone(source),
      id: makeId('box'),
      name: `${source.name} (Copy)`,
      createdAt: Date.now(),
    };
    upsertBoxSet(copy);
    setEditingId(copy.id);
  };

  const patch = (p: Partial<BoxSetDef>) => current && upsertBoxSet({ ...current, ...p });

  const resolveEntity = (kind: CardKind, entityId: string) => {
    if (kind === 'character') return studio.cards.find((c) => c.id === entityId);
    if (kind === 'pet') return studio.pets.find((p) => p.id === entityId);
    if (kind === 'instant') return (studio.instants ?? []).find((i) => i.id === entityId);
    return studio.equipment.find((e) => e.id === entityId);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-100 flex items-center gap-2">
            <Box size={20} className="text-amber-400" /> Box Sets ({tcg.boxSets.length})
            <InfoTooltip text="Bundle a featured promo card (with stat boosts) and multiple Booster Packs into a collectible Box Set." />
          </h2>
          <p className="text-xs text-slate-400">
            Create boxes containing a promo card and booster packs.
          </p>
        </div>
        <button
          type="button"
          onClick={handleCreateBox}
          className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-xs font-extrabold text-slate-950 inline-flex items-center gap-1.5"
        >
          <Plus size={15} /> New Box Set
        </button>
      </div>

      {/* Visual Box Set Showcase */}
      <div className="flex flex-wrap gap-6 pt-1">
        {tcg.boxSets.map((box) => {
          const totalPacks = box.includedPacks.reduce((s, p) => s + p.quantity, 0);
          const estVal = estimateBoxSetValue(box, activeWorld);
          const owned = activeProfile.boxInventory[box.id] ?? 0;

          const promoEntity = box.featuredPromo
            ? resolveEntity(box.featuredPromo.cardKind, box.featuredPromo.entityId)
            : undefined;
          const promoPreview =
            box.featuredPromo && promoEntity ? (
              <div className="w-[58px] h-[84px] overflow-hidden rounded">
                <div className="w-44 origin-top-left scale-[0.33] pointer-events-none">
                  <CardRenderer
                    world={activeWorld}
                    kind={box.featuredPromo.cardKind}
                    entity={promoEntity}
                    variationId={box.featuredPromo.variationId}
                    promoStatBoosts={box.featuredPromo.statBoosts}
                    promoLabel={box.featuredPromo.badgeLabel}
                    size="sm"
                    disable3D
                    showTitleCard={false}
                    ignoreGlobalScale
                  />
                </div>
              </div>
            ) : undefined;
          const promoDetailPreview =
            box.featuredPromo && promoEntity ? (
              <CardRenderer
                world={activeWorld}
                kind={box.featuredPromo.cardKind}
                entity={promoEntity}
                variationId={box.featuredPromo.variationId}
                promoStatBoosts={box.featuredPromo.statBoosts}
                promoLabel={box.featuredPromo.badgeLabel}
                size="md"
                disable3D
              />
            ) : undefined;

          if (settings.featureToggles.objects3D) {
            return (
              <Box3DObject
                key={box.id}
                variant="collector_box"
                frontImage={box.boxImage}
                title={box.name}
                subtitle={box.description}
                accentColor={box.accentColor}
                wrap3D={box.wrap3D}
                promoPreview={promoPreview}
                promoDetailPreview={promoDetailPreview}
                topBadge={
                  <div className="flex justify-between items-center text-[10px] font-bold">
                    <span className="px-2 py-0.5 rounded-full bg-black/75 border border-white/15 text-slate-200">
                      {totalPacks} Packs {box.featuredPromo ? '+ Promo' : ''}
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-slate-950 font-black" style={{ backgroundColor: box.accentColor }}>
                      Owned: {owned}
                    </span>
                  </div>
                }
                bottomOverlay={<div className="text-[10px] text-amber-300 font-semibold">Click to Customize</div>}
                onClick={() => setEditingId(box.id)}
              />
            );
          }

          return (
            <div key={box.id} className="relative group">
              {promoDetailPreview && (
                <div
                  data-promo-hover-detail="true"
                  className="hidden group-hover:block pointer-events-none absolute left-full ml-3 top-1/2 -translate-y-1/2 z-50 rounded-2xl bg-slate-950/95 border-2 p-2.5 shadow-2xl space-y-1.5 backdrop-blur-md"
                  style={{ borderColor: box.accentColor, boxShadow: `0 18px 40px rgba(0,0,0,0.85), 0 0 24px ${box.accentColor}55` }}
                >
                  <div
                    className="text-[10px] font-black uppercase tracking-wider text-center px-2 py-0.5 rounded-full text-slate-950"
                    style={{ backgroundColor: box.accentColor }}
                  >
                    Featured Promo
                  </div>
                  {promoDetailPreview}
                </div>
              )}
              <div
                onClick={() => setEditingId(box.id)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => e.key === 'Enter' && setEditingId(box.id)}
                className="w-64 min-h-[320px] rounded-2xl overflow-hidden border-2 relative shadow-2xl cursor-pointer card-tilt flex flex-col justify-between bg-[#131826]"
                style={{ borderColor: box.accentColor, boxShadow: `0 14px 32px ${box.accentColor}2e` }}
              >
              <div className="absolute inset-0">
                <ArtworkDisplay
                  image={box.boxImage}
                  name={box.name}
                  accentColor={box.accentColor}
                  fallbackIcon={{ kind: 'lucide', value: 'Box' }}
                />
              </div>

              <div className="relative z-10 p-3 bg-gradient-to-b from-black/85 to-transparent flex justify-between items-center text-[10px] font-bold">
                <span className="px-2 py-0.5 rounded-full bg-black/75 border border-white/15 text-slate-200">
                  {totalPacks} Packs {box.featuredPromo ? '+ Promo' : ''}
                </span>
                <span className="px-2 py-0.5 rounded-full text-slate-950 font-black" style={{ backgroundColor: box.accentColor }}>
                  Owned: {owned}
                </span>
              </div>

              <div className="relative z-10 p-4 bg-gradient-to-t from-black/95 via-black/80 to-transparent mt-auto space-y-1.5">
                <div className="flex flex-wrap gap-1">
                  {box.prices.map((pr, idx) => {
                    const c = settings.currencies.find((x) => x.id === pr.currencyId);
                    return (
                      <span
                        key={idx}
                        className="px-1.5 py-0.5 rounded bg-black/75 border border-white/15 text-[9px] font-bold inline-flex items-center gap-1"
                        style={{ color: c?.color ?? '#fbbf24' }}
                      >
                        <CurrencyIcon currency={c} size={9} />
                        {pr.amount} {c?.shortLabel ?? c?.name}
                      </span>
                    );
                  })}
                  <span className="px-1.5 py-0.5 rounded bg-emerald-950/80 border border-emerald-500/40 text-[9px] font-bold text-emerald-300 inline-flex items-center gap-1">
                    <CurrencyIcon currency={primaryCurrency} size={9} />
                    Est. {estVal} {primaryCurrency?.shortLabel ?? 'VAL'}
                  </span>
                </div>
                <div className="text-sm font-extrabold text-white leading-tight">{box.name}</div>
                <div className="text-[10px] text-slate-300 line-clamp-2">{box.description}</div>
                <div className="text-[10px] text-amber-300 font-semibold">Click to Customize</div>
              </div>
              </div>
            </div>
          );
        })}

        <button
          type="button"
          onClick={handleCreateBox}
          className="w-64 min-h-[320px] rounded-2xl border-2 border-dashed border-slate-700 hover:border-amber-400 bg-slate-900/40 hover:bg-slate-900/80 flex flex-col items-center justify-center gap-2 text-slate-400 hover:text-amber-300 transition"
        >
          <Box size={30} />
          <span className="text-xs font-bold">New Collector Box Set</span>
        </button>
      </div>

      {/* Customize Box Set Modal */}
      {current && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="w-full max-w-5xl max-h-[92vh] overflow-y-auto rounded-2xl bg-[#131826] border border-slate-700 p-5 md:p-6 shadow-2xl space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
              <div>
                <h3 className="text-lg font-bold text-slate-100">Edit Box: {current.name}</h3>
                <p className="text-xs text-slate-400 inline-flex items-center gap-1">
                  <CurrencyIcon currency={primaryCurrency} size={12} />
                  Estimated Value: {estimateBoxSetValue(current, activeWorld)} {primaryCurrency?.name ?? 'Coins'}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {settings.featureToggles.sandboxFreeMode && (
                  <button
                    type="button"
                    onClick={() => addProfileBoxes(activeProfile.id, current.id, 1)}
                    className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-xs font-bold text-white"
                  >
                    +1 Box to Profile
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleDuplicateBox(current)}
                  className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-semibold text-slate-200 inline-flex items-center gap-1"
                  title="Duplicate Collector Box Set"
                >
                  <Copy size={13} /> Duplicate
                </button>
                <button
                  type="button"
                  onClick={() => {
                    deleteBoxSet(current.id);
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
                <label className="text-xs text-slate-400 block mb-1">Box Set Name</label>
                <input
                  type="text"
                  value={current.name}
                  onChange={(e) => patch({ name: e.target.value })}
                  className="w-full px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-sm"
                />
              </div>
              <label className="flex items-center justify-between p-2.5 rounded-lg bg-slate-950 border border-slate-800 text-xs">
                <span className="text-slate-400">Box Accent Color</span>
                <input
                  type="color"
                  value={current.accentColor}
                  onChange={(e) => patch({ accentColor: e.target.value })}
                  className="w-8 h-7 rounded bg-transparent cursor-pointer"
                />
              </label>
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

            <ImageRefPicker
              worldId={activeWorld.id}
              label="Cover Art"
              value={current.boxImage}
              onChange={(boxImage) => patch({ boxImage })}
              previewName={current.name}
              accentColor={current.accentColor}
            />

            <Wrap3DEditor
              worldId={activeWorld.id}
              variant="collector_box"
              title={current.name}
              frontImage={current.boxImage}
              accentColor={current.accentColor}
              value={current.wrap3D}
              onChange={(wrap3D) => patch({ wrap3D })}
              enabledInSettings={Boolean(settings.featureToggles.objects3D)}
            />

            {/* Featured Guaranteed Promo Card + Booster Packs */}
            <div className="grid lg:grid-cols-12 gap-4">
              <div className="lg:col-span-7 rounded-xl bg-slate-950/70 border border-amber-500/30 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
                    <Sparkles size={13} /> Featured Promo
                  </span>
                  <label className="flex items-center gap-1.5 text-xs text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(current.featuredPromo)}
                      onChange={(e) => {
                        if (!e.target.checked) patch({ featuredPromo: undefined });
                        else if (studio.cards[0]) {
                          patch({
                            featuredPromo: {
                              cardKind: 'character',
                              entityId: studio.cards[0].id,
                              variationId: settings.variations[1]?.id ?? settings.variations[0]?.id ?? 'var_std',
                              badgeLabel: 'BOX PROMO',
                              statBoosts: {},
                            },
                          });
                        }
                      }}
                    />
                    Include Promo Card
                  </label>
                </div>

                {current.featuredPromo && (
                  <div className="space-y-3 text-xs">
                    <div className="grid sm:grid-cols-3 gap-2">
                      <div>
                        <label className="text-[10px] text-slate-400 block mb-0.5">Card Type</label>
                        <select
                          value={current.featuredPromo.cardKind}
                          onChange={(e) => {
                            const kind = e.target.value as CardKind;
                            const nextId =
                              kind === 'character'
                                ? studio.cards[0]?.id
                                : kind === 'pet'
                                  ? studio.pets.find((p) => p.usableAsTcgCard)?.id
                                  : kind === 'instant'
                                    ? (studio.instants ?? [])[0]?.id
                                    : studio.equipment.find((eq) => eq.usableAsTcgCard)?.id;
                            patch({
                              featuredPromo: {
                                ...current.featuredPromo!,
                                cardKind: kind,
                                entityId: nextId ?? '',
                              },
                            });
                          }}
                          className="w-full px-2 py-1.5 rounded bg-slate-900 border border-slate-700"
                        >
                          <option value="character">Character Card</option>
                          <option value="pet">Companion</option>
                          <option value="equipment">Equipment</option>
                          <option value="instant">Instant</option>
                        </select>
                      </div>

                      <div>
                        <label className="text-[10px] text-slate-400 block mb-0.5">Featured Card</label>
                        <select
                          value={current.featuredPromo.entityId}
                          onChange={(e) =>
                            patch({
                              featuredPromo: { ...current.featuredPromo!, entityId: e.target.value },
                            })
                          }
                          className="w-full px-2 py-1.5 rounded bg-slate-900 border border-slate-700"
                        >
                          {(current.featuredPromo.cardKind === 'character'
                            ? studio.cards
                            : current.featuredPromo.cardKind === 'pet'
                              ? studio.pets.filter((p) => p.usableAsTcgCard)
                              : current.featuredPromo.cardKind === 'instant'
                                ? (studio.instants ?? [])
                                : studio.equipment.filter((eq) => eq.usableAsTcgCard)
                          ).map((item) => (
                            <option key={item.id} value={item.id}>{item.name}</option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="text-[10px] text-slate-400 block mb-0.5">Variation / Alt Art</label>
                        <select
                          value={current.featuredPromo.variationId}
                          onChange={(e) =>
                            patch({
                              featuredPromo: { ...current.featuredPromo!, variationId: e.target.value },
                            })
                          }
                          className="w-full px-2 py-1.5 rounded bg-slate-900 border border-slate-700"
                        >
                          {settings.variations.map((v) => (
                            <option key={v.id} value={v.id}>{v.name}</option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div>
                      <label className="text-[10px] text-slate-400 block mb-0.5">Promo Stamp Label</label>
                      <input
                        type="text"
                        value={current.featuredPromo.badgeLabel ?? 'BOX PROMO'}
                        onChange={(e) =>
                          patch({
                            featuredPromo: { ...current.featuredPromo!, badgeLabel: e.target.value },
                          })
                        }
                        className="w-48 px-2.5 py-1 rounded bg-slate-900 border border-slate-700"
                      />
                    </div>

                    <div>
                      <div className="text-[10px] text-emerald-300 font-bold mb-1">
                        Promo Stat Boosts
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        {settings.stats.map((st) => (
                          <label key={st.id} className="p-1.5 rounded bg-slate-900 border border-slate-800 flex items-center justify-between gap-1">
                            <span style={{ color: st.color }} className="font-bold text-[10px]">{st.shortLabel}</span>
                            <input
                              type="number"
                              value={current.featuredPromo!.statBoosts[st.id] ?? 0}
                              onChange={(e) => {
                                const val = Number(e.target.value) || 0;
                                const nextBoosts = { ...current.featuredPromo!.statBoosts };
                                if (val === 0) delete nextBoosts[st.id];
                                else nextBoosts[st.id] = val;
                                patch({
                                  featuredPromo: { ...current.featuredPromo!, statBoosts: nextBoosts },
                                });
                              }}
                              className="w-12 bg-slate-950 border border-slate-700 rounded px-1 py-0.5 text-right font-bold"
                            />
                          </label>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Live Featured Card Preview */}
              <div className="lg:col-span-5 flex flex-col items-center justify-center rounded-xl bg-slate-950/60 border border-slate-800 p-4">
                <div className="text-[11px] font-bold text-slate-400 mb-2">Promo Card Live Preview</div>
                {current.featuredPromo && (() => {
                  const ent = resolveEntity(current.featuredPromo.cardKind, current.featuredPromo.entityId);
                  if (!ent) return <span className="text-xs text-slate-500">Select a card</span>;
                  return (
                    <CardRenderer
                      world={activeWorld}
                      kind={current.featuredPromo.cardKind}
                      entity={ent}
                      variationId={current.featuredPromo.variationId}
                      promoStatBoosts={current.featuredPromo.statBoosts}
                      promoLabel={current.featuredPromo.badgeLabel}
                      size="sm"
                    />
                  );
                })()}
              </div>
            </div>

            {/* Included Packs & Prices */}
            <div className="grid md:grid-cols-2 gap-4 text-xs">
              <div className="rounded-xl bg-slate-950/70 border border-slate-800 p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-sky-300 inline-flex items-center gap-1.5">
                    <Package size={13} /> Included Booster Packs
                  </span>
                  <button
                    type="button"
                    disabled={tcg.boosterPacks.length === 0}
                    onClick={() =>
                      patch({
                        includedPacks: [
                          ...current.includedPacks,
                          { packId: tcg.boosterPacks[0].id, quantity: 2 },
                        ],
                      })
                    }
                    className="px-2 py-0.5 rounded bg-sky-500/20 text-sky-200 text-[11px] inline-flex items-center gap-1"
                  >
                    <Plus size={11} /> Add Pack
                  </button>
                </div>
                {current.includedPacks.map((ip, idx) => (
                  <div key={idx} className="grid grid-cols-12 gap-1.5 items-center">
                    <select
                      value={ip.packId}
                      onChange={(e) =>
                        patch({
                          includedPacks: current.includedPacks.map((x, i) =>
                            i === idx ? { ...x, packId: e.target.value } : x
                          ),
                        })
                      }
                      className="col-span-7 px-2 py-1 rounded bg-slate-900 border border-slate-700"
                    >
                      {tcg.boosterPacks.map((p) => (
                        <option key={p.id} value={p.id}>{p.name}</option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min={1}
                      value={ip.quantity}
                      onChange={(e) =>
                        patch({
                          includedPacks: current.includedPacks.map((x, i) =>
                            i === idx ? { ...x, quantity: Math.max(1, Number(e.target.value) || 1) } : x
                          ),
                        })
                      }
                      className="col-span-3 px-2 py-1 rounded bg-slate-900 border border-slate-700"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        patch({ includedPacks: current.includedPacks.filter((_, i) => i !== idx) })
                      }
                      className="col-span-2 text-rose-400 flex justify-center"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                ))}
              </div>

              <div className="rounded-xl bg-slate-950/70 border border-slate-800 p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-amber-300 inline-flex items-center gap-1.5">
                    <CurrencyIcon currency={settings.currencies[0]} size={13} /> Box Prices
                    <InfoTooltip text="Currencies players can pay in Open -> Box Sets to buy this box." />
                  </span>
                  <button
                    type="button"
                    disabled={settings.currencies.length === 0}
                    onClick={() =>
                      patch({
                        prices: [
                          ...current.prices,
                          { currencyId: settings.currencies[0].id, amount: 300 },
                        ],
                      })
                    }
                    className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-200 text-[11px] inline-flex items-center gap-1"
                  >
                    <Plus size={11} /> Add
                  </button>
                </div>
                {current.prices.map((pr, idx) => {
                  const cur = settings.currencies.find((c) => c.id === pr.currencyId);
                  return (
                    <div key={idx} className="grid grid-cols-12 gap-1.5 items-center">
                      <div className="col-span-6 flex items-center gap-1.5">
                        <CurrencyIcon currency={cur} size={13} className="shrink-0" />
                        <select
                          value={pr.currencyId}
                          onChange={(e) =>
                            patch({
                              prices: current.prices.map((x, i) =>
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
                            prices: current.prices.map((x, i) =>
                              i === idx ? { ...x, amount: Math.max(0, Number(e.target.value) || 0) } : x
                            ),
                          })
                        }
                        className="col-span-4 px-2 py-1 rounded bg-slate-900 border border-slate-700"
                      />
                      <button
                        type="button"
                        onClick={() => patch({ prices: current.prices.filter((_, i) => i !== idx) })}
                        className="col-span-2 text-rose-400 flex justify-center"
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
