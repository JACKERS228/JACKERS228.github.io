import React, { useState } from 'react';
import {
  ArrowLeft,
  Award,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Layers,
  Minus,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { CardRenderer, clampCardScale } from '../../components/cards/CardRenderer';
import { CardStackWrapper } from '../../components/cards/CardStackWrapper';
import { CardTitleCard } from '../../components/cards/CardTitleCard';
import { GradedCardSlab } from '../../components/cards/GradedCardSlab';
import { CurrencyIcon } from '../../components/common/CurrencyBadge';
import { InfoTooltip } from '../../components/common/InfoTooltip';
import { ArtworkDisplay } from '../../components/media/MediaDisplay';
import { ImageRefPicker } from '../../components/media/MediaPicker';
import { calculateGradingCost, computeDeteriorationSteps, getGradingConfig } from '../../engine/gradingEngine';
import { estimateCardValue } from '../../engine/marketEngine';
import { useGameStore } from '../../store/useGameStore';
import type { CardGradeRecord, CardKind, CollectionBinderDef, CollectionEntry } from '../../types';
import { makeId } from '../../utils/id';

export const CollectionBinderView: React.FC = () => {
  const {
    activeWorld,
    addDirectToCollection,
    setCollectionQuantity,
    gradeCollectionCard,
    upsertBinder,
    deleteBinder,
  } = useGameStore();

  const [viewMode, setViewMode] = useState<'binders' | 'all_cards'>('binders');
  const [openBinderId, setOpenBinderId] = useState<string | null>(null);
  const [spreadIndex, setSpreadIndex] = useState(0); // 0 = pages 1-2 (18 pockets)
  const [editingBinderId, setEditingBinderId] = useState<string | null>(null);
  const [pickingSlotIndex, setPickingSlotIndex] = useState<number | null>(null);
  const [inspectedCard, setInspectedCard] = useState<{ entry: CollectionEntry; slotIdx?: number } | null>(null);
  const [gradingFeedback, setGradingFeedback] = useState<{
    error?: string;
    result?: {
      gradedEntry: CollectionEntry;
      grade: CardGradeRecord;
      costPaid: number;
      currencyId: string;
      deteriorationSteps: number;
    };
  } | null>(null);

  // All Cards filter state
  const [search, setSearch] = useState('');
  const [kindFilter, setKindFilter] = useState<'all' | CardKind>('all');
  const [rarityFilter, setRarityFilter] = useState('all');
  const [directModal, setDirectModal] = useState(false);
  const [directVarId, setDirectVarId] = useState('');

  if (!activeWorld) return null;
  const { tcg, studio, settings } = activeWorld;
  const cardScale = clampCardScale(settings.cardAppearance?.cardScale);
  const scaledPocketMinH = Math.round(275 * cardScale);

  const resolveEntity = (kind: CardKind, entityId: string) => {
    if (kind === 'character') return studio.cards.find((c) => c.id === entityId);
    if (kind === 'pet') return studio.pets.find((p) => p.id === entityId);
    if (kind === 'instant') return (studio.instants ?? []).find((i) => i.id === entityId);
    return studio.equipment.find((e) => e.id === entityId);
  };

  const resolveEntry = (entryId: string) => tcg.collection.find((e) => e.id === entryId);

  const openBinder = openBinderId
    ? tcg.binders.find((b) => b.id === openBinderId)
    : undefined;
  const editingBinder = editingBinderId
    ? tcg.binders.find((b) => b.id === editingBinderId)
    : undefined;

  const handleCreateBinder = () => {
    const created: CollectionBinderDef = {
      id: makeId('binder'),
      name: `Collector Binder #${tcg.binders.length + 1}`,
      description: 'Custom trading card binder.',
      coverColor: '#1e293b',
      spineColor: '#38bdf8',
      slotsPerPage: 9,
      entryIds: [],
      createdAt: Date.now(),
    };
    upsertBinder(created);
    setEditingBinderId(created.id);
  };

  const setPocketEntry = (binder: CollectionBinderDef, slotIdx: number, entryId: string) => {
    const next = [...binder.entryIds];
    while (next.length <= slotIdx) next.push('');
    next[slotIdx] = entryId;
    // Trim trailing empty pockets
    while (next.length > 0 && next[next.length - 1] === '') next.pop();
    upsertBinder({ ...binder, entryIds: next });
  };

  const totalOwned = tcg.collection.reduce((sum, e) => sum + e.quantity, 0);
  const chosenVar = directVarId || settings.variations[0]?.id || 'var_std';

  const filteredCollection = tcg.collection.filter((entry) => {
    if (kindFilter !== 'all' && entry.cardKind !== kindFilter) return false;
    const entity = resolveEntity(entry.cardKind, entry.entityId);
    if (!entity) return false;
    if (rarityFilter !== 'all' && entity.rarityId !== rarityFilter) return false;
    if (search && !entity.name.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });

  const renderOpenBinderContent = () => {
    if (!openBinder) return null;
    const perPage = 9;
    const spreadBase = spreadIndex * (perPage * 2);
    const totalSpreads = Math.max(
      2,
      Math.ceil((openBinder.entryIds.length + 1) / (perPage * 2))
    );

    const renderPage = (pageOffset: number, pageNumber: number) => {
      const start = spreadBase + pageOffset * perPage;
      return (
        <div
          key={`page_${spreadIndex}_${pageOffset}`}
          className="flex-1 rounded-xl bg-[#0b101b] border border-slate-700/80 p-3.5 space-y-2.5 binder-page-flip shadow-inner"
        >
          <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-slate-500">
            <span>Page {pageNumber}</span>
            <span>3×3 Pockets</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3.5 pt-2">
            {Array.from({ length: perPage }).map((_, i) => {
              const slotIdx = start + i;
              const entryId = openBinder.entryIds[slotIdx] ?? '';
              const entry = entryId ? resolveEntry(entryId) : undefined;
              const entity = entry ? resolveEntity(entry.cardKind, entry.entityId) : undefined;

              if (entry && entity) {
                const rarColor =
                  settings.rarities.find((r) => r.id === entity.rarityId)?.color ?? '#38bdf8';
                return (
                  <div key={slotIdx} className="relative group flex flex-col items-center gap-1.5 p-1.5">
                    <div
                      className="w-full rounded-xl bg-slate-950/90 border border-slate-700/80 p-2 flex items-stretch justify-center relative"
                      style={{ minHeight: `${scaledPocketMinH}px` }}
                    >
                      {entry.grade ? (
                        <GradedCardSlab
                          world={activeWorld}
                          kind={entry.cardKind}
                          entity={entity}
                          grade={entry.grade}
                          variationId={entry.variationId}
                          setIdOverride={entry.setId}
                          promoStatBoosts={entry.promoStatBoosts}
                          promoLabel={entry.promoLabel}
                          size="sm"
                          onClick={() => {
                            setGradingFeedback(null);
                            setInspectedCard({ entry, slotIdx });
                          }}
                        />
                      ) : (
                        <CardStackWrapper count={entry.quantity} accentColor={rarColor} fullSize>
                          <CardRenderer
                            world={activeWorld}
                            kind={entry.cardKind}
                            entity={entity}
                            variationId={entry.variationId}
                            setIdOverride={entry.setId}
                            promoStatBoosts={entry.promoStatBoosts}
                            promoLabel={entry.promoLabel}
                            quantityBadge={entry.quantity}
                            size="fill"
                            showTitleCard={false}
                            onClick={() => {
                              setGradingFeedback(null);
                              setInspectedCard({ entry, slotIdx });
                            }}
                          />
                        </CardStackWrapper>
                      )}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setPocketEntry(openBinder, slotIdx, '');
                        }}
                        title="Remove from pocket"
                        className="opacity-0 group-hover:opacity-100 transition absolute top-1 left-1 w-6 h-6 rounded-full bg-rose-600/95 text-white flex items-center justify-center shadow z-30"
                      >
                        <X size={12} />
                      </button>
                    </div>
                    {!entry.grade && (
                      <CardTitleCard
                        name={entity.name}
                        color={rarColor}
                        rarityName={settings.rarities.find((r) => r.id === entity.rarityId)?.name}
                        size="fill"
                        scale={cardScale}
                      />
                    )}
                  </div>
                );
              }

              return (
                <button
                  key={slotIdx}
                  type="button"
                  onClick={() => setPickingSlotIndex(slotIdx)}
                  className="w-full rounded-xl border-2 border-dashed border-slate-800 hover:border-sky-400 bg-slate-950/50 hover:bg-slate-900/80 flex flex-col items-center justify-center gap-1 text-slate-600 hover:text-sky-300 transition"
                  style={{ minHeight: `${scaledPocketMinH}px` }}
                >
                  <Plus size={18} />
                  <span className="text-[10px] font-semibold">Slot Card</span>
                </button>
              );
            })}
          </div>
        </div>
      );
    };

    return (
      <div className="space-y-4">
        {/* Open Binder Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                setOpenBinderId(null);
                setSpreadIndex(0);
              }}
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200 inline-flex items-center gap-1.5"
            >
              <ArrowLeft size={14} /> Close Binder
            </button>
            <div>
              <h2 className="text-lg font-bold text-slate-100">{openBinder.name}</h2>
              <p className="text-[11px] text-slate-400">
                {openBinder.entryIds.filter(Boolean).length} slotted cards • Spread {spreadIndex + 1} of {totalSpreads}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const existing = new Set(openBinder.entryIds.filter(Boolean));
                const missingIds = tcg.collection.map((e) => e.id).filter((id) => !existing.has(id));
                if (missingIds.length === 0) return;
                upsertBinder({
                  ...openBinder,
                  entryIds: [...openBinder.entryIds.filter(Boolean), ...missingIds],
                });
              }}
              className="px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-xs font-semibold text-amber-200 inline-flex items-center gap-1.5"
            >
              <Sparkles size={13} /> Auto-Slot Unassigned Cards
            </button>
            <button
              type="button"
              onClick={() => setEditingBinderId(openBinder.id)}
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200 inline-flex items-center gap-1.5"
            >
              <Pencil size={13} /> Customize Cover
            </button>
          </div>
        </div>

        {/* Physical Open 2-Page Binder */}
        <div
          className="binder-open-anim rounded-2xl p-4 md:p-5 border-4 shadow-2xl flex flex-col lg:flex-row gap-3 items-stretch relative"
          style={{
            backgroundColor: openBinder.coverColor,
            borderColor: openBinder.spineColor,
            boxShadow: `0 18px 45px rgba(0,0,0,0.75)`,
          }}
        >
          {renderPage(0, spreadIndex * 2 + 1)}

          {/* Center Metallic 3-Ring Spine */}
          <div
            className="hidden lg:flex w-8 shrink-0 rounded-lg flex-col items-center justify-evenly py-8 border border-white/10 shadow-inner"
            style={{ backgroundColor: `${openBinder.spineColor}33` }}
          >
            {[0, 1, 2].map((ring) => (
              <div
                key={ring}
                className="w-6 h-9 rounded-full border-4 border-slate-300/80 bg-slate-900 shadow-md"
              />
            ))}
          </div>

          {renderPage(1, spreadIndex * 2 + 2)}
        </div>

        {/* Page Flip Controls */}
        <div className="flex items-center justify-center gap-3">
          <button
            type="button"
            disabled={spreadIndex === 0}
            onClick={() => setSpreadIndex((s) => Math.max(0, s - 1))}
            className="px-4 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 inline-flex items-center gap-1 disabled:opacity-40"
          >
            <ChevronLeft size={14} /> Previous Spread
          </button>
          <span className="text-xs text-slate-400">
            Pages {spreadIndex * 2 + 1}–{spreadIndex * 2 + 2}
          </span>
          <button
            type="button"
            onClick={() => setSpreadIndex((s) => s + 1)}
            className="px-4 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 inline-flex items-center gap-1"
          >
            Next Spread <ChevronRight size={14} />
          </button>
        </div>

        {/* Slot Card Picker Modal */}
        {pickingSlotIndex !== null && (
          <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-50">
            <div className="w-full max-w-4xl max-h-[85vh] flex flex-col rounded-2xl bg-[#131826] border border-slate-700 p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-slate-100">
                  Choose Owned Card for Pocket #{pickingSlotIndex + 1}
                </h3>
                <button
                  type="button"
                  onClick={() => setPickingSlotIndex(null)}
                  className="px-3 py-1 rounded bg-slate-800 text-xs text-slate-300"
                >
                  Cancel
                </button>
              </div>
              <div className="flex flex-wrap gap-4 overflow-y-auto p-4 pt-5">
                {tcg.collection.map((entry) => {
                  const entity = resolveEntity(entry.cardKind, entry.entityId);
                  if (!entity) return null;
                  return (
                    <CardRenderer
                      key={entry.id}
                      world={activeWorld}
                      kind={entry.cardKind}
                      entity={entity}
                      variationId={entry.variationId}
                      setIdOverride={entry.setId}
                      promoStatBoosts={entry.promoStatBoosts}
                      promoLabel={entry.promoLabel}
                      quantityBadge={entry.quantity}
                      size="sm"
                      onClick={() => {
                        setPocketEntry(openBinder, pickingSlotIndex, entry.id);
                        setPickingSlotIndex(null);
                      }}
                    />
                  );
                })}
                {tcg.collection.length === 0 && (
                  <div className="text-xs text-slate-400 py-8 text-center w-full">
                    Your collection is empty! Purchase & open Booster Packs (or enable Sandbox Free Mode) first.
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-5">
      {openBinder ? (
        renderOpenBinderContent()
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-xl font-bold text-slate-100 flex items-center gap-2">
                Binders ({tcg.binders.length}) • {totalOwned} Cards
                <InfoTooltip text="Organize collected cards into custom multi-page binders or view every owned card stack." />
              </h2>
              <p className="text-xs text-slate-400">
                Click any Binder cover to flip it open, or switch to All Cards.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex bg-slate-900 p-1 rounded-lg border border-slate-800 text-xs">
                <button
                  type="button"
                  onClick={() => setViewMode('binders')}
                  className={`px-3 py-1 rounded-md font-semibold inline-flex items-center gap-1.5 ${
                    viewMode === 'binders' ? 'bg-sky-600 text-white' : 'text-slate-400'
                  }`}
                >
                  <BookOpen size={13} /> Binders
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('all_cards')}
                  className={`px-3 py-1 rounded-md font-semibold inline-flex items-center gap-1.5 ${
                    viewMode === 'all_cards' ? 'bg-sky-600 text-white' : 'text-slate-400'
                  }`}
                >
                  <Layers size={13} /> All Cards
                </button>
              </div>

              {settings.featureToggles.sandboxFreeMode ? (
                <button
                  type="button"
                  onClick={() => setDirectModal(true)}
                  className="px-3.5 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-xs font-bold text-white inline-flex items-center gap-1.5"
                >
                  <UserPlus size={14} /> Direct Add from Roster
                </button>
              ) : (
                <span
                  title="Packs & Rewards are earned/purchased in Economy Mode. Enable Sandbox Free Mode under World Settings -> Feature Toggles to grant cards freely."
                  className="px-3 py-2 rounded-lg bg-slate-900/80 border border-slate-800 text-[11px] text-slate-400 inline-flex items-center gap-1.5"
                >
                  <UserPlus size={13} className="text-slate-500" /> Direct Add (Sandbox Free Mode only)
                </span>
              )}
            </div>
          </div>

      {/* BINDERS SHELF VIEW */}
      {viewMode === 'binders' && (
        <div className="flex flex-wrap gap-6">
          {tcg.binders.map((binder) => {
            const slottedCount = binder.entryIds.filter(Boolean).length;
            return (
              <div
                key={binder.id}
                onClick={() => {
                  setOpenBinderId(binder.id);
                  setSpreadIndex(0);
                }}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    setOpenBinderId(binder.id);
                    setSpreadIndex(0);
                  }
                }}
                className="w-56 h-76 rounded-r-2xl rounded-l-md overflow-hidden border-2 relative shadow-2xl cursor-pointer card-tilt flex flex-col justify-between group"
                style={{
                  backgroundColor: binder.coverColor,
                  borderColor: binder.spineColor,
                }}
              >
                {/* Left Binder Spine */}
                <div
                  className="absolute inset-y-0 left-0 w-5 z-20 flex flex-col items-center justify-evenly py-6 border-r border-black/40"
                  style={{ backgroundColor: binder.spineColor }}
                >
                  {[0, 1, 2].map((dot) => (
                    <span key={dot} className="w-2 h-2 rounded-full bg-slate-950/60" />
                  ))}
                </div>

                {/* Cover Artwork */}
                <div className="absolute inset-0 pl-5">
                  <ArtworkDisplay
                    image={binder.coverImage}
                    name={binder.name}
                    accentColor={binder.spineColor}
                    fallbackIcon={{ kind: 'lucide', value: 'BookOpen' }}
                  />
                </div>

                <div className="relative z-10 pl-7 pr-3 pt-3 flex justify-between items-start">
                  <span className="px-2 py-0.5 rounded-full bg-black/75 border border-white/15 text-[10px] font-bold text-slate-200">
                    {slottedCount} cards
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setEditingBinderId(binder.id);
                    }}
                    className="opacity-0 group-hover:opacity-100 transition p-1.5 rounded-lg bg-black/75 text-slate-200 hover:text-amber-300"
                    title="Customize Binder"
                  >
                    <Pencil size={12} />
                  </button>
                </div>

                <div className="relative z-10 pl-7 pr-3 pb-4 pt-8 bg-gradient-to-t from-black/95 via-black/75 to-transparent mt-auto">
                  <div className="text-sm font-extrabold text-white leading-tight">{binder.name}</div>
                  <div className="text-[10px] text-slate-300 line-clamp-2 mt-0.5">{binder.description}</div>
                  <div className="text-[10px] text-sky-300 font-semibold mt-1.5">Open Binder</div>
                </div>
              </div>
            );
          })}

          <button
            type="button"
            onClick={handleCreateBinder}
            className="w-56 h-76 rounded-2xl border-2 border-dashed border-slate-700 hover:border-sky-400 bg-slate-900/40 hover:bg-slate-900/80 flex flex-col items-center justify-center gap-2 text-slate-400 hover:text-sky-300 transition"
          >
            <Plus size={28} />
            <span className="text-xs font-bold">New Collector Binder</span>
          </button>
        </div>
      )}

      {/* ALL OWNED CARDS FLAT GRID */}
      {viewMode === 'all_cards' && (
        <>
          <div className="flex flex-wrap items-center gap-2.5 bg-[#131826] border border-slate-800 p-3 rounded-xl">
            <div className="relative flex-1 min-w-[180px]">
              <Search size={13} className="absolute left-2.5 top-2.5 text-slate-500" />
              <input
                type="text"
                placeholder="Search collection..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs"
              />
            </div>
            <select
              value={kindFilter}
              onChange={(e) => setKindFilter(e.target.value as 'all' | CardKind)}
              className="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs"
            >
              <option value="all">All Card Types</option>
              <option value="character">Characters</option>
              <option value="pet">Companions</option>
              <option value="equipment">Equipment</option>
              <option value="instant">Instants</option>
            </select>
            {settings.featureToggles.rarities && (
              <select
                value={rarityFilter}
                onChange={(e) => setRarityFilter(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs"
              >
                <option value="all">All Rarities</option>
                {settings.rarities.map((r) => (
                  <option key={r.id} value={r.id}>{r.name}</option>
                ))}
              </select>
            )}
          </div>

          <div className="flex flex-wrap gap-5 pt-3 px-2">
            {filteredCollection.map((entry) => {
              const entity = resolveEntity(entry.cardKind, entry.entityId);
              if (!entity) return null;
              const rarColor =
                settings.rarities.find((r) => r.id === entity.rarityId)?.color ?? '#38bdf8';
              return (
                <div key={entry.id} className="flex flex-col items-center gap-2">
                  {entry.grade ? (
                    <GradedCardSlab
                      world={activeWorld}
                      kind={entry.cardKind}
                      entity={entity}
                      grade={entry.grade}
                      variationId={entry.variationId}
                      setIdOverride={entry.setId}
                      promoStatBoosts={entry.promoStatBoosts}
                      promoLabel={entry.promoLabel}
                      size="sm"
                      onClick={() => {
                        setGradingFeedback(null);
                        setInspectedCard({ entry });
                      }}
                    />
                  ) : (
                    <CardStackWrapper count={entry.quantity} accentColor={rarColor}>
                      <CardRenderer
                        world={activeWorld}
                        kind={entry.cardKind}
                        entity={entity}
                        variationId={entry.variationId}
                        setIdOverride={entry.setId}
                        promoStatBoosts={entry.promoStatBoosts}
                        promoLabel={entry.promoLabel}
                        quantityBadge={entry.quantity}
                        size="sm"
                        showTitleCard={false}
                        onClick={() => {
                          setGradingFeedback(null);
                          setInspectedCard({ entry });
                        }}
                      />
                    </CardStackWrapper>
                  )}
                  {!entry.grade && (
                    <CardTitleCard
                      name={entity.name}
                      color={rarColor}
                      rarityName={settings.rarities.find((r) => r.id === entity.rarityId)?.name}
                      size="sm"
                      scale={cardScale}
                    />
                  )}
                  {settings.featureToggles.sandboxFreeMode ? (
                    <div className="flex items-center gap-2 bg-slate-900 border border-slate-800 rounded-lg px-2 py-1">
                      <button
                        type="button"
                        onClick={() => setCollectionQuantity(entry.id, entry.quantity - 1)}
                        className="p-0.5 text-slate-400 hover:text-rose-400"
                      >
                        <Minus size={12} />
                      </button>
                      <span className="text-[11px] font-semibold text-slate-300">{entry.quantity} owned</span>
                      <button
                        type="button"
                        onClick={() => setCollectionQuantity(entry.id, entry.quantity + 1)}
                        className="p-0.5 text-slate-400 hover:text-emerald-400"
                      >
                        <Plus size={12} />
                      </button>
                    </div>
                  ) : (
                    <div className="bg-slate-900/90 border border-slate-800 rounded-lg px-2.5 py-1 text-[11px] font-semibold text-slate-300">
                      {entry.quantity} owned
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}
        </>
      )}

      {/* Customize Binder Cover Modal */}
      {editingBinder && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="w-full max-w-lg rounded-2xl bg-[#131826] border border-slate-700 p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
              <h3 className="text-base font-bold text-slate-100">Edit Binder</h3>
              <div className="flex gap-2">
                {tcg.binders.length > 1 && (
                  <button
                    type="button"
                    onClick={() => {
                      deleteBinder(editingBinder.id);
                      if (openBinderId === editingBinder.id) setOpenBinderId(null);
                      setEditingBinderId(null);
                    }}
                    className="p-1.5 rounded bg-rose-950/60 text-rose-300"
                  >
                    <Trash2 size={14} />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setEditingBinderId(null)}
                  className="px-3 py-1 rounded bg-slate-800 text-xs text-slate-200"
                >
                  Done
                </button>
              </div>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="text-slate-400 block mb-1">Binder Name</label>
                <input
                  type="text"
                  value={editingBinder.name}
                  onChange={(e) => upsertBinder({ ...editingBinder, name: e.target.value })}
                  className="w-full px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-sm"
                />
              </div>
              <div>
                <label className="text-slate-400 block mb-1">Description</label>
                <input
                  type="text"
                  value={editingBinder.description}
                  onChange={(e) => upsertBinder({ ...editingBinder, description: e.target.value })}
                  className="w-full px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <label className="flex items-center justify-between p-2 rounded bg-slate-950 border border-slate-800">
                  <span className="text-slate-400">Cover Color</span>
                  <input
                    type="color"
                    value={editingBinder.coverColor}
                    onChange={(e) => upsertBinder({ ...editingBinder, coverColor: e.target.value })}
                    className="w-8 h-7 rounded bg-transparent cursor-pointer"
                  />
                </label>
                <label className="flex items-center justify-between p-2 rounded bg-slate-950 border border-slate-800">
                  <span className="text-slate-400">Spine Color</span>
                  <input
                    type="color"
                    value={editingBinder.spineColor}
                    onChange={(e) => upsertBinder({ ...editingBinder, spineColor: e.target.value })}
                    className="w-8 h-7 rounded bg-transparent cursor-pointer"
                  />
                </label>
              </div>
              <ImageRefPicker
                worldId={activeWorld.id}
                label="Cover Art"
                value={editingBinder.coverImage}
                onChange={(coverImage) => upsertBinder({ ...editingBinder, coverImage })}
                previewName={editingBinder.name}
                accentColor={editingBinder.spineColor}
              />
            </div>
          </div>
        </div>
      )}

      {/* Direct Add Modal */}
      {directModal && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="w-full max-w-3xl max-h-[85vh] flex flex-col rounded-xl bg-[#131826] border border-slate-700 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-100">Add Cards</h3>
              <button
                type="button"
                onClick={() => setDirectModal(false)}
                className="px-2.5 py-1 rounded bg-slate-800 text-xs text-slate-300"
              >
                Done
              </button>
            </div>

            {settings.featureToggles.variations && (
              <div className="flex items-center gap-2 text-xs">
                <span className="text-slate-400">Variation to grant:</span>
                <select
                  value={chosenVar}
                  onChange={(e) => setDirectVarId(e.target.value)}
                  className="px-2.5 py-1 rounded bg-slate-950 border border-slate-700"
                >
                  {settings.variations.map((v) => (
                    <option key={v.id} value={v.id}>{v.name}</option>
                  ))}
                </select>
              </div>
            )}

            <div className="overflow-y-auto space-y-2 pr-1">
              {[
                ...studio.cards.map((c) => ({ kind: 'character' as const, id: c.id, name: c.name, sub: 'Character', setId: c.setId })),
                ...studio.pets
                  .filter((p) => p.usableAsTcgCard)
                  .map((p) => ({ kind: 'pet' as const, id: p.id, name: p.name, sub: 'Companion', setId: p.setId })),
                ...studio.equipment
                  .filter((e) => e.usableAsTcgCard)
                  .map((e) => ({ kind: 'equipment' as const, id: e.id, name: e.name, sub: 'Equipment', setId: e.setId })),
                ...(studio.instants ?? []).map((ins) => ({
                  kind: 'instant' as const,
                  id: ins.id,
                  name: ins.name,
                  sub: ins.instantMode === 'trap' ? 'Instant (Trap)' : 'Instant (Spell)',
                  setId: ins.setId,
                })),
              ].map((item) => (
                <div
                  key={`${item.kind}_${item.id}`}
                  className="flex items-center justify-between p-2.5 rounded-lg bg-slate-900/80 border border-slate-800"
                >
                  <div>
                    <div className="text-xs font-semibold text-slate-100">{item.name}</div>
                    <div className="text-[10px] text-slate-400">{item.sub}</div>
                  </div>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => addDirectToCollection(item.kind, item.id, chosenVar, 1, item.setId)}
                      className="px-2.5 py-1 rounded bg-sky-600 hover:bg-sky-500 text-xs font-semibold text-white"
                    >
                      +1
                    </button>
                    <button
                      type="button"
                      onClick={() => addDirectToCollection(item.kind, item.id, chosenVar, 3, item.setId)}
                      className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200"
                    >
                      +3
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Card Detail Inspector & Card Grading Center Modal */}
      {inspectedCard && (() => {
        const latestEntry =
          tcg.collection.find((e) => e.id === inspectedCard.entry.id) ?? inspectedCard.entry;
        const { slotIdx } = inspectedCard;
        const entity = resolveEntity(latestEntry.cardKind, latestEntry.entityId);
        if (!entity) return null;
        const rar = settings.rarities.find((r) => r.id === entity.rarityId);
        const varDef = settings.variations.find((v) => v.id === latestEntry.variationId);
        const estValue = estimateCardValue(
          latestEntry.cardKind,
          latestEntry.entityId,
          latestEntry.variationId,
          activeWorld,
          latestEntry.promoStatBoosts,
          latestEntry.grade
        );
        const primaryCurrency = settings.currencies[0];
        const gradingCfg = getGradingConfig(activeWorld);
        const ungradedVal = estimateCardValue(
          latestEntry.cardKind,
          latestEntry.entityId,
          latestEntry.variationId,
          activeWorld,
          latestEntry.promoStatBoosts
        );
        const gradeCost = calculateGradingCost(
          latestEntry.cardKind,
          latestEntry.entityId,
          ungradedVal,
          activeWorld
        );
        const gradeCurrency =
          settings.currencies.find((c) => c.id === gradeCost.currencyId) ?? primaryCurrency;
        const detSteps = computeDeteriorationSteps(latestEntry.firstObtainedAt, gradingCfg);

        return (
          <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-50">
            <div className="w-full max-w-3xl max-h-[92vh] overflow-y-auto rounded-2xl bg-[#131826] border border-slate-700 p-5 md:p-6 shadow-2xl space-y-4">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <div>
                  <h3 className="text-lg font-bold text-slate-100 flex items-center gap-2">
                    {entity.name}
                    {latestEntry.grade && (
                      <span
                        className="px-2 py-0.5 rounded-full text-[11px] font-black border"
                        style={{
                          color: latestEntry.grade.color,
                          borderColor: latestEntry.grade.color,
                          backgroundColor: `${latestEntry.grade.color}22`,
                        }}
                      >
                        {latestEntry.grade.shortLabel} {latestEntry.grade.gradeNumber}
                      </span>
                    )}
                  </h3>
                  <p className="text-xs text-slate-400">
                    {rar?.name ?? 'Card'} • {varDef?.name ?? 'Standard'} • {latestEntry.quantity} owned
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setGradingFeedback(null);
                    setInspectedCard(null);
                  }}
                  className="p-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300"
                >
                  <X size={16} />
                </button>
              </div>

              <div className="flex flex-col sm:flex-row gap-5 items-center sm:items-start">
                <div className="shrink-0">
                  {latestEntry.grade ? (
                    <GradedCardSlab
                      world={activeWorld}
                      kind={latestEntry.cardKind}
                      entity={entity}
                      grade={latestEntry.grade}
                      variationId={latestEntry.variationId}
                      setIdOverride={latestEntry.setId}
                      promoStatBoosts={latestEntry.promoStatBoosts}
                      promoLabel={latestEntry.promoLabel}
                      size="md"
                    />
                  ) : (
                    <CardRenderer
                      world={activeWorld}
                      kind={latestEntry.cardKind}
                      entity={entity}
                      variationId={latestEntry.variationId}
                      setIdOverride={latestEntry.setId}
                      promoStatBoosts={latestEntry.promoStatBoosts}
                      promoLabel={latestEntry.promoLabel}
                      quantityBadge={latestEntry.quantity}
                      size="lg"
                    />
                  )}
                </div>

                <div className="flex-1 space-y-3 text-xs w-full">
                  <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-between">
                    <span className="text-amber-200 font-semibold">
                      {latestEntry.grade ? 'Graded Slab Est. Value' : 'Est. Market Value'}
                    </span>
                    <span className="text-base font-extrabold text-amber-300 inline-flex items-center gap-1.5">
                      <CurrencyIcon currency={primaryCurrency} size={14} />
                      {estValue} {primaryCurrency?.name ?? 'Coins'}
                    </span>
                  </div>

                  {/* Card Grading Submission / Slab Info */}
                  {gradingCfg.enabled && !latestEntry.grade && latestEntry.quantity > 0 && (
                    <div className="p-3.5 rounded-xl bg-sky-950/30 border border-sky-500/35 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-sky-200 inline-flex items-center gap-1.5">
                          <Award size={14} className="text-amber-400" /> Official Card Grading
                        </span>
                        <span className="text-[11px] font-extrabold text-amber-300 inline-flex items-center gap-1">
                          <CurrencyIcon currency={gradeCurrency} size={11} />
                          {settings.featureToggles.sandboxFreeMode ? 'Free (Sandbox)' : `${gradeCost.totalCost} ${gradeCurrency?.shortLabel ?? 'Coins'}`}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-300 leading-relaxed">
                        Encase 1 copy in a certified protective slab with an assigned grade (boosts market &amp; auction value).
                        Fee: ({gradeCost.baseFee} base + {gradeCost.marketFee} market%) × {gradeCost.rarityMultiplier}× rarity.
                      </p>
                      {gradingCfg.deteriorationEnabled && (
                        <div className="text-[10px] text-slate-400">
                          Condition status:{' '}
                          <strong className={detSteps > 0 ? 'text-amber-300' : 'text-emerald-300'}>
                            {detSteps > 0
                              ? `Aged ungraded (-${detSteps} grade step${detSteps > 1 ? 's' : ''})`
                              : 'Pack-Fresh (0 deterioration)'}
                          </strong>
                        </div>
                      )}
                      {gradingFeedback?.error && (
                        <div className="text-[11px] text-rose-300 font-semibold">{gradingFeedback.error}</div>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          const res = gradeCollectionCard(latestEntry.id);
                          if (!res.ok) {
                            setGradingFeedback({ error: res.error });
                            return;
                          }
                          if (res.gradedEntry && res.grade) {
                            setGradingFeedback({
                              result: {
                                gradedEntry: res.gradedEntry,
                                grade: res.grade,
                                costPaid: res.costPaid ?? 0,
                                currencyId: res.currencyId ?? gradeCost.currencyId,
                                deteriorationSteps: res.deteriorationSteps ?? 0,
                              },
                            });
                            setInspectedCard({ entry: res.gradedEntry });
                          }
                        }}
                        className="w-full py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-xs inline-flex items-center justify-center gap-1.5 shadow"
                      >
                        <Award size={14} /> Grade 1 Copy Now
                      </button>
                    </div>
                  )}

                  {gradingFeedback?.result && (
                    <div className="p-3 rounded-xl bg-emerald-950/40 border border-emerald-500/40 space-y-1 text-emerald-200">
                      <div className="font-black text-xs">
                        Grading Complete: {gradingFeedback.result.grade.label} ({gradingFeedback.result.grade.gradeNumber})!
                      </div>
                      <div className="text-[11px]">
                        Cert #{gradingFeedback.result.grade.certNumber} • Value Multiplier:{' '}
                        <strong>{gradingFeedback.result.grade.valueMultiplier}×</strong>
                        {gradingFeedback.result.deteriorationSteps > 0
                          ? ` • Age wear: -${gradingFeedback.result.deteriorationSteps} step(s)`
                          : ''}
                      </div>
                    </div>
                  )}

                  {latestEntry.grade && (
                    <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800 space-y-1">
                      <div className="font-bold text-amber-300 inline-flex items-center gap-1.5">
                        <Award size={13} /> Certification Details
                      </div>
                      <div className="text-slate-300">
                        Grade: <strong style={{ color: latestEntry.grade.color }}>{latestEntry.grade.label} ({latestEntry.grade.gradeNumber})</strong>
                        {' • '}Cert #{latestEntry.grade.certNumber}
                        {latestEntry.grade.year ? ` • Year ${latestEntry.grade.year}` : ''}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        Multiplier: {latestEntry.grade.valueMultiplier}× market value — list this graded slab in Market / Auction House for premium offers!
                      </div>
                    </div>
                  )}

                  <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800 space-y-1">
                    <div className="font-bold text-slate-300">Lore &amp; Notes</div>
                    <p className="text-slate-400 leading-relaxed">{entity.lore || 'No lore recorded.'}</p>
                  </div>

                  {entity.abilities.length > 0 && (
                    <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800 space-y-1.5">
                      <div className="font-bold text-amber-300">Abilities</div>
                      {entity.abilities.map((ab) => (
                        <div key={ab.id} className="text-slate-300">
                          <span className="font-semibold text-amber-200">{ab.name}:</span> {ab.description}
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="flex justify-end gap-2 pt-2">
                    {openBinder && slotIdx !== undefined && (
                      <button
                        type="button"
                        onClick={() => {
                          setPocketEntry(openBinder, slotIdx, '');
                          setGradingFeedback(null);
                          setInspectedCard(null);
                        }}
                        className="px-3.5 py-1.5 rounded-lg bg-rose-950/70 hover:bg-rose-900 border border-rose-500/40 text-xs font-semibold text-rose-200"
                      >
                        Remove from Binder Pocket
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setGradingFeedback(null);
                        setInspectedCard(null);
                      }}
                      className="px-4 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200"
                    >
                      Close
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
