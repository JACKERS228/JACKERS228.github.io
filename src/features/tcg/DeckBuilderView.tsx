import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Box,
  CheckCircle2,
  Copy,
  Minus,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import { CardRenderer } from '../../components/cards/CardRenderer';
import { InfoTooltip } from '../../components/common/InfoTooltip';
import { ArtworkDisplay } from '../../components/media/MediaDisplay';
import { Box3DObject } from '../../components/media/Box3DObject';
import { ImageRefPicker } from '../../components/media/MediaPicker';
import { Wrap3DEditor } from '../../components/media/Wrap3DEditor';
import { useGameStore } from '../../store/useGameStore';
import type { CardKind, DeckCardRef, DeckDef } from '../../types';
import { makeId } from '../../utils/id';

export const DeckBuilderView: React.FC = () => {
  const { activeWorld, upsertDeck, deleteDeck } = useGameStore();
  const [openDeckId, setOpenDeckId] = useState<string | null>(null);
  const [customizeBoxId, setCustomizeBoxId] = useState<string | null>(null);
  const [ignoreOwnedLimit, setIgnoreOwnedLimit] = useState(false);

  if (!activeWorld) return null;
  const { tcg, studio, settings } = activeWorld;

  const openDeck = openDeckId ? tcg.decks.find((d) => d.id === openDeckId) : undefined;
  const boxEditingDeck = customizeBoxId
    ? tcg.decks.find((d) => d.id === customizeBoxId)
    : undefined;

  const handleCreateDeck = () => {
    const created: DeckDef = {
      id: makeId('deck'),
      name: `Deck Box #${tcg.decks.length + 1}`,
      description: 'Built in Deck Builder.',
      rulesetId: tcg.rulesets[0]?.id,
      boxColor: '#38bdf8',
      cards: [],
      createdAt: Date.now(),
    };
    upsertDeck(created);
    setOpenDeckId(created.id);
  };

  const resolveEntity = (kind: CardKind, entityId: string) => {
    if (kind === 'character') return studio.cards.find((c) => c.id === entityId);
    if (kind === 'pet') return studio.pets.find((p) => p.id === entityId);
    if (kind === 'instant') return (studio.instants ?? []).find((i) => i.id === entityId);
    return studio.equipment.find((e) => e.id === entityId);
  };

  const adjustCardCount = (
    deck: DeckDef,
    cardKind: CardKind,
    entityId: string,
    variationId: string,
    delta: number,
    ownedQty: number
  ) => {
    const rule = tcg.rulesets.find((r) => r.id === deck.rulesetId) ?? tcg.rulesets[0];
    const existing = deck.cards.find(
      (c) => c.cardKind === cardKind && c.entityId === entityId && c.variationId === variationId
    );
    const curCount = existing?.count ?? 0;
    const maxAllowed = ignoreOwnedLimit
      ? rule?.maxCopiesPerCard ?? 99
      : Math.min(ownedQty, rule?.maxCopiesPerCard ?? 99);
    const nextCount = Math.max(0, Math.min(maxAllowed, curCount + delta));

    let nextCards: DeckCardRef[];
    if (nextCount === 0) {
      nextCards = deck.cards.filter(
        (c) => !(c.cardKind === cardKind && c.entityId === entityId && c.variationId === variationId)
      );
    } else if (existing) {
      nextCards = deck.cards.map((c) =>
        c.cardKind === cardKind && c.entityId === entityId && c.variationId === variationId
          ? { ...c, count: nextCount }
          : c
      );
    } else {
      nextCards = [...deck.cards, { cardKind, entityId, variationId, count: nextCount }];
    }
    upsertDeck({ ...deck, cards: nextCards });
  };

  const renderOpenDeckContent = () => {
    if (!openDeck) return null;
    const totalCards = openDeck.cards.reduce((s, c) => s + c.count, 0);
    const activeRuleset =
      tcg.rulesets.find((r) => r.id === openDeck.rulesetId) ?? tcg.rulesets[0];

    const validationWarnings: string[] = [];
    if (activeRuleset) {
      if (totalCards < activeRuleset.deckMinSize) {
        validationWarnings.push(`Needs at least ${activeRuleset.deckMinSize} cards (currently ${totalCards}).`);
      }
      if (totalCards > activeRuleset.deckMaxSize) {
        validationWarnings.push(`Exceeds max ${activeRuleset.deckMaxSize} cards.`);
      }
    }

    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setOpenDeckId(null)}
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200 inline-flex items-center gap-1.5"
            >
              <ArrowLeft size={14} /> Back to Deck Boxes
            </button>
            <div>
              <h2 className="text-lg font-bold text-slate-100">{openDeck.name}</h2>
              <p className="text-[11px] text-slate-400">{totalCards} cards • {activeRuleset?.name ?? 'Freeform'}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setCustomizeBoxId(openDeck.id)}
            className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200 inline-flex items-center gap-1.5"
          >
            <Pencil size={13} /> Customize Deck Box
          </button>
        </div>

        <div className="grid lg:grid-cols-12 gap-5 items-start">
          {/* Owned Card Pool — generous top & horizontal padding so hovered cards & corner badges never clip */}
          <div className="lg:col-span-7 bg-[#131826] border border-slate-800 rounded-xl p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-200">
                Available Cards from Collection ({tcg.collection.length})
              </h3>
              <label className="flex items-center gap-1.5 text-xs text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={ignoreOwnedLimit}
                  onChange={(e) => setIgnoreOwnedLimit(e.target.checked)}
                />
                Sandbox: Ignore Owned Count
              </label>
            </div>

            <div className="flex flex-wrap gap-4 max-h-[68vh] overflow-y-auto px-5 pt-6 pb-5">
              {tcg.collection.map((entry) => {
                const entity = resolveEntity(entry.cardKind, entry.entityId);
                if (!entity) return null;
                const inDeck =
                  openDeck.cards.find(
                    (c) =>
                      c.cardKind === entry.cardKind &&
                      c.entityId === entry.entityId &&
                      c.variationId === entry.variationId
                  )?.count ?? 0;

                return (
                  <div key={entry.id} className="flex flex-col items-center gap-1.5">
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
                      onClick={() =>
                        adjustCardCount(openDeck, entry.cardKind, entry.entityId, entry.variationId, 1, entry.quantity)
                      }
                    />
                    <div className="flex items-center gap-2 bg-slate-900 border border-slate-800 rounded-lg px-2 py-1 text-xs">
                      <button
                        type="button"
                        onClick={() =>
                          adjustCardCount(openDeck, entry.cardKind, entry.entityId, entry.variationId, -1, entry.quantity)
                        }
                        className="text-slate-400 hover:text-rose-400"
                      >
                        <Minus size={12} />
                      </button>
                      <span className="font-bold text-sky-300">{inDeck} in deck</span>
                      <button
                        type="button"
                        onClick={() =>
                          adjustCardCount(openDeck, entry.cardKind, entry.entityId, entry.variationId, 1, entry.quantity)
                        }
                        className="text-slate-400 hover:text-emerald-400"
                      >
                        <Plus size={12} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Deck Manifest */}
          <div className="lg:col-span-5 bg-[#131826] border border-slate-800 rounded-xl p-4 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
              <span className="text-sm font-bold text-slate-100">Deck Manifest ({totalCards})</span>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  title="Duplicate Deck"
                  onClick={() => {
                    const copy: DeckDef = {
                      ...openDeck,
                      id: makeId('deck'),
                      name: `${openDeck.name} (Copy)`,
                      cards: openDeck.cards.map((c) => ({ ...c })),
                      createdAt: Date.now(),
                    };
                    upsertDeck(copy);
                    setOpenDeckId(copy.id);
                  }}
                  className="p-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300"
                >
                  <Copy size={13} />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    deleteDeck(openDeck.id);
                    setOpenDeckId(null);
                  }}
                  className="p-1.5 rounded bg-rose-950/60 text-rose-300"
                >
                  <Trash2 size={13} />
                </button>
              </div>
            </div>

            <div className="space-y-2.5">
              <input
                type="text"
                value={openDeck.name}
                onChange={(e) => upsertDeck({ ...openDeck, name: e.target.value })}
                className="w-full px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-sm font-semibold"
              />
              <div>
                <label className="text-[11px] text-slate-400 block mb-1">Validate Against Ruleset</label>
                <select
                  value={openDeck.rulesetId ?? activeRuleset?.id ?? ''}
                  onChange={(e) => upsertDeck({ ...openDeck, rulesetId: e.target.value })}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs"
                >
                  {tcg.rulesets.map((r) => (
                    <option key={r.id} value={r.id}>{r.name}</option>
                  ))}
                </select>
              </div>
            </div>

            {validationWarnings.length === 0 ? (
              <div className="px-3 py-2 rounded-lg bg-emerald-500/15 border border-emerald-500/40 text-xs text-emerald-300 flex items-center gap-2">
                <CheckCircle2 size={14} /> Legal for {activeRuleset?.name ?? 'play'} ({totalCards} cards)
              </div>
            ) : (
              <div className="px-3 py-2 rounded-lg bg-amber-500/15 border border-amber-500/40 text-xs text-amber-200 space-y-1">
                {validationWarnings.map((w, i) => (
                  <div key={i} className="flex items-center gap-1.5">
                    <AlertTriangle size={13} /> {w}
                  </div>
                ))}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-h-[58vh] overflow-y-auto pr-1 pt-2">
              {openDeck.cards.map((ref) => {
                const entity = resolveEntity(ref.cardKind, ref.entityId);
                if (!entity) return null;
                return (
                  <div
                    key={`${ref.cardKind}:${ref.entityId}:${ref.variationId}`}
                    className="flex flex-col items-center gap-2 p-2.5 rounded-xl bg-slate-900/70 border border-slate-800"
                  >
                    <CardRenderer
                      world={activeWorld}
                      kind={ref.cardKind}
                      entity={entity}
                      variationId={ref.variationId}
                      promoStatBoosts={ref.promoStatBoosts}
                      promoLabel={ref.promoLabel}
                      quantityBadge={ref.count}
                      size="sm"
                      disable3D
                    />
                    <div className="flex items-center justify-center gap-2 bg-slate-950 px-3 py-1 rounded-full border border-slate-800 text-xs w-full">
                      <button
                        type="button"
                        onClick={() =>
                          adjustCardCount(openDeck, ref.cardKind, ref.entityId, ref.variationId, -1, 99)
                        }
                        className="p-1 text-slate-400 hover:text-rose-400"
                        title="Remove 1 copy"
                      >
                        <Minus size={13} />
                      </button>
                      <span className="font-bold text-amber-300 px-2">{ref.count} in deck</span>
                      <button
                        type="button"
                        onClick={() =>
                          adjustCardCount(openDeck, ref.cardKind, ref.entityId, ref.variationId, 1, 99)
                        }
                        className="p-1 text-slate-400 hover:text-emerald-400"
                        title="Add 1 copy"
                      >
                        <Plus size={13} />
                      </button>
                    </div>
                  </div>
                );
              })}
              {openDeck.cards.length === 0 && (
                <div className="col-span-full text-xs text-slate-500 text-center py-6">
                  Click any card on the left to add it to this deck!
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  };

  // UNIFIED RETURN SO DECK BOX CUSTOMIZATION MODAL ALWAYS MOUNTS
  return (
    <div className="space-y-5">
      {openDeck ? (
        renderOpenDeckContent()
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-xl font-bold text-slate-100 flex items-center gap-2">
                Decks ({tcg.decks.length})
                <InfoTooltip text="Click any deck box to edit cards, check ruleset validation, or customize its box art." />
              </h2>
              <p className="text-xs text-slate-400">
                Click a Deck Box to edit its cards or customize its artwork.
              </p>
            </div>
            <button
              type="button"
              onClick={handleCreateDeck}
              className="px-4 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-xs font-extrabold text-slate-950 inline-flex items-center gap-1.5"
            >
              <Plus size={15} /> New Deck
            </button>
          </div>

          <div className="flex flex-wrap gap-6 pt-2">
        {tcg.decks.map((deck) => {
          const count = deck.cards.reduce((s, c) => s + c.count, 0);
          const color = deck.boxColor || '#38bdf8';
          const rule = tcg.rulesets.find((r) => r.id === deck.rulesetId) ?? tcg.rulesets[0];
          const isLegal = rule ? count >= rule.deckMinSize && count <= rule.deckMaxSize : true;

          return settings.featureToggles.objects3D ? (
            <div key={deck.id} className="relative group">
              <Box3DObject
                variant="deck_box"
                frontImage={deck.coverImage}
                title={deck.name}
                subtitle={deck.description}
                accentColor={color}
                wrap3D={deck.wrap3D}
                topBadge={
                  <div className="flex items-center justify-between text-[10px] font-black">
                    <span className="px-2 py-0.5 rounded bg-black/75 text-white">{count} Cards</span>
                    <span
                      className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${
                        isLegal ? 'bg-emerald-500/25 text-emerald-200' : 'bg-amber-500/25 text-amber-200'
                      }`}
                    >
                      {isLegal ? 'READY' : 'DRAFT'}
                    </span>
                  </div>
                }
                bottomOverlay={
                  <div className="text-[10px] font-semibold uppercase tracking-wider" style={{ color }}>
                    {rule?.name ?? 'Custom Ruleset'}
                  </div>
                }
                onClick={() => setOpenDeckId(deck.id)}
              />
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setCustomizeBoxId(deck.id);
                }}
                className="opacity-0 group-hover:opacity-100 transition absolute top-3 right-3 z-30 p-1.5 rounded-lg bg-black/80 text-slate-200 hover:text-amber-300 shadow"
                title="Customize Deck Box"
              >
                <Pencil size={12} />
              </button>
            </div>
          ) : (
            <div
              key={deck.id}
              onClick={() => setOpenDeckId(deck.id)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => e.key === 'Enter' && setOpenDeckId(deck.id)}
              className="w-56 h-76 rounded-2xl overflow-hidden border-2 relative shadow-2xl cursor-pointer card-tilt flex flex-col justify-between group bg-[#131826]"
              style={{ borderColor: color, boxShadow: `0 14px 32px ${color}2e` }}
            >
              {/* Stylized Deck Box Lid Flap */}
              <div
                className="h-9 z-20 border-b-2 flex items-center justify-between px-3 backdrop-blur-sm"
                style={{
                  borderColor: color,
                  background: `linear-gradient(135deg, ${color}55, #0f172a 90%)`,
                }}
              >
                <span className="text-[10px] font-black uppercase tracking-wider text-white">
                  {count} Cards
                </span>
                <div className="flex items-center gap-1">
                  <span
                    className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${
                      isLegal ? 'bg-emerald-500/25 text-emerald-200' : 'bg-amber-500/25 text-amber-200'
                    }`}
                  >
                    {isLegal ? 'READY' : 'DRAFT'}
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setCustomizeBoxId(deck.id);
                    }}
                    className="opacity-0 group-hover:opacity-100 transition p-1 rounded bg-black/70 text-slate-200 hover:text-amber-300"
                    title="Customize Deck Box"
                  >
                    <Pencil size={11} />
                  </button>
                </div>
              </div>

              {/* Box Artwork Body */}
              <div className="absolute inset-0 top-9">
                <ArtworkDisplay
                  image={deck.coverImage}
                  name={deck.name}
                  accentColor={color}
                  fallbackIcon={{ kind: 'lucide', value: 'Layers' }}
                />
              </div>

              <div className="relative z-10 p-3.5 bg-gradient-to-t from-black/95 via-black/75 to-transparent mt-auto">
                <div className="text-[10px] font-semibold uppercase tracking-wider mb-0.5" style={{ color }}>
                  {rule?.name ?? 'Custom Ruleset'}
                </div>
                <div className="text-sm font-extrabold text-white leading-tight">{deck.name}</div>
                <div className="text-[10px] text-slate-300 line-clamp-2 mt-0.5">{deck.description}</div>
                <div className="text-[10px] text-sky-300 font-semibold mt-1.5">Open Deck</div>
              </div>
            </div>
          );
        })}

        <button
          type="button"
          onClick={handleCreateDeck}
          className="w-56 h-76 rounded-2xl border-2 border-dashed border-slate-700 hover:border-sky-400 bg-slate-900/40 hover:bg-slate-900/80 flex flex-col items-center justify-center gap-2 text-slate-400 hover:text-sky-300 transition"
        >
          <Box size={28} />
          <span className="text-xs font-bold">New Deck Box</span>
        </button>
      </div>
        </>
      )}

      {/* Customize Deck Box Modal */}
      {boxEditingDeck && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="w-full max-w-lg rounded-2xl bg-[#131826] border border-slate-700 p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
              <h3 className="text-base font-bold text-slate-100">Edit Deck Box</h3>
              <button
                type="button"
                onClick={() => setCustomizeBoxId(null)}
                className="px-3 py-1 rounded bg-slate-800 text-xs text-slate-200"
              >
                Done
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="text-slate-400 block mb-1">Deck Name</label>
                <input
                  type="text"
                  value={boxEditingDeck.name}
                  onChange={(e) => upsertDeck({ ...boxEditingDeck, name: e.target.value })}
                  className="w-full px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-sm"
                />
              </div>
              <div>
                <label className="text-slate-400 block mb-1">Description</label>
                <input
                  type="text"
                  value={boxEditingDeck.description}
                  onChange={(e) => upsertDeck({ ...boxEditingDeck, description: e.target.value })}
                  className="w-full px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700"
                />
              </div>
              <label className="flex items-center justify-between p-2 rounded bg-slate-950 border border-slate-800">
                <span className="text-slate-400">Deck Box Accent Color</span>
                <input
                  type="color"
                  value={boxEditingDeck.boxColor ?? '#38bdf8'}
                  onChange={(e) => upsertDeck({ ...boxEditingDeck, boxColor: e.target.value })}
                  className="w-8 h-7 rounded bg-transparent cursor-pointer"
                />
              </label>
              <ImageRefPicker
                worldId={activeWorld.id}
                label="Cover Art"
                value={boxEditingDeck.coverImage}
                onChange={(coverImage) => upsertDeck({ ...boxEditingDeck, coverImage })}
                previewName={boxEditingDeck.name}
                accentColor={boxEditingDeck.boxColor ?? '#38bdf8'}
              />

              <Wrap3DEditor
                worldId={activeWorld.id}
                variant="deck_box"
                title={boxEditingDeck.name}
                frontImage={boxEditingDeck.coverImage}
                accentColor={boxEditingDeck.boxColor ?? '#38bdf8'}
                value={boxEditingDeck.wrap3D}
                onChange={(wrap3D) => upsertDeck({ ...boxEditingDeck, wrap3D })}
                enabledInSettings={Boolean(activeWorld.settings.featureToggles.objects3D)}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
