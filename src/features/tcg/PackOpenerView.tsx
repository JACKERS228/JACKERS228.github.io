import React, { useEffect, useState } from 'react';
import { AlertCircle, BookPlus, Box, Eye, Package, PackageOpen, ShoppingBag, Sparkles } from 'lucide-react';
import { CardBackRenderer } from '../../components/cards/CardBackRenderer';
import { CardRenderer } from '../../components/cards/CardRenderer';
import { CurrencyIcon } from '../../components/common/CurrencyBadge';
import { InfoTooltip } from '../../components/common/InfoTooltip';
import { Box3DObject } from '../../components/media/Box3DObject';
import { ArtworkDisplay } from '../../components/media/MediaDisplay';
import { estimateBoxSetValue, estimateCardValue } from '../../engine/marketEngine';
import { buildPackPool, openBoosterPack } from '../../engine/packEngine';
import { getActiveProfile } from '../../engine/profileEconomy';
import { useGameStore } from '../../store/useGameStore';
import type { CardKind, PackPullItem } from '../../types';

interface RevealedSlot {
  pull: PackPullItem;
  flipped: boolean;
  newKind?: 'new_card' | 'new_variant' | 'new_evolution';
}

type OpenStage = 'idle' | 'tearing' | 'sliding_cards' | 'ready_table';
type BoxOpenStage = 'idle' | 'unsealing' | 'emerging' | 'revealed';

