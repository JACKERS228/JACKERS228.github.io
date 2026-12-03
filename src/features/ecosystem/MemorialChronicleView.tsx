import React, { useState } from 'react';
import { BookOpen, ChevronLeft, ChevronRight, Feather, Flame, Plus, RotateCcw, Skull, X } from 'lucide-react';
import { InfoTooltip } from '../../components/common/InfoTooltip';
import { ArtworkDisplay } from '../../components/media/MediaDisplay';
import { getEcosystemCharacterDisplayName } from '../../engine/ecosystemCombatEngine';
import { useGameStore } from '../../store/useGameStore';
import type { ChronicleCategory } from '../../types';
import { makeId } from '../../utils/id';

export const MemorialChronicleView: React.FC = () => {
  const { activeWorld, updateEcosystem, addChronicleEntry } = useGameStore();
  const [inspectCharId, setInspectCharId] = useState<string | null>(null);
  const [customText, setCustomText] = useState('');
  const [customCategory, setCustomCategory] = useState<ChronicleCategory>('custom');
  const [filterCategory, setFilterCategory] = useState<'all' | ChronicleCategory>('all');
  const [bookSpread, setBookSpread] = useState(0);
  const [inscribeOpen, setInscribeOpen] = useState(false);

  if (!activeWorld) return null;
  const { ecosystem, studio, settings } = activeWorld;
  const fallenChars = ecosystem.characters.filter((c) => !c.alive);
  const inspectedChar = inspectCharId ? fallenChars.find((c) => c.id === inspectCharId) : undefined;
  const inspectedMemorial = inspectedChar
    ? ecosystem.memorials.find((m) => m.characterId === inspectedChar.id)
    : undefined;

  const handleLightCandle = (charId: string) => {
    updateEcosystem((eco) => {
      const exists = eco.memorials.some((m) => m.characterId === charId);
      if (exists) {
        return {
          ...eco,
          memorials: eco.memorials.map((m) =>
            m.characterId === charId ? { ...m, candlesLit: m.candlesLit + 1 } : m
          ),
        };
      }
      return {
        ...eco,
        memorials: [...eco.memorials, { characterId: charId, epitaph: '', candlesLit: 1, resurrectedCount: 0 }],
      };
    });
  };

  const handleResurrect = (charId: string) => {
    const ch = ecosystem.characters.find((c) => c.id === charId);
    if (!ch) return;
    const name = getEcosystemCharacterDisplayName(ch, activeWorld);

    updateEcosystem((eco) => ({
      ...eco,
      characters: eco.characters.map((c) =>
        c.id === charId ? { ...c, alive: true, statusTag: 'alive' } : c
      ),
      memorials: eco.memorials.map((m) =>
        m.characterId === charId ? { ...m, resurrectedCount: m.resurrectedCount + 1 } : m
      ),
      chronicle: [
        {
          id: makeId('chr'),
          eraLabel: eco.currentEraLabel,
          category: 'resurrection',
          text: `${name} was resurrected into the living roster with full lineage, level, and history intact!`,
          involvedCharacterIds: [charId],
          createdAt: Date.now(),
        },
        ...eco.chronicle,
      ],
    }));
    setInspectCharId(null);
  };

  const filteredChronicle = ecosystem.chronicle.filter(
    (entry) => filterCategory === 'all' || entry.category === filterCategory
  );

  return (
    <div className="space-y-6">
      {/* Manual World Era Label */}
      <div className="rounded-xl bg-[#131826] border border-slate-800 p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-100 flex items-center gap-2">
            Memorial &amp; Chronicle
            <InfoTooltip text="Click any fallen hero's tombstone to edit epitaphs or resurrect them, and browse the Chronicle book." />
          </h2>
          <p className="text-xs text-slate-400">
            Click a Tombstone to edit its inscription or resurrect the fallen, and record world history.
          </p>
        </div>

        <label className="flex items-center gap-2 text-xs">
          <span className="text-slate-400 font-semibold">Current Era:</span>
          <input
            type="text"
            value={ecosystem.currentEraLabel}
            onChange={(e) =>
              updateEcosystem((eco) => ({ ...eco, currentEraLabel: e.target.value }))
            }
            className="px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-amber-300 font-semibold"
          />
        </label>
      </div>

      {/* Moonlit Tombstone Graveyard */}
      {settings.featureToggles.ecosystemPermadeath && (
        <section className="rounded-2xl bg-gradient-to-b from-[#0d1220] via-[#101625] to-[#0a0d16] border border-slate-800/90 p-6 space-y-5">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-slate-200 flex items-center gap-2">
              <Skull size={17} className="text-slate-400" /> Sacred Memorial Grounds ({fallenChars.length})
            </h3>
          </div>

          {fallenChars.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-800 p-10 text-center text-xs text-slate-500">
              No fallen characters rest here yet.
            </div>
          ) : (
            <div className="flex flex-wrap gap-8 justify-center sm:justify-start pt-2">
              {fallenChars.map((ch) => {
                const base = studio.cards.find((c) => c.id === ch.cardId);
                const memorial = ecosystem.memorials.find((m) => m.characterId === ch.id);
                const name = getEcosystemCharacterDisplayName(ch, activeWorld);
                const candles = memorial?.candlesLit ?? 0;

                return (
                  <div key={ch.id} className="flex flex-col items-center group">
                    {/* Sculpted Arched Stone Tombstone */}
                    <div
                      onClick={() => setInspectCharId(ch.id)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => e.key === 'Enter' && setInspectCharId(ch.id)}
                      className="w-60 rounded-t-[110px] rounded-b-lg bg-gradient-to-b from-slate-600/35 via-slate-800/80 to-slate-900 border-2 border-slate-600/70 hover:border-amber-400/70 pt-7 pb-5 px-5 flex flex-col items-center text-center gap-2.5 cursor-pointer shadow-2xl transition hover:-translate-y-1 relative"
                      style={{
                        boxShadow: 'inset 0 2px 14px rgba(255,255,255,0.08), 0 18px 36px rgba(0,0,0,0.7)',
                      }}
                    >
                      {/* Carved Inner Arch */}
                      <div className="w-20 h-20 rounded-full overflow-hidden border-2 border-slate-400/60 grayscale contrast-125 shadow-inner bg-slate-950">
                        <ArtworkDisplay
                          image={ch.customImageOverride ?? base?.image}
                          name={name}
                          accentColor="#94a3b8"
                        />
                      </div>

                      <div className="space-y-0.5">
                        <div className="text-[10px] uppercase tracking-[0.2em] text-slate-400 font-semibold">
                          In Memoriam
                        </div>
                        <h4 className="text-base font-extrabold text-slate-100 tracking-wide">
                          {name}
                        </h4>
                        <div className="text-[11px] text-amber-200/70 font-medium">
                          {ch.deathInfo?.eraLabel || 'Fallen'}
                          {settings.featureToggles.ecosystemLevels ? ` • Lv.${ch.level ?? 1}` : ''}
                        </div>
                      </div>

                      {ch.deathInfo?.executionerName && (
                        <div className="text-[10px] text-rose-300/80 font-medium">
                          Slain by {ch.deathInfo.executionerName}
                        </div>
                      )}

                      <p className="text-[11px] italic text-slate-300/85 leading-relaxed line-clamp-3 border-y border-slate-700/60 py-2 w-full">
                        &ldquo;{memorial?.epitaph || ch.deathInfo?.causeOfDeath || 'Remembered in the chronicles.'}&rdquo;
                      </p>

                      {/* Flickering Candle Row */}
                      <div className="flex items-center justify-center gap-1.5 pt-1">
                        {Array.from({ length: Math.min(candles, 5) }).map((_, idx) => (
                          <div key={idx} className="flex flex-col items-center">
                            <Flame size={13} className="text-amber-400 candle-flicker drop-shadow-[0_0_6px_rgba(251,191,36,0.9)]" />
                            <div className="w-1.5 h-2.5 bg-amber-100/80 rounded-b-sm" />
                          </div>
                        ))}
                        {candles > 5 && (
                          <span className="text-[10px] text-amber-300 font-bold">+{candles - 5}</span>
                        )}
                      </div>
                    </div>

                    {/* Stone Pedestal Base */}
                    <div className="w-64 h-10 rounded-b-xl bg-gradient-to-b from-slate-700 to-slate-900 border-x-2 border-b-2 border-slate-600/80 flex items-center justify-between px-3 shadow-lg">
                      <button
                        type="button"
                        onClick={() => handleLightCandle(ch.id)}
                        className="px-2.5 py-1 rounded bg-amber-500/20 hover:bg-amber-500/35 border border-amber-500/40 text-[10px] font-bold text-amber-200 inline-flex items-center gap-1"
                      >
                        <Flame size={11} className="text-amber-400" /> Candle ({candles})
                      </button>
                      <button
                        type="button"
                        onClick={() => setInspectCharId(ch.id)}
                        className="text-[10px] text-slate-300 hover:text-white font-semibold"
                      >
                        Inspect / Edit
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Tombstone Inspection & Edit Modal */}
      {inspectedChar && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="w-full max-w-lg rounded-2xl bg-[#131826] border border-slate-700 p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-base font-bold text-slate-100">
                Memorial Engraving: {getEcosystemCharacterDisplayName(inspectedChar, activeWorld)}
              </h3>
              <button
                type="button"
                onClick={() => setInspectCharId(null)}
                className="p-1.5 rounded bg-slate-800 text-slate-300"
              >
                <X size={15} />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-slate-400 block mb-1">Era / Year of Passing</label>
                  <input
                    type="text"
                    value={inspectedChar.deathInfo?.eraLabel ?? ''}
                    onChange={(e) =>
                      updateEcosystem((eco) => ({
                        ...eco,
                        characters: eco.characters.map((c) =>
                          c.id === inspectedChar.id
                            ? {
                                ...c,
                                deathInfo: {
                                  causeOfDeath: c.deathInfo?.causeOfDeath ?? '',
                                  ...c.deathInfo,
                                  eraLabel: e.target.value,
                                },
                              }
                            : c
                        ),
                      }))
                    }
                    className="w-full px-2.5 py-1.5 rounded bg-slate-950 border border-slate-700"
                  />
                </div>
                <div>
                  <label className="text-slate-400 block mb-1">Executioner / Foe</label>
                  <input
                    type="text"
                    value={inspectedChar.deathInfo?.executionerName ?? ''}
                    onChange={(e) =>
                      updateEcosystem((eco) => ({
                        ...eco,
                        characters: eco.characters.map((c) =>
                          c.id === inspectedChar.id
                            ? {
                                ...c,
                                deathInfo: {
                                  causeOfDeath: c.deathInfo?.causeOfDeath ?? '',
                                  ...c.deathInfo,
                                  executionerName: e.target.value,
                                },
                              }
                            : c
                        ),
                      }))
                    }
                    className="w-full px-2.5 py-1.5 rounded bg-slate-950 border border-slate-700"
                  />
                </div>
              </div>

              <div>
                <label className="text-slate-400 block mb-1">Cause of Death</label>
                <input
                  type="text"
                  value={inspectedChar.deathInfo?.causeOfDeath ?? ''}
                  onChange={(e) =>
                    updateEcosystem((eco) => ({
                      ...eco,
                      characters: eco.characters.map((c) =>
                        c.id === inspectedChar.id
                          ? {
                              ...c,
                              deathInfo: {
                                ...c.deathInfo,
                                causeOfDeath: e.target.value,
                              },
                            }
                          : c
                      ),
                    }))
                  }
                  className="w-full px-2.5 py-1.5 rounded bg-slate-950 border border-slate-700"
                />
              </div>

              <div>
                <label className="text-slate-400 block mb-1">Carved Epitaph</label>
                <textarea
                  rows={3}
                  value={inspectedMemorial?.epitaph ?? ''}
                  onChange={(e) => {
                    const text = e.target.value;
                    updateEcosystem((eco) => {
                      const exists = eco.memorials.some((m) => m.characterId === inspectedChar.id);
                      return {
                        ...eco,
                        memorials: exists
                          ? eco.memorials.map((m) =>
                              m.characterId === inspectedChar.id ? { ...m, epitaph: text } : m
                            )
                          : [
                              ...eco.memorials,
                              { characterId: inspectedChar.id, epitaph: text, candlesLit: 0, resurrectedCount: 0 },
                            ],
                      };
                    });
                  }}
                  className="w-full px-2.5 py-1.5 rounded bg-slate-950 border border-slate-700 italic"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 pt-3">
              <button
                type="button"
                onClick={() => handleLightCandle(inspectedChar.id)}
                className="px-3 py-1.5 rounded-lg bg-amber-500/20 border border-amber-500/40 text-xs font-semibold text-amber-200 inline-flex items-center gap-1.5"
              >
                <Flame size={13} /> Light Candle ({inspectedMemorial?.candlesLit ?? 0})
              </button>
              <button
                type="button"
                onClick={() => handleResurrect(inspectedChar.id)}
                className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-extrabold text-white inline-flex items-center gap-1.5"
              >
                <RotateCcw size={13} /> Resurrect to Living Roster
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Leather-Bound World Chronicle Book */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-bold text-amber-200 flex items-center gap-2">
            <BookOpen size={18} className="text-amber-400" /> Sacred Chronicle of {activeWorld.name} ({filteredChronicle.length} Entries)
          </h3>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={filterCategory}
              onChange={(e) => {
                setFilterCategory(e.target.value as 'all' | ChronicleCategory);
                setBookSpread(0);
              }}
              className="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs"
            >
              <option value="all">All Chapters</option>
              <option value="birth">Births</option>
              <option value="marriage">Marriages</option>
              <option value="relationship">Relationships</option>
              <option value="boss">World Bosses</option>
              <option value="tournament">Tournaments</option>
              <option value="war">Wars</option>
              <option value="death">Memorials</option>
              <option value="resurrection">Resurrections</option>
              <option value="custom">Custom Lore</option>
            </select>
            <button
              type="button"
              onClick={() => setInscribeOpen((o) => !o)}
              className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-xs font-extrabold text-slate-950 inline-flex items-center gap-1.5"
            >
              <Feather size={13} /> Inscribe New Entry
            </button>
          </div>
        </div>

        {inscribeOpen && (
          <div className="flex flex-wrap gap-2 bg-[#1a1510] p-3.5 rounded-xl border border-amber-700/50">
            <select
              value={customCategory}
              onChange={(e) => setCustomCategory(e.target.value as ChronicleCategory)}
              className="px-2.5 py-1.5 rounded bg-slate-950 border border-amber-700/40 text-xs text-amber-100"
            >
              <option value="custom">Custom Lore</option>
              <option value="lineage">Lineage</option>
              <option value="marriage">Marriage</option>
              <option value="faction">Faction</option>
              <option value="war">War</option>
            </select>
            <input
              type="text"
              placeholder="Write a historical passage to inscribe into the tome..."
              value={customText}
              onChange={(e) => setCustomText(e.target.value)}
              className="flex-1 min-w-[220px] px-3 py-1.5 rounded bg-slate-950 border border-amber-700/40 text-xs text-amber-50"
            />
            <button
              type="button"
              onClick={() => {
                if (!customText.trim()) return;
                addChronicleEntry({
                  eraLabel: ecosystem.currentEraLabel,
                  category: customCategory,
                  text: customText.trim(),
                  involvedCharacterIds: [],
                });
                setCustomText('');
                setBookSpread(0);
                setInscribeOpen(false);
              }}
              className="px-3.5 py-1.5 rounded bg-amber-500 hover:bg-amber-400 text-xs font-bold text-slate-950 inline-flex items-center gap-1"
            >
              <Plus size={13} /> Seal Entry
            </button>
          </div>
        )}

        {/* Open Two-Page Leather & Parchment Tome */}
        {(() => {
          const perPage = 4;
          const entriesPerSpread = perPage * 2;
          const totalSpreads = Math.max(1, Math.ceil(filteredChronicle.length / entriesPerSpread));
          const safeSpread = Math.min(bookSpread, totalSpreads - 1);
          const leftEntries = filteredChronicle.slice(
            safeSpread * entriesPerSpread,
            safeSpread * entriesPerSpread + perPage
          );
          const rightEntries = filteredChronicle.slice(
            safeSpread * entriesPerSpread + perPage,
            safeSpread * entriesPerSpread + entriesPerSpread
          );

          const renderBookPage = (entries: typeof filteredChronicle, pageNum: number, side: 'left' | 'right') => (
            <div
              key={`book_p_${pageNum}`}
              className={`flex-1 min-h-[380px] p-5 md:p-6 flex flex-col justify-between binder-page-flip ${
                side === 'left'
                  ? 'rounded-t-xl lg:rounded-tr-none lg:rounded-l-xl bg-gradient-to-br from-[#231b12] via-[#1c160f] to-[#15100b] border-r border-amber-900/40'
                  : 'rounded-b-xl lg:rounded-bl-none lg:rounded-r-xl bg-gradient-to-bl from-[#231b12] via-[#1c160f] to-[#15100b]'
              }`}
              style={{
                boxShadow:
                  side === 'left'
                    ? 'inset -18px 0 28px rgba(0,0,0,0.55)'
                    : 'inset 18px 0 28px rgba(0,0,0,0.55)',
              }}
            >
              <div className="space-y-3.5">
                <div className="flex items-center justify-between border-b border-amber-500/25 pb-2 font-serif">
                  <span className="text-[11px] uppercase tracking-[0.22em] text-amber-400/80 font-semibold">
                    Chronicle Folio
                  </span>
                  <span className="text-[11px] text-amber-300/60 italic">Page {pageNum}</span>
                </div>

                {entries.length === 0 ? (
                  <div className="py-16 text-center font-serif italic text-xs text-amber-200/40">
                    &mdash; Unwritten parchment awaits future deeds &mdash;
                  </div>
                ) : (
                  <div className="space-y-3">
                    {entries.map((entry, idx) => (
                      <div
                        key={entry.id}
                        className="p-3 rounded-lg bg-black/25 border border-amber-500/15 space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-serif text-xs font-bold text-amber-300">
                            ✦ {entry.eraLabel}
                          </span>
                          <span className="px-2 py-0.5 rounded-full bg-rose-950/70 border border-rose-500/35 text-[9px] uppercase tracking-wider font-bold text-rose-200">
                            {entry.category}
                          </span>
                        </div>
                        <p className="font-serif text-[13px] leading-relaxed text-amber-50/90">
                          {safeSpread === 0 && side === 'left' && idx === 0 && entry.text.length > 0 ? (
                            <>
                              <span className="text-xl font-black text-amber-400 float-left mr-1.5 leading-none">
                                {entry.text[0]}
                              </span>
                              {entry.text.slice(1)}
                            </>
                          ) : (
                            entry.text
                          )}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="pt-4 border-t border-amber-500/15 flex items-center justify-between text-[10px] font-serif italic text-amber-200/50">
                <span>{ecosystem.currentEraLabel}</span>
                <span>Recorded by the World Scribe</span>
              </div>
            </div>
          );

          return (
            <div className="space-y-3">
              {/* Outer Tooled Leather Cover Frame */}
              <div
                className="rounded-2xl p-3 md:p-4 border-4 border-[#4a2e16] bg-gradient-to-b from-[#331e0e] to-[#211309] shadow-2xl relative flex flex-col lg:flex-row"
                style={{ boxShadow: '0 22px 50px rgba(0,0,0,0.85), inset 0 0 20px rgba(245,158,11,0.12)' }}
              >
                {/* Crimson Silk Bookmark Ribbon */}
                <div className="hidden lg:block absolute -top-1 left-1/2 -translate-x-1/2 w-3.5 h-16 bg-gradient-to-b from-rose-700 to-rose-900 rounded-b-sm shadow-lg z-20 border-x border-rose-400/30" />

                {renderBookPage(leftEntries, safeSpread * 2 + 1, 'left')}

                {/* Center Book Binding Spine */}
                <div className="hidden lg:flex w-4 shrink-0 bg-gradient-to-r from-[#0d0905] via-[#2b1d12] to-[#0d0905] border-x border-amber-900/50" />

                {renderBookPage(rightEntries, safeSpread * 2 + 2, 'right')}
              </div>

              {/* Page Turning Bar */}
              <div className="flex items-center justify-center gap-3">
                <button
                  type="button"
                  disabled={safeSpread <= 0}
                  onClick={() => setBookSpread((s) => Math.max(0, s - 1))}
                  className="px-4 py-1.5 rounded-lg bg-[#1c160f] hover:bg-[#2a2117] border border-amber-700/40 text-xs font-semibold text-amber-200 inline-flex items-center gap-1 disabled:opacity-40"
                >
                  <ChevronLeft size={14} /> Turn Back
                </button>
                <span className="text-xs font-serif text-amber-300/80">
                  Spread {safeSpread + 1} of {totalSpreads}
                </span>
                <button
                  type="button"
                  disabled={safeSpread >= totalSpreads - 1}
                  onClick={() => setBookSpread((s) => Math.min(totalSpreads - 1, s + 1))}
                  className="px-4 py-1.5 rounded-lg bg-[#1c160f] hover:bg-[#2a2117] border border-amber-700/40 text-xs font-semibold text-amber-200 inline-flex items-center gap-1 disabled:opacity-40"
                >
                  Next Page <ChevronRight size={14} />
                </button>
              </div>
            </div>
          );
        })()}
      </section>
    </div>
  );
};
