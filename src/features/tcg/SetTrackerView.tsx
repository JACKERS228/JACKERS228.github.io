import React, { useEffect, useState } from 'react';
import { Award, CheckCircle2, Lock, Plus } from 'lucide-react';
import { CardRenderer } from '../../components/cards/CardRenderer';
import { InfoTooltip } from '../../components/common/InfoTooltip';
import { ArtworkDisplay, IconDisplay } from '../../components/media/MediaDisplay';
import { calculateSetCompletion } from '../../engine/packEngine';
import { useGameStore } from '../../store/useGameStore';
import type { CardKind } from '../../types';

export const SetTrackerView: React.FC = () => {
  const { activeWorld, addDirectToCollection } = useGameStore();
  const [selectedSetId, setSelectedSetId] = useState('');
  const [masterMode, setMasterMode] = useState(false);

  useEffect(() => {
    if (activeWorld && !selectedSetId && activeWorld.settings.sets.length > 0) {
      setSelectedSetId(activeWorld.settings.sets[0].id);
    }
  }, [activeWorld, selectedSetId]);

  if (!activeWorld) return null;
  const { settings, studio, tcg } = activeWorld;

  const resolveEntity = (kind: CardKind, entityId: string) => {
    if (kind === 'character') return studio.cards.find((c) => c.id === entityId);
    if (kind === 'pet') return studio.pets.find((p) => p.id === entityId);
    if (kind === 'instant') return (studio.instants ?? []).find((i) => i.id === entityId);
    return studio.equipment.find((e) => e.id === entityId);
  };

  const activeSet = settings.sets.find((s) => s.id === selectedSetId) ?? settings.sets[0];
  const activeSummary = activeSet
    ? calculateSetCompletion(activeSet.id, studio, tcg.collection, settings, tcg.boosterPacks)
    : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-100 flex items-center gap-2">
            <Award size={20} className="text-amber-400" /> Sets
            <InfoTooltip text="Track collected cards in each Set. Enable Master Set to count every variation." />
          </h2>
          <p className="text-xs text-slate-400">
            Track TCG collection progress across custom Sets and Variations.
          </p>
        </div>

        <label
          title="Require collecting every Foil / Alt-Art Variation in the Set"
          className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#131826] border border-slate-700 text-xs font-semibold cursor-pointer"
        >
          <input
            type="checkbox"
            checked={masterMode}
            onChange={(e) => setMasterMode(e.target.checked)}
            className="accent-amber-500"
          />
          Master Set
        </label>
      </div>

      {/* Set Banner Cards */}
      <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
        {settings.sets.map((st) => {
          const sum = calculateSetCompletion(st.id, studio, tcg.collection, settings, tcg.boosterPacks);
          const owned = masterMode ? sum.ownedMasterSlots : sum.ownedUniqueCount;
          const total = masterMode ? sum.totalMasterSlots : sum.totalItems;
          const pct = total > 0 ? Math.round((owned / total) * 100) : 0;
          const isComplete = masterMode ? sum.isMasterComplete : sum.isStandardComplete;

          return (
            <button
              key={st.id}
              type="button"
              onClick={() => setSelectedSetId(st.id)}
              className={`rounded-2xl overflow-hidden border-2 text-left transition relative bg-[#131826] ${
                activeSet?.id === st.id
                  ? 'ring-2 ring-amber-400 scale-[1.01]'
                  : 'hover:border-slate-500'
              }`}
              style={{ borderColor: isComplete ? '#22c55e' : st.color }}
            >
              <div className="h-24 relative overflow-hidden bg-slate-950">
                <ArtworkDisplay image={st.bannerImage} name={st.name} accentColor={st.color} fallbackIcon={st.icon} />
                <div className="absolute inset-0 bg-gradient-to-t from-[#131826] via-black/40 to-transparent" />
                <div className="absolute top-2 left-2 px-2 py-0.5 rounded-full text-[10px] font-black text-slate-950" style={{ backgroundColor: st.color }}>
                  {st.code}
                </div>
                {isComplete && (
                  <div className="absolute top-2 right-2 px-2 py-0.5 rounded-full bg-emerald-500 text-slate-950 text-[10px] font-black inline-flex items-center gap-1 shadow">
                    <CheckCircle2 size={11} /> COMPLETE!
                  </div>
                )}
              </div>

              <div className="p-4 space-y-2.5">
                <div className="flex items-center gap-2">
                  <IconDisplay icon={st.icon} size={16} color={st.color} />
                  <span className="text-sm font-bold text-slate-100">{st.name}</span>
                </div>
                <p className="text-[11px] text-slate-400 line-clamp-2">{st.description}</p>
                <div className="space-y-1">
                  <div className="flex justify-between text-xs font-semibold">
                    <span className="text-slate-300">{owned} / {total} Collected</span>
                    <span style={{ color: isComplete ? '#34d399' : st.color }}>{pct}%</span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-950 overflow-hidden border border-slate-800">
                    <div
                      className="h-full transition-all duration-300"
                      style={{ width: `${pct}%`, backgroundColor: isComplete ? '#22c55e' : st.color }}
                    />
                  </div>
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Selected Set Checklist */}
      {activeSet && activeSummary && (
        <div className="rounded-2xl bg-[#131826] border border-slate-800 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
            <div>
              <h3 className="text-base font-bold text-slate-100">
                {activeSet.name} ({activeSet.code}) Checklist
              </h3>
              <p className="text-xs text-slate-400">
                {activeSummary.totalItems} card(s) assigned to this set in Studio.
              </p>
            </div>
          </div>

          {activeSummary.items.length === 0 ? (
            <div className="text-xs text-slate-500 text-center py-8">
              No Cards, Companions, or Equipment assigned to this Set yet. Assign them in the Studio!
            </div>
          ) : (
            <div className="flex flex-wrap gap-5 pt-3 px-2">
              {activeSummary.items.map((item, idx) => {
                const entity = resolveEntity(item.cardKind, item.entityId);
                if (!entity) return null;
                const rar = settings.rarities.find((r) => r.id === item.rarityId);
                const isCollected = item.ownedQty > 0;

                return (
                  <div key={`${item.cardKind}:${item.entityId}`} className="flex flex-col items-center gap-2">
                    <div className="relative">
                      <div className={isCollected ? '' : 'opacity-30 grayscale contrast-75 pointer-events-none'}>
                        <CardRenderer
                          world={activeWorld}
                          kind={item.cardKind}
                          entity={entity}
                          variationId={item.ownedVariationIds[0] ?? settings.variations[0]?.id}
                          setIdOverride={activeSet.id}
                          quantityBadge={isCollected ? item.ownedQty : undefined}
                          size="sm"
                        />
                      </div>

                      {!isCollected && (
                        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-3 text-center">
                          <div className="w-10 h-10 rounded-full bg-slate-950/90 border border-slate-700 flex items-center justify-center">
                            <Lock size={16} className="text-slate-400" />
                          </div>
                          <span className="text-xs font-bold text-slate-200 bg-slate-950/80 px-2 py-0.5 rounded">
                            #{String(idx + 1).padStart(3, '0')} {item.name}
                          </span>
                          <span className="text-[10px] font-semibold" style={{ color: rar?.color ?? '#94a3b8' }}>
                            {rar?.name} — Unowned
                          </span>
                          {settings.featureToggles.sandboxFreeMode && (
                            <button
                              type="button"
                              onClick={() =>
                                addDirectToCollection(
                                  item.cardKind,
                                  item.entityId,
                                  settings.variations[0]?.id ?? 'var_std',
                                  1,
                                  activeSet.id
                                )
                              }
                              className="px-2.5 py-1 rounded bg-sky-600 hover:bg-sky-500 text-[10px] font-bold text-white inline-flex items-center gap-1 shadow"
                            >
                              <Plus size={10} /> Direct Add
                            </button>
                          )}
                        </div>
                      )}
                    </div>

                    {masterMode && settings.featureToggles.variations && (
                      <div className="flex gap-1">
                        {settings.variations.map((v) => {
                          const hasVar = item.ownedVariationIds.includes(v.id);
                          return (
                            <span
                              key={v.id}
                              title={`${v.name}: ${hasVar ? 'Collected' : 'Missing'}`}
                              className={`px-1.5 py-0.5 rounded text-[9px] font-bold border ${
                                hasVar
                                  ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                                  : 'bg-slate-950 border-slate-800 text-slate-600'
                              }`}
                            >
                              {v.badgeText}
                            </span>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