export const PackOpenerView: React.FC = () => {
  const {
    activeWorld,
    recordPackPulls,
    buyBoosterPack,
    consumeBoosterPacks,
    buyBoxSet,
    openOwnedBoxSet,
    setSubTab,
  } = useGameStore();
  const [productMode, setProductMode] = useState<'packs' | 'boxes'>('packs');
  const [selectedPackId, setSelectedPackId] = useState('');
  const [selectedBoxId, setSelectedBoxId] = useState('');
  const [stage, setStage] = useState<OpenStage>('idle');
  const [boxStage, setBoxStage] = useState<BoxOpenStage>('idle');
  const [boxBatchKey, setBoxBatchKey] = useState(0);
  const [currentPulls, setCurrentPulls] = useState<RevealedSlot[]>([]);
  const [emergeBatchKey, setEmergeBatchKey] = useState(0);
  const [shopMsg, setShopMsg] = useState<{ text: string; isError: boolean } | null>(null);
  const [openedBoxReveal, setOpenedBoxReveal] = useState<{
    boxName: string;
    promo?: {
      cardKind: CardKind;
      entityId: string;
      variationId: string;
      promoStatBoosts?: Record<string, number>;
      promoLabel?: string;
      newKind?: 'new_card' | 'new_variant' | 'new_evolution';
    };
    packsAdded: Array<{ packId: string; quantity: number }>;
  } | null>(null);

  useEffect(() => {
    if (activeWorld && !selectedPackId && activeWorld.tcg.boosterPacks.length > 0) {
      setSelectedPackId(activeWorld.tcg.boosterPacks[0].id);
    }
    if (activeWorld && !selectedBoxId && activeWorld.tcg.boxSets.length > 0) {
      setSelectedBoxId(activeWorld.tcg.boxSets[0].id);
    }
  }, [activeWorld, selectedPackId, selectedBoxId]);

  if (!activeWorld) return null;
  const { tcg, studio, settings } = activeWorld;
  const activeProfile = getActiveProfile(activeWorld);
  const pack = tcg.boosterPacks.find((p) => p.id === selectedPackId) ?? tcg.boosterPacks[0];
  const selectedBox = tcg.boxSets.find((b) => b.id === selectedBoxId) ?? tcg.boxSets[0];
  const isSandbox = settings.featureToggles.sandboxFreeMode;
  const ownedCount = pack ? activeProfile.packInventory[pack.id] ?? 0 : 0;
  const ownedBoxCount = selectedBox ? activeProfile.boxInventory[selectedBox.id] ?? 0 : 0;
  const primaryCurrency = settings.currencies[0];

  const handleOpenBox = () => {
    if (!selectedBox || boxStage === 'unsealing' || boxStage === 'emerging') return;
    if (!isSandbox && ownedBoxCount < 1) {
      setShopMsg({ text: 'You need at least 1 unopened Collector Box Set (buy below or enable Sandbox).', isError: true });
      return;
    }
    // Snapshot previously owned cards & variants BEFORE opening box promo
    const ownedPromoExact = new Set(
      tcg.collection.filter((e) => e.quantity > 0).map((e) => `${e.cardKind}:${e.entityId}:${e.variationId}`)
    );
    const ownedPromoEntity = new Set(
      tcg.collection.filter((e) => e.quantity > 0).map((e) => `${e.cardKind}:${e.entityId}`)
    );
    let promoNewKind: 'new_card' | 'new_variant' | 'new_evolution' | undefined;
    if (selectedBox.featuredPromo) {
      const fp = selectedBox.featuredPromo;
      const eKey = `${fp.cardKind}:${fp.entityId}`;
      const exKey = `${fp.cardKind}:${fp.entityId}:${fp.variationId}`;
      if (!ownedPromoEntity.has(eKey)) {
        const ch = fp.cardKind === 'character' ? studio.cards.find((c) => c.id === fp.entityId) : undefined;
        promoNewKind = ch && (ch.evolvesFromId || ch.evolutionStage > 1) ? 'new_evolution' : 'new_card';
      } else if (!ownedPromoExact.has(exKey)) {
        promoNewKind = 'new_variant';
      }
    }

    const res = openOwnedBoxSet(selectedBox.id);
    if (!res.ok) {
      setShopMsg({ text: res.error ?? 'Could not open box.', isError: true });
      return;
    }
    setShopMsg(null);
    setOpenedBoxReveal(null);
    setBoxBatchKey((k) => k + 1);
    setBoxStage('unsealing');

    setTimeout(() => {
      setOpenedBoxReveal({
        boxName: selectedBox.name,
        promo: selectedBox.featuredPromo
          ? {
              cardKind: selectedBox.featuredPromo.cardKind,
              entityId: selectedBox.featuredPromo.entityId,
              variationId: selectedBox.featuredPromo.variationId,
              promoStatBoosts: selectedBox.featuredPromo.statBoosts,
              promoLabel: selectedBox.featuredPromo.badgeLabel,
              newKind: promoNewKind,
            }
          : undefined,
        packsAdded: res.packsAdded,
      });
      setBoxStage('emerging');

      setTimeout(() => {
        setBoxStage('revealed');
      }, 720);
    }, 680);
  };

  const handleOpenPacks = (count: number) => {
    if (!pack || stage === 'tearing' || stage === 'sliding_cards') return;

    const consumed = consumeBoosterPacks(pack.id, count);
    if (!consumed.ok) {
      setShopMsg({
        text: consumed.error ?? 'Buy more packs below or earn them via TCG Battles & Champions!',
        isError: true,
      });
      return;
    }

    const allPulls: PackPullItem[] = [];
    for (let i = 0; i < count; i++) {
      allPulls.push(...openBoosterPack(pack, studio, settings));
    }
    if (allPulls.length === 0) return;

    // Snapshot owned cards/variants BEFORE recording pulls so new cards/variants/evolutions glow with an aura!
    const ownedExact = new Set(
      tcg.collection.filter((e) => e.quantity > 0).map((e) => `${e.cardKind}:${e.entityId}:${e.variationId}`)
    );
    const ownedEntity = new Set(
      tcg.collection.filter((e) => e.quantity > 0).map((e) => `${e.cardKind}:${e.entityId}`)
    );
    const taggedSlots: RevealedSlot[] = allPulls.map((pull) => {
      const entityKey = `${pull.cardKind}:${pull.entityId}`;
      const exactKey = `${pull.cardKind}:${pull.entityId}:${pull.variationId}`;
      let newKind: RevealedSlot['newKind'];
      if (!ownedEntity.has(entityKey)) {
        const ch = pull.cardKind === 'character' ? studio.cards.find((c) => c.id === pull.entityId) : undefined;
        newKind = ch && (ch.evolvesFromId || ch.evolutionStage > 1) ? 'new_evolution' : 'new_card';
        ownedEntity.add(entityKey);
        ownedExact.add(exactKey);
      } else if (!ownedExact.has(exactKey)) {
        newKind = 'new_variant';
        ownedExact.add(exactKey);
      }
      return { pull, flipped: false, newKind };
    });

    setShopMsg(null);
    // Stage 1: Top crimp tears & slides off
    setStage('tearing');
    setCurrentPulls([]);

    setTimeout(() => {
      // Stage 2: Cards emerge out of the open top & glide to Ready-to-Open Table
      recordPackPulls(pack.id, pack.name, allPulls, count);
      setEmergeBatchKey((k) => k + 1);
      setCurrentPulls(taggedSlots);
      setStage('sliding_cards');

      setTimeout(() => {
        setStage('ready_table');
      }, 750 + Math.min(allPulls.length, 10) * 80);
    }, 700);
  };

  const resolveEntity = (pull: PackPullItem) => {
    if (pull.cardKind === 'character') return studio.cards.find((c) => c.id === pull.entityId);
    if (pull.cardKind === 'pet') return studio.pets.find((p) => p.id === pull.entityId);
    if (pull.cardKind === 'instant') return (studio.instants ?? []).find((i) => i.id === pull.entityId);
    return studio.equipment.find((e) => e.id === pull.entityId);
  };

  const getPackSetYear = (p?: typeof pack): number | undefined => {
    if (!p) return undefined;
    const setId = p.assignedSetId || (p.poolMode === 'set' ? p.poolSetId : undefined);
    return setId ? settings.sets.find((s) => s.id === setId)?.year : undefined;
  };

  const isAnimating = stage === 'tearing' || stage === 'sliding_cards';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-100">Booster Pack Shop &amp; Opening Table</h2>
          <p className="text-xs text-slate-400">
            Buy unopened packs with your earned currencies (or enable Sandbox Free Mode in Settings), tear open seals, and reveal cards!
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex bg-slate-900 p-1 rounded-lg border border-slate-800 text-xs">
            <button
              type="button"
              onClick={() => {
                setProductMode('packs');
                setShopMsg(null);
              }}
              className={`px-3 py-1 rounded-md font-semibold inline-flex items-center gap-1.5 ${
                productMode === 'packs' ? 'bg-amber-500 text-slate-950' : 'text-slate-400'
              }`}
            >
              <Package size={13} /> Booster Packs
            </button>
            <button
              type="button"
              onClick={() => {
                setProductMode('boxes');
                setShopMsg(null);
              }}
              className={`px-3 py-1 rounded-md font-semibold inline-flex items-center gap-1.5 ${
                productMode === 'boxes' ? 'bg-amber-500 text-slate-950' : 'text-slate-400'
              }`}
            >
              <Box size={13} /> Box Sets ({tcg.boxSets.length})
            </button>
          </div>
          <button
            type="button"
            onClick={() => setSubTab('collection')}
            className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-medium text-sky-300 inline-flex items-center gap-1.5"
          >
            <BookPlus size={13} /> Binders ({tcg.collection.reduce((s, e) => s + e.quantity, 0)} cards)
          </button>
        </div>
      </div>

      {productMode === 'boxes' ? (
        tcg.boxSets.length === 0 ? (
          <div className="rounded-xl bg-[#131826] border border-dashed border-slate-700 p-10 text-center space-y-3">
            <div className="text-sm text-slate-300">No Collector Box Sets created yet.</div>
            <button
              type="button"
              onClick={() => setSubTab('box_sets')}
              className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-xs font-bold text-slate-950"
            >
              Create a Collector Box Set
            </button>
          </div>
        ) : (
          <div className="grid lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-5 rounded-2xl bg-[#131826] border border-slate-800 p-5 space-y-4">
              <div className="flex flex-wrap gap-2">
                {tcg.boxSets.map((b) => {
                  const qty = activeProfile.boxInventory[b.id] ?? 0;
                  return (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => {
                        setSelectedBoxId(b.id);
                        setOpenedBoxReveal(null);
                        setShopMsg(null);
                      }}
                      className={`px-3 py-1.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 ${
                        selectedBox?.id === b.id
                          ? 'bg-slate-800 border-amber-400 text-white'
                          : 'bg-slate-950 border-slate-800 text-slate-400'
                      }`}
                    >
                      <span>{b.name}</span>
                      {!isSandbox && (
                        <span className="px-1.5 rounded-full bg-amber-500/20 text-amber-300 text-[10px]">
                          {qty}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {selectedBox && (() => {
                const promo = selectedBox.featuredPromo;
                const promoEntity = promo
                  ? promo.cardKind === 'character'
                    ? studio.cards.find((c) => c.id === promo.entityId)
                    : promo.cardKind === 'pet'
                      ? studio.pets.find((p) => p.id === promo.entityId)
                      : promo.cardKind === 'instant'
                        ? (studio.instants ?? []).find((i) => i.id === promo.entityId)
                        : studio.equipment.find((eq) => eq.id === promo.entityId)
                  : undefined;
                const promoPreview =
                  promo && promoEntity ? (
                    <div className="w-[58px] h-[84px] overflow-hidden rounded">
                      <div className="w-44 origin-top-left scale-[0.33] pointer-events-none">
                        <CardRenderer
                          world={activeWorld}
                          kind={promo.cardKind}
                          entity={promoEntity}
                          variationId={promo.variationId}
                          promoStatBoosts={promo.statBoosts}
                          promoLabel={promo.badgeLabel}
                          size="sm"
                          disable3D
                          showTitleCard={false}
                          ignoreGlobalScale
                        />
                      </div>
                    </div>
                  ) : undefined;
                const promoDetailPreview =
                  promo && promoEntity ? (
                    <CardRenderer
                      world={activeWorld}
                      kind={promo.cardKind}
                      entity={promoEntity}
                      variationId={promo.variationId}
                      promoStatBoosts={promo.statBoosts}
                      promoLabel={promo.badgeLabel}
                      size="md"
                      disable3D
                    />
                  ) : undefined;

                return (
                <>
                  {settings.featureToggles.objects3D ? (
                    <div className="flex flex-col items-center py-2">
                      <Box3DObject
                        key={selectedBox.id}
                        variant="collector_box"
                        frontImage={selectedBox.boxImage}
                        title={selectedBox.name}
                        subtitle={selectedBox.description}
                        accentColor={selectedBox.accentColor}
                        wrap3D={selectedBox.wrap3D}
                        promoPreview={promoPreview}
                        promoDetailPreview={promoDetailPreview}
                        isOpening={boxStage === 'unsealing' || boxStage === 'emerging'}
                        onClick={handleOpenBox}
                      />
                    </div>
                  ) : (
                    <div
                      onClick={handleOpenBox}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => e.key === 'Enter' && handleOpenBox()}
                      className={`h-60 rounded-2xl relative cursor-pointer select-none group ${
                        boxStage === 'unsealing' ? 'animate-pack-shake' : ''
                      }`}
                    >
                      {promoDetailPreview && (
                        <div
                          data-promo-hover-detail="true"
                          className="hidden group-hover:block pointer-events-none absolute left-full ml-3 top-1/2 -translate-y-1/2 z-50 rounded-2xl bg-slate-950/95 border-2 p-2.5 shadow-2xl space-y-1.5 backdrop-blur-md"
                          style={{
                            borderColor: selectedBox.accentColor,
                            boxShadow: `0 18px 40px rgba(0,0,0,0.85), 0 0 24px ${selectedBox.accentColor}55`,
                          }}
                        >
                          <div
                            className="text-[10px] font-black uppercase tracking-wider text-center px-2 py-0.5 rounded-full text-slate-950"
                            style={{ backgroundColor: selectedBox.accentColor }}
                          >
                            Featured Promo
                          </div>
                          {promoDetailPreview}
                        </div>
                      )}
                      {/* Removable Collector Box Top Lid */}
                      <div
                        key={`boxtop_${boxBatchKey}_${boxStage === 'idle' ? 'closed' : 'open'}`}
                        className={`absolute top-0 inset-x-0 h-8 rounded-t-2xl z-20 border-2 border-b border-dashed flex items-center justify-center ${
                          boxStage === 'unsealing' || boxStage === 'emerging' || boxStage === 'revealed'
                            ? 'box-lid-open'
                            : ''
                        }`}
                        style={{
                          borderColor: selectedBox.accentColor,
                          background: `linear-gradient(90deg, ${selectedBox.accentColor}dd, #f8fafc99, ${selectedBox.accentColor}dd)`,
                        }}
                      >
                        <span className="text-[9px] font-black uppercase tracking-widest text-slate-950">
                          SEALED BOX LID
                        </span>
                      </div>

                      {(boxStage === 'unsealing' || boxStage === 'emerging') && (
                        <div
                          className="absolute top-6 inset-x-4 h-3 rounded-full blur-sm z-10 animate-pulse"
                          style={{ backgroundColor: selectedBox.accentColor }}
                        />
                      )}

                      <div
                        className="absolute top-7 bottom-0 inset-x-0 rounded-b-2xl overflow-hidden border-2 border-t-0 shadow-xl"
                        style={{ borderColor: selectedBox.accentColor }}
                      >
                        <ArtworkDisplay
                          image={selectedBox.boxImage}
                          name={selectedBox.name}
                          accentColor={selectedBox.accentColor}
                          fallbackIcon={{ kind: 'lucide', value: 'Box' }}
                        />
                        <div className="absolute inset-x-0 bottom-0 p-3 bg-gradient-to-t from-black/95 via-black/75 to-transparent">
                          <div className="text-sm font-extrabold text-white">{selectedBox.name}</div>
                          <div className="text-[11px] text-slate-300 line-clamp-2">{selectedBox.description}</div>
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="flex items-center justify-between text-xs px-3 py-2 rounded-lg bg-slate-950 border border-slate-800">
                    <span className="text-slate-400">Box Inventory</span>
                    <span className="font-bold text-emerald-300">
                      {isSandbox ? 'Unlimited (Sandbox)' : `${ownedBoxCount} Unopened`}
                    </span>
                  </div>

                  <div className="text-xs px-3 py-2 rounded-lg bg-slate-950/70 border border-slate-800 flex items-center justify-between">
                    <span className="text-slate-400 inline-flex items-center gap-1">
                      Est. Value
                      <InfoTooltip text="Estimated combined value of included promo and packs." />
                    </span>
                    <span className="font-bold text-amber-300 inline-flex items-center gap-1">
                      <CurrencyIcon currency={primaryCurrency} size={12} />
                      {estimateBoxSetValue(selectedBox, activeWorld)} {primaryCurrency?.name ?? 'Coins'}
                    </span>
                  </div>

                  <button
                    type="button"
                    disabled={!isSandbox && ownedBoxCount < 1}
                    onClick={handleOpenBox}
                    title="Unseal this Box Set to claim its promo card and packs"
                    className="w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold disabled:opacity-40 inline-flex items-center justify-center gap-1.5"
                  >
                    <Box size={14} /> Open Box Set
                  </button>

                  {settings.featureToggles.currencies && selectedBox.prices.length > 0 && (
                    <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-3 space-y-2 text-xs">
                      <div className="font-bold text-amber-300 flex items-center gap-1">
                        <ShoppingBag size={12} /> Buy Box Set
                      </div>
                      {selectedBox.prices.map((pr, idx) => {
                        const c = settings.currencies.find((x) => x.id === pr.currencyId);
                        if (!c) return null;
                        const bal = activeProfile.currencies[c.id] ?? 0;
                        return (
                          <div key={idx} className="flex items-center justify-between">
                            <span className="inline-flex items-center gap-1">
                              <CurrencyIcon currency={c} size={12} />
                              <strong style={{ color: c.color }}>{pr.amount}</strong> {c.name}{' '}
                              <span className="text-slate-500">(bal: {bal})</span>
                            </span>
                            <button
                              type="button"
                              disabled={!isSandbox && bal < pr.amount}
                              onClick={() => {
                                const res = buyBoxSet(selectedBox.id, c.id, 1);
                                setShopMsg({
                                  text: res.ok ? `Purchased 1× ${selectedBox.name}!` : res.error ?? 'Failed.',
                                  isError: !res.ok,
                                });
                              }}
                              className="px-3 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-bold disabled:opacity-40"
                            >
                              Buy Box
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {shopMsg && (
                    <div
                      className={`text-xs px-3 py-2 rounded-lg flex items-center gap-1.5 ${
                        shopMsg.isError
                          ? 'bg-rose-950/60 border border-rose-500/40 text-rose-200'
                          : 'bg-emerald-950/50 border border-emerald-500/40 text-emerald-200'
                      }`}
                    >
                      <AlertCircle size={13} /> {shopMsg.text}
                    </div>
                  )}
                </>
                );
              })()}
            </div>

            {/* Right: Unsealed Box Showcase */}
            <div className="lg:col-span-7 rounded-2xl bg-[#131826] border border-slate-800 p-6 min-h-[380px] space-y-4">
              <h3 className="text-sm font-bold text-amber-300 flex items-center gap-1.5 border-b border-slate-800 pb-3">
                <Sparkles size={15} /> Box Unsealing Pedestal
              </h3>
              {boxStage === 'unsealing' ? (
                <div className="h-64 flex flex-col items-center justify-center gap-3 border border-amber-500/40 rounded-xl bg-slate-950/60">
                  <Sparkles size={32} className="text-amber-400 animate-spin" />
                  <span className="text-sm font-extrabold text-amber-200 animate-pulse">
                    Unsealing {selectedBox?.name} — Lifting Top Seal...
                  </span>
                </div>
              ) : !openedBoxReveal ? (
                <div className="h-64 flex flex-col items-center justify-center text-xs text-slate-500 gap-2 border border-dashed border-slate-800 rounded-xl">
                  <Box size={32} className="text-slate-700" />
                  <span>Unseal a Collector Box Set on the left to watch its Promo &amp; Booster Packs emerge here!</span>
                </div>
              ) : (
                <div key={`boxrev_${boxBatchKey}`} className="space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-base font-extrabold text-slate-100">
                      Unsealed: {openedBoxReveal.boxName}
                    </div>
                    <button
                      type="button"
                      onClick={() => setProductMode('packs')}
                      className="px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-xs font-bold text-white"
                    >
                      Go Open Your Booster Packs &rarr;
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-6 items-start">
                    {openedBoxReveal.promo && (() => {
                      const pr = openedBoxReveal.promo;
                      const ent = resolveEntity({
                        cardKind: pr.cardKind,
                        entityId: pr.entityId,
                        variationId: pr.variationId,
                        rarityId: '',
                      });
                      if (!ent) return null;
                      const promoVal = estimateCardValue(
                        pr.cardKind,
                        pr.entityId,
                        pr.variationId,
                        activeWorld,
                        pr.promoStatBoosts
                      );
                      return (
                        <div className="flex flex-col items-center gap-2 box-item-emerge relative">
                          {pr.newKind && (
                            <span className="px-2.5 py-0.5 rounded-full bg-gradient-to-r from-amber-400 via-yellow-300 to-sky-400 text-slate-950 text-[10px] font-black uppercase tracking-wider shadow-lg">
                              {pr.newKind === 'new_evolution'
                                ? 'NEW EVOLUTION!'
                                : pr.newKind === 'new_variant'
                                  ? 'NEW VARIANT!'
                                  : 'NEW TO COLLECTION!'}
                            </span>
                          )}
                          <div className={pr.newKind ? 'new-pull-aura' : ''}>
                            <CardRenderer
                              world={activeWorld}
                              kind={pr.cardKind}
                              entity={ent}
                              variationId={pr.variationId}
                              promoStatBoosts={pr.promoStatBoosts}
                              promoLabel={pr.promoLabel ?? 'BOX PROMO'}
                              size="md"
                            />
                          </div>
                          <div className="px-3 py-1 rounded-lg bg-amber-500/15 border border-amber-400/40 text-xs font-bold text-amber-200 inline-flex items-center gap-1">
                            <CurrencyIcon currency={primaryCurrency} size={11} />
                            Est. Value: {promoVal} {primaryCurrency?.shortLabel ?? 'Coins'}
                          </div>
                        </div>
                      );
                    })()}

                    <div className="flex-1 min-w-[240px] space-y-3">
                      <div className="text-xs font-bold text-sky-300">
                        Booster Packs Unsealed &amp; Added to Inventory (Click any pack to open):
                      </div>
                      <div className="flex flex-wrap gap-4">
                        {openedBoxReveal.packsAdded.map((pa, idx) => {
                          const pDef = tcg.boosterPacks.find((p) => p.id === pa.packId);
                          if (!pDef) return null;
                          return (
                            <div
                              key={idx}
                              onClick={() => {
                                setSelectedPackId(pDef.id);
                                setProductMode('packs');
                              }}
                              role="button"
                              tabIndex={0}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  setSelectedPackId(pDef.id);
                                  setProductMode('packs');
                                }
                              }}
                              style={{ animationDelay: `${(idx + 1) * 110}ms` }}
                              className="box-item-emerge w-36 h-52 rounded-xl overflow-hidden border-2 relative cursor-pointer shadow-xl hover:scale-105 transition flex flex-col justify-between group"
                            >
                              <div className="absolute inset-0">
                                <ArtworkDisplay
                                  image={pDef.wrapperImage}
                                  name={pDef.name}
                                  accentColor={pDef.accentColor}
                                  fallbackIcon={{ kind: 'lucide', value: 'Package' }}
                                />
                              </div>
                              <div className="relative z-10 p-2 flex justify-between items-center text-[9px] font-black">
                                <span
                                  className="px-1.5 py-0.5 rounded-full text-slate-950"
                                  style={{ backgroundColor: pDef.accentColor }}
                                >
                                  +{pa.quantity} PACK{pa.quantity > 1 ? 'S' : ''}
                                </span>
                                <span className="px-1.5 py-0.5 rounded bg-black/75 text-slate-200">
                                  {pDef.cardsPerPack} Cards
                                </span>
                              </div>
                              <div className="relative z-10 p-2.5 bg-gradient-to-t from-black/95 via-black/75 to-transparent mt-auto">
                                <div className="text-xs font-extrabold text-white leading-tight">{pDef.name}</div>
                                <div className="text-[9px] text-sky-300 font-semibold mt-0.5">Open &rarr;</div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        )
      ) : tcg.boosterPacks.length === 0 ? (
        <div className="rounded-xl bg-[#131826] border border-dashed border-slate-700 p-10 text-center space-y-3">
          <div className="text-sm text-slate-300">No booster packs designed yet.</div>
          <button
            type="button"
            onClick={() => setSubTab('packs_design')}
            className="px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-xs font-bold text-white"
          >
            Create Pack
          </button>
        </div>
      ) : (
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          {/* Left: Physical Foil Pack Tear Stage */}
          <div className="lg:col-span-4 rounded-2xl bg-[#131826] border border-slate-800 p-5 flex flex-col items-center gap-4">
            {/* Pack Showcase Strip */}
            <div className="flex flex-wrap justify-center gap-2 w-full">
              {tcg.boosterPacks.map((p) => {
                const qty = activeProfile.packInventory[p.id] ?? 0;
                return (
                  <button
                    key={p.id}
                    type="button"
                    disabled={isAnimating}
                    onClick={() => {
                      setSelectedPackId(p.id);
                      setStage('idle');
                      setCurrentPulls([]);
                      setShopMsg(null);
                    }}
                    className={`px-3 py-1.5 rounded-lg border text-xs font-semibold transition inline-flex items-center gap-1.5 ${
                      pack?.id === p.id
                        ? 'bg-slate-800 border-sky-400 text-white shadow'
                        : 'bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-600'
                    }`}
                  >
                    <span>{p.name}</span>
                    {!isSandbox && (
                      <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                        qty > 0 ? 'bg-sky-500/20 text-sky-300' : 'bg-slate-800 text-slate-500'
                      }`}>
                        {qty}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {pack && (
              <div className="w-full flex items-center justify-between text-xs px-3 py-1.5 rounded-lg bg-slate-950/80 border border-slate-800">
                <span className="text-slate-400 inline-flex items-center gap-1.5">
                  <Package size={13} className="text-sky-400" /> Inventory:
                </span>
                <span className={`font-bold ${isSandbox || ownedCount > 0 ? 'text-emerald-300' : 'text-rose-300'}`}>
                  {isSandbox ? 'Unlimited (Sandbox)' : `${ownedCount} Unopened`}
                </span>
              </div>
            )}

            {/* Booster Pack with Separate Tearable Top Crimp (or 3D Object when enabled) */}
            {pack && (settings.featureToggles.objects3D ? (
              <div className="my-2">
                <Box3DObject
                  variant="booster_pack"
                  frontImage={pack.wrapperImage}
                  title={pack.name}
                  accentColor={pack.accentColor}
                  wrap3D={pack.wrap3D}
                  isOpening={stage === 'tearing' || stage === 'sliding_cards'}
                  topBadge={
                    <div className="flex justify-between items-center gap-1.5 w-full text-[9px] font-bold">
                      <span className="px-2 py-0.5 rounded-full bg-black/75 border border-white/15 text-slate-200">
                        {buildPackPool(pack, studio).length} in pool
                      </span>
                      <div className="flex items-center gap-1">
                        {getPackSetYear(pack) && (
                          <span className="px-1.5 py-0.5 rounded bg-black/80 border border-amber-400/50 text-amber-200 font-black">
                            {getPackSetYear(pack)}
                          </span>
                        )}
                        <span
                          className="px-2 py-0.5 rounded-full font-black text-slate-950"
                          style={{ backgroundColor: pack.accentColor }}
                        >
                          {pack.cardsPerPack} CARDS
                        </span>
                      </div>
                    </div>
                  }
                  bottomOverlay={
                    <div className="text-[11px] text-amber-300 font-semibold">
                      {isAnimating ? 'Opening...' : 'Click to Open'}
                    </div>
                  }
                  onClick={() => handleOpenPacks(1)}
                />
              </div>
            ) : (
              <div
                onClick={() => handleOpenPacks(1)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => e.key === 'Enter' && handleOpenPacks(1)}
                className={`relative w-52 h-80 cursor-pointer select-none group mt-2 ${
                  stage === 'tearing' ? 'animate-pack-shake' : ''
                }`}
              >
                {/* Top Foil Crimp Strip (tears & slides off!) */}
                <div
                  key={`top_${emergeBatchKey}_${stage === 'idle' ? 'closed' : 'open'}`}
                  className={`absolute top-0 inset-x-0 h-8 rounded-t-2xl z-20 border-2 border-b border-dashed flex items-center justify-center overflow-hidden ${
                    stage === 'tearing' || stage === 'sliding_cards' || stage === 'ready_table'
                      ? 'pack-top-tear'
                      : ''
                  }`}
                  style={{
                    borderColor: pack.accentColor,
                    background: `linear-gradient(90deg, ${pack.accentColor}cc, #e2e8f0aa, ${pack.accentColor}cc)`,
                  }}
                >
                  <span className="text-[9px] font-black uppercase tracking-widest text-slate-950">
                    TEAR HERE
                  </span>
                </div>

                {/* Open Top Glow Seam */}
                {(stage === 'tearing' || stage === 'sliding_cards') && (
                  <div
                    className="absolute top-6 inset-x-3 h-3 rounded-full blur-sm z-10 animate-pulse"
                    style={{ backgroundColor: pack.accentColor }}
                  />
                )}

                {/* Pack Body */}
                <div
                  className="absolute top-7 bottom-0 inset-x-0 rounded-b-2xl overflow-hidden border-2 border-t-0 shadow-2xl transition group-hover:scale-[1.02]"
                  style={{
                    borderColor: pack.accentColor,
                    boxShadow: `0 12px 32px ${pack.accentColor}38`,
                  }}
                >
                  <ArtworkDisplay
                    image={pack.wrapperImage}
                    name={pack.name}
                    accentColor={pack.accentColor}
                    fallbackIcon={{ kind: 'lucide', value: 'PackageOpen' }}
                  />
                  {getPackSetYear(pack) && (
                    <div
                      data-pack-year="true"
                      className="absolute top-2 right-2 z-20 px-1.5 py-0.5 rounded bg-black/80 border border-amber-400/50 text-amber-200 text-[10px] font-black shadow"
                    >
                      {getPackSetYear(pack)}
                    </div>
                  )}
                  <div className="absolute inset-x-0 bottom-0 p-3.5 bg-gradient-to-t from-black/95 via-black/75 to-transparent">
                    <div
                      className="inline-block px-2 py-0.5 rounded-full text-[9px] font-black text-slate-950 mb-1"
                      style={{ backgroundColor: pack.accentColor }}
                    >
                      {pack.cardsPerPack} CARDS
                    </div>
                    <div className="text-sm font-extrabold text-white">{pack.name}</div>
                    <div className="text-[11px] text-amber-300 font-semibold mt-0.5">
                      {isAnimating ? 'Opening Pack...' : 'Click Pack to Tear Open!'}
                    </div>
                  </div>
                </div>
              </div>
            ))}

            <div className="flex flex-wrap justify-center gap-2 w-full">
              <button
                type="button"
                disabled={isAnimating || !pack || (!isSandbox && ownedCount < 1)}
                onClick={() => handleOpenPacks(1)}
                className="flex-1 px-3 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold inline-flex items-center justify-center gap-1.5 disabled:opacity-40"
              >
                <PackageOpen size={14} /> Open 1x
              </button>
              <button
                type="button"
                disabled={isAnimating || !pack || (!isSandbox && ownedCount < 5)}
                onClick={() => handleOpenPacks(5)}
                className="px-3 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold disabled:opacity-40"
              >
                5x
              </button>
              <button
                type="button"
                disabled={isAnimating || !pack || (!isSandbox && ownedCount < 10)}
                onClick={() => handleOpenPacks(10)}
                className="px-3 py-2 rounded-lg bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold disabled:opacity-40"
              >
                10x
              </button>
            </div>

            {/* Pack Shop Purchase Controls */}
            {pack && settings.featureToggles.currencies && (
              <div className="w-full rounded-xl bg-slate-950/80 border border-slate-800 p-3 space-y-2">
                <div className="text-[11px] font-bold text-amber-300 flex items-center gap-1.5">
                  <ShoppingBag size={12} /> Purchase {pack.name}
                </div>
                {pack.prices && pack.prices.length > 0 ? (
                  <div className="space-y-1.5">
                    {pack.prices.map((pr, idx) => {
                      const cur = settings.currencies.find((c) => c.id === pr.currencyId);
                      if (!cur) return null;
                      const bal = activeProfile.currencies[cur.id] ?? 0;
                      return (
                        <div key={idx} className="flex items-center justify-between gap-2 text-xs">
                          <span className="inline-flex items-center gap-1 text-slate-300">
                            <CurrencyIcon currency={cur} size={12} />
                            <strong style={{ color: cur.color }}>{pr.amount}</strong> {cur.name}
                            <span className="text-[10px] text-slate-500">(bal: {bal})</span>
                          </span>
                          <div className="flex gap-1">
                            <button
                              type="button"
                              disabled={!isSandbox && bal < pr.amount}
                              onClick={() => {
                                const res = buyBoosterPack(pack.id, cur.id, 1);
                                setShopMsg({
                                  text: res.ok ? `Purchased 1× ${pack.name}!` : res.error ?? 'Purchase failed.',
                                  isError: !res.ok,
                                });
                              }}
                              className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-[11px] font-bold text-white disabled:opacity-40"
                            >
                              Buy 1
                            </button>
                            <button
                              type="button"
                              disabled={!isSandbox && bal < pr.amount * 5}
                              onClick={() => {
                                const res = buyBoosterPack(pack.id, cur.id, 5);
                                setShopMsg({
                                  text: res.ok ? `Purchased 5× ${pack.name}!` : res.error ?? 'Purchase failed.',
                                  isError: !res.ok,
                                });
                              }}
                              className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-[11px] font-semibold text-slate-200 disabled:opacity-40"
                            >
                              ×5
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="text-[11px] text-slate-500">
                    Reward-only. Set a price in Packs to buy.
                  </div>
                )}

                {shopMsg && (
                  <div
                    className={`text-[11px] px-2.5 py-1.5 rounded-lg flex items-center gap-1.5 ${
                      shopMsg.isError
                        ? 'bg-rose-950/60 border border-rose-500/40 text-rose-200'
                        : 'bg-emerald-950/50 border border-emerald-500/40 text-emerald-200'
                    }`}
                  >
                    <AlertCircle size={12} /> {shopMsg.text}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Right: Ready to Open Velvet Table */}
          <div className="lg:col-span-8 rounded-2xl bg-gradient-to-br from-[#121a28] via-[#0e1522] to-[#131826] border border-slate-800 p-5 space-y-4 min-h-[420px]">
            <div className="flex items-center justify-between border-b border-slate-800/80 pb-3">
              <h3 className="text-sm font-bold text-slate-200 flex items-center gap-1.5">
                <Sparkles size={15} className="text-amber-400" />
                {stage === 'tearing'
                  ? 'Tearing Foil Top...'
                  : stage === 'sliding_cards'
                    ? 'Cards Sliding to Table...'
                    : currentPulls.length > 0
                      ? `Ready to Open Table (${currentPulls.length} Cards)`
                      : 'Ready to Open Table'}
              </h3>
              {currentPulls.some((s) => !s.flipped) && (
                <button
                  type="button"
                  onClick={() => setCurrentPulls((prev) => prev.map((s) => ({ ...s, flipped: true })))}
                  className="px-3.5 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-xs font-bold text-amber-200 inline-flex items-center gap-1.5"
                >
                  <Eye size={13} /> Reveal All ({currentPulls.filter((s) => !s.flipped).length})
                </button>
              )}
            </div>

            {currentPulls.length === 0 ? (
              <div className="h-72 flex flex-col items-center justify-center gap-2 text-xs text-slate-500 border border-dashed border-slate-800 rounded-xl">
                <PackageOpen size={28} className="text-slate-700" />
                <span>
                  {stage === 'tearing'
                    ? 'Ripping open the top seal...'
                    : 'Click the booster pack on the left to tear it open and slide cards onto the table!'}
                </span>
              </div>
            ) : (
              <div key={emergeBatchKey} className="space-y-4">
                {currentPulls.some((s) => s.flipped) && (() => {
                  const revealedTotal = currentPulls
                    .filter((s) => s.flipped)
                    .reduce(
                      (sum, s) =>
                        sum +
                        estimateCardValue(
                          s.pull.cardKind,
                          s.pull.entityId,
                          s.pull.variationId,
                          activeWorld,
                          s.pull.promoStatBoosts
                        ),
                      0
                    );
                  return (
                    <div className="px-3 py-1.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-xs flex items-center justify-between">
                      <span className="text-amber-200 font-semibold">Total Revealed Value:</span>
                      <span className="font-extrabold text-amber-300 inline-flex items-center gap-1">
                        <CurrencyIcon currency={primaryCurrency} size={12} />
                        {revealedTotal} {primaryCurrency?.name ?? 'Coins'}
                      </span>
                    </div>
                  );
                })()}
                <div className="flex flex-wrap gap-4 justify-center sm:justify-start">
                  {currentPulls.map((slot, idx) => {
                    const entity = resolveEntity(slot.pull);
                    if (!entity) return null;
                    const rar = settings.rarities.find((r) => r.id === slot.pull.rarityId);

                    if (!slot.flipped) {
                      return (
                        <CardBackRenderer
                          key={idx}
                          world={activeWorld}
                          setId={slot.pull.setId ?? entity.setId}
                          size="sm"
                          borderColorOverride={rar?.color}
                          className="pack-card-emerge shadow-xl"
                          style={{
                            animationDelay: `${Math.min(idx, 12) * 75}ms`,
                            boxShadow: `0 0 22px ${rar?.color ?? '#38bdf8'}44`,
                          }}
                          onClick={() =>
                            setCurrentPulls((prev) =>
                              prev.map((item, i) => (i === idx ? { ...item, flipped: true } : item))
                            )
                          }
                          overlayContent={
                            <>
                              <span className="text-xs font-bold text-slate-100 drop-shadow">Flip</span>
                              {rar && (
                                <span
                                  className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-black/55"
                                  style={{ color: rar.color }}
                                >
                                  {rar.name} Aura
                                </span>
                              )}
                              {slot.pull.slotLabel && (
                                <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-900/90 text-amber-300 border border-white/10">
                                  {slot.pull.slotLabel}
                                </span>
                              )}
                            </>
                          }
                        />
                      );
                    }

                    const estVal = estimateCardValue(
                      slot.pull.cardKind,
                      slot.pull.entityId,
                      slot.pull.variationId,
                      activeWorld,
                      slot.pull.promoStatBoosts
                    );

                    return (
                      <div key={idx} className="animate-card-flip flex flex-col items-center gap-1.5 relative">
                        {slot.newKind && (
                          <span className="px-2 py-0.5 rounded-full bg-gradient-to-r from-amber-400 via-yellow-300 to-cyan-300 text-slate-950 text-[9px] font-black uppercase tracking-wider shadow-md z-30">
                            {slot.newKind === 'new_evolution'
                              ? 'NEW EVOLUTION!'
                              : slot.newKind === 'new_variant'
                                ? 'NEW VARIANT!'
                                : 'NEW CARD!'}
                          </span>
                        )}
                        <div className={slot.newKind ? 'new-pull-aura' : ''}>
                          <CardRenderer
                            world={activeWorld}
                            kind={slot.pull.cardKind}
                            entity={entity}
                            variationId={slot.pull.variationId}
                            setIdOverride={slot.pull.setId}
                            promoStatBoosts={slot.pull.promoStatBoosts}
                            promoLabel={slot.pull.promoLabel}
                            size="sm"
                          />
                        </div>
                        <div className="w-full px-2.5 py-1 rounded-lg bg-slate-950/90 border border-amber-500/30 flex items-center justify-between text-[11px]">
                          <span className="text-slate-400">Est. Value</span>
                          <span className="font-extrabold text-amber-300 inline-flex items-center gap-1">
                            <CurrencyIcon currency={primaryCurrency} size={10} /> {estVal}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
