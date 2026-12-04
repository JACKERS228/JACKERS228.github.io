import React, { useState } from 'react';
import { BookPlus, Copy, Plus, Search, Trash2, X } from 'lucide-react';
import { AbilityBuilder } from '../../components/cards/AbilityBuilder';
import { CardRenderer } from '../../components/cards/CardRenderer';
import { CollapsibleSection } from '../../components/common/CollapsibleSection';
import { InfoTooltip } from '../../components/common/InfoTooltip';
import { IconDisplay } from '../../components/media/MediaDisplay';
import { IconRefPicker, ImageRefPicker } from '../../components/media/MediaPicker';
import { useGameStore } from '../../store/useGameStore';
import type { PetDef } from '../../types';
import { deepClone, makeId } from '../../utils/id';

export const PetStudioView: React.FC = () => {
  const { activeWorld, upsertPet, deletePet, addDirectToCollection } = useGameStore();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [toast, setToast] = useState<string | null>(null);

  if (!activeWorld) return null;
  const { settings, studio } = activeWorld;
  const t = settings.featureToggles;
  const pets = studio.pets.filter((p) => p.name.toLowerCase().includes(search.toLowerCase()));
  const current = editingId ? studio.pets.find((p) => p.id === editingId) : undefined;

  const allResources = Array.from(
    new Map(activeWorld.tcg.rulesets.flatMap((r) => r.resources).map((r) => [r.id, r])).values()
  );

  const handleCreate = () => {
    const ecoStats: Record<string, number> = {};
    const tcgStats: Record<string, number> = {};
    for (const s of settings.stats) {
      ecoStats[s.id] = s.battleRole === 'health' ? 3 : 1;
      tcgStats[s.id] = Math.max(1, Math.round(s.defaultValue * 0.6));
    }
    const created: PetDef = {
      id: makeId('pet'),
      name: 'New Companion',
      lore: 'A loyal companion ready for the Ecosystem or TCG.',
      rarityId: settings.rarities[1]?.id ?? settings.rarities[0]?.id ?? 'rar_common',
      setId: settings.sets[1]?.id ?? settings.sets[0]?.id,
      categoryId: settings.petCategories[0]?.id,
      ecosystemStatBonuses: ecoStats,
      tcgStats,
      playCosts: allResources[0] ? { [allResources[0].id]: 1 } : {},
      abilities: [],
      usableAsTcgCard: true,
      usableInEcosystem: true,
      tags: ['companions'],
      createdAt: Date.now(),
    };
    upsertPet(created);
    setEditingId(created.id);
  };

  const handleDuplicate = (source: PetDef) => {
    const copy: PetDef = {
      ...deepClone(source),
      id: makeId('pet'),
      name: `${source.name} (Copy)`,
      createdAt: Date.now(),
    };
    upsertPet(copy);
    setEditingId(copy.id);
    setToast(`Duplicated "${source.name}"!`);
    setTimeout(() => setToast(null), 2200);
  };

  const patch = (p: Partial<PetDef>) => current && upsertPet({ ...current, ...p });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-100 flex items-center gap-2">
            Companions ({studio.pets.length})
            <InfoTooltip text="Design companions that can bond with Life Mode characters and/or serve as standalone TCG cards." />
          </h2>
          <p className="text-xs text-slate-400">
            Click any Companion card to customize artwork, bonuses, TCG stats, Set, and abilities.
          </p>
        </div>
        <button
          type="button"
          onClick={handleCreate}
          className="px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-xs font-extrabold text-slate-950 inline-flex items-center gap-1.5"
        >
          <Plus size={15} /> New Companion
        </button>
      </div>

      {toast && (
        <div className="px-3 py-2 rounded-lg bg-emerald-500/20 border border-emerald-500/40 text-xs text-emerald-200">
          {toast}
        </div>
      )}

      <div className="relative max-w-sm">
        <Search size={13} className="absolute left-2.5 top-2.5 text-slate-500" />
        <input
          type="text"
          placeholder="Filter companions..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-[#131826] border border-slate-800 text-xs"
        />
      </div>

      <div className="flex flex-wrap gap-5 items-stretch">
        {pets.map((p) => (
          <div key={p.id} className="group flex flex-col items-center gap-1.5">
            <CardRenderer
              world={activeWorld}
              kind="pet"
              entity={p}
              size="md"
              onClick={() => setEditingId(p.id)}
            />
            <div className="text-[10px] text-slate-400">
              {p.usableAsTcgCard ? 'TCG Card' : ''}{p.usableAsTcgCard && p.usableInEcosystem ? ' • ' : ''}{p.usableInEcosystem ? 'Ecosystem Companion' : ''}
            </div>
          </div>
        ))}

        <button
          type="button"
          onClick={handleCreate}
          className="w-56 min-h-[320px] rounded-xl border-2 border-dashed border-slate-700 hover:border-emerald-400 bg-slate-900/40 hover:bg-slate-900/80 flex flex-col items-center justify-center gap-2 text-slate-400 hover:text-emerald-300 transition"
        >
          <Plus size={28} />
          <span className="text-xs font-bold">New Companion</span>
        </button>
      </div>

      {current && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-40">
          <div className="w-full max-w-5xl max-h-[92vh] overflow-y-auto rounded-2xl bg-[#131826] border border-slate-700 p-5 md:p-6 shadow-2xl">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3 mb-5">
              <h3 className="text-lg font-bold text-slate-100">Edit Companion: {current.name}</h3>
              <div className="flex gap-2">
                {current.usableAsTcgCard && (
                  <button
                    type="button"
                    onClick={() => {
                      addDirectToCollection('pet', current.id, settings.variations[0]?.id ?? 'var_std', 1);
                      setToast(`Added "${current.name}" Companion Card to Collection!`);
                      setTimeout(() => setToast(null), 2200);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-sky-600/25 border border-sky-500/40 text-xs font-semibold text-sky-200 inline-flex items-center gap-1"
                  >
                    <BookPlus size={13} /> + Collection
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleDuplicate(current)}
                  className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-semibold text-slate-200 inline-flex items-center gap-1"
                  title="Duplicate companion"
                >
                  <Copy size={13} /> Duplicate
                </button>
                <button
                  type="button"
                  onClick={() => {
                    deletePet(current.id);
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

            <div className="flex flex-col lg:flex-row gap-6">
              <div className="flex-1 space-y-4">
                <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div>
                    <label className="text-xs text-slate-400 block mb-1">Companion Name</label>
                    <input
                      type="text"
                      value={current.name}
                      onChange={(e) => patch({ name: e.target.value })}
                      className="w-full px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-sm"
                    />
                  </div>
                  {t.rarities && (
                    <div>
                      <label className="text-xs text-slate-400 block mb-1">Rarity</label>
                      <select
                        value={current.rarityId}
                        onChange={(e) => patch({ rarityId: e.target.value })}
                        className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs"
                      >
                        {settings.rarities.map((r) => (
                          <option key={r.id} value={r.id}>{r.name}</option>
                        ))}
                      </select>
                    </div>
                  )}
                  {t.sets && (
                    <div>
                      <label className="text-xs text-slate-400 block mb-1">Set / Series</label>
                      <select
                        value={current.setId ?? ''}
                        onChange={(e) => patch({ setId: e.target.value || undefined })}
                        className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs"
                      >
                        <option value="">No Set</option>
                        {settings.sets.map((s) => (
                          <option key={s.id} value={s.id}>{s.name} ({s.code})</option>
                        ))}
                      </select>
                    </div>
                  )}
                  <div>
                    <label className="text-xs text-slate-400 block mb-1">Category</label>
                    <select
                      value={current.categoryId ?? ''}
                      onChange={(e) => patch({ categoryId: e.target.value || undefined })}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs"
                    >
                      <option value="">None</option>
                      {settings.petCategories.map((c) => (
                        <option key={c.id} value={c.id}>{c.name}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <CollapsibleSection
                  title="Artwork, Type Icon, Modes & Lore"
                  subtitle="Customize illustration, header icon, TCG/Ecosystem flags, and flavor text"
                >
                  <ImageRefPicker
                    worldId={activeWorld.id}
                    value={current.image}
                    onChange={(image) => patch({ image })}
                    previewName={current.name}
                    accentColor={settings.rarities.find((r) => r.id === current.rarityId)?.color ?? '#34d399'}
                  />

                  <div className="rounded-lg bg-slate-950/70 border border-slate-800 p-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div className="flex items-center gap-3">
                      <label className="inline-flex items-center gap-1.5 text-slate-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={
                            current.showTypeIcon ??
                            settings.cardAppearance?.cardTypeIcons?.pet?.visible ??
                            true
                          }
                          onChange={(e) => patch({ showTypeIcon: e.target.checked })}
                        />
                        Show Card Type Icon
                      </label>
                      {current.showTypeIcon !== undefined && (
                        <button
                          type="button"
                          onClick={() => patch({ showTypeIcon: undefined, typeIconOverride: undefined })}
                          className="text-[10px] text-slate-400 hover:text-slate-200 underline"
                        >
                          Use World Default
                        </button>
                      )}
                    </div>
                    {(current.showTypeIcon ?? settings.cardAppearance?.cardTypeIcons?.pet?.visible ?? true) && (
                      <IconRefPicker
                        worldId={activeWorld.id}
                        label=""
                        value={current.typeIconOverride ?? settings.cardAppearance?.cardTypeIcons?.pet?.icon}
                        onChange={(typeIconOverride) => patch({ typeIconOverride })}
                      />
                    )}
                  </div>

                  <div className="flex flex-wrap gap-4 bg-slate-950/70 p-3 rounded-lg border border-slate-800">
                    <label className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={current.usableAsTcgCard}
                        onChange={(e) => patch({ usableAsTcgCard: e.target.checked })}
                      />
                      Usable as TCG Card
                    </label>
                    <label className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={current.usableInEcosystem}
                        onChange={(e) => patch({ usableInEcosystem: e.target.checked })}
                      />
                      Adoptable by Living Characters in Ecosystem
                    </label>
                  </div>

                  <div>
                    <label className="text-xs text-slate-400 block mb-1">Lore</label>
                    <textarea
                      rows={2}
                      value={current.lore}
                      onChange={(e) => patch({ lore: e.target.value })}
                      className="w-full px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs"
                    />
                  </div>
                </CollapsibleSection>

                {(t.stats || allResources.length > 0) && (
                  <CollapsibleSection
                    title="Stats & TCG Play Costs"
                    subtitle="Configure Ecosystem stat bonuses, TCG combat stats, and play costs"
                  >
                {t.stats && (
                  <div className="grid md:grid-cols-2 gap-4">
                    <div className="p-3 rounded-lg bg-slate-950/60 border border-slate-800 space-y-2">
                      <div className="text-xs font-semibold text-emerald-300">Ecosystem Owner Stat Bonuses</div>
                      <div className="grid grid-cols-2 gap-2 max-h-48 overflow-y-auto pr-1">
                        {settings.stats.map((st) => (
                          <label key={st.id} className="flex items-center justify-between gap-2 text-xs">
                            <span style={{ color: st.color }} className="inline-flex items-center gap-1 truncate">
                              {st.icon && <IconDisplay icon={st.icon} size={10} color={st.color} />}
                              {st.shortLabel}
                            </span>
                            <input
                              type="number"
                              value={current.ecosystemStatBonuses[st.id] ?? 0}
                              onChange={(e) =>
                                patch({
                                  ecosystemStatBonuses: {
                                    ...current.ecosystemStatBonuses,
                                    [st.id]: Number(e.target.value) || 0,
                                  },
                                })
                              }
                              className="w-16 px-2 py-1 rounded bg-slate-900 border border-slate-700 text-xs"
                            />
                          </label>
                        ))}
                      </div>
                    </div>

                    <div className="p-3 rounded-lg bg-slate-950/60 border border-slate-800 space-y-2">
                      <div className="text-xs font-semibold text-sky-300">TCG Unit Stats</div>
                      <div className="grid grid-cols-2 gap-2 max-h-48 overflow-y-auto pr-1">
                        {settings.stats.map((st) => (
                          <label key={st.id} className="flex items-center justify-between gap-2 text-xs">
                            <span style={{ color: st.color }} className="inline-flex items-center gap-1 truncate">
                              {st.icon && <IconDisplay icon={st.icon} size={10} color={st.color} />}
                              {st.shortLabel}
                            </span>
                            <input
                              type="number"
                              value={current.tcgStats[st.id] ?? st.defaultValue}
                              onChange={(e) =>
                                patch({
                                  tcgStats: {
                                    ...current.tcgStats,
                                    [st.id]: Number(e.target.value) || 0,
                                  },
                                })
                              }
                              className="w-16 px-2 py-1 rounded bg-slate-900 border border-slate-700 text-xs"
                            />
                          </label>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {allResources.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    <span className="text-xs text-slate-400 self-center">TCG Play Costs:</span>
                    {allResources.map((res) => (
                      <label key={res.id} className="flex items-center gap-1.5 px-2 py-1 rounded bg-slate-950 border border-slate-800 text-xs">
                        <span style={{ color: res.color }}>{res.name}</span>
                        <input
                          type="number"
                          min={0}
                          value={current.playCosts[res.id] ?? 0}
                          onChange={(e) =>
                            patch({ playCosts: { ...current.playCosts, [res.id]: Math.max(0, Number(e.target.value) || 0) } })
                          }
                          className="w-12 px-1 py-0.5 rounded bg-slate-900 border border-slate-700"
                        />
                      </label>
                    ))}
                  </div>
                )}
                  </CollapsibleSection>
                )}

                {t.abilities && (
                  <CollapsibleSection
                    title={`Custom Abilities (${current.abilities.length})`}
                    subtitle="Define battle abilities for this Companion"
                  >
                    <AbilityBuilder
                      world={activeWorld}
                      abilities={current.abilities}
                      onChange={(abilities) => patch({ abilities })}
                      context="pet"
                    />
                  </CollapsibleSection>
                )}
              </div>

              <div className="lg:w-76 shrink-0 flex flex-col items-center">
                <CardRenderer world={activeWorld} kind="pet" entity={current} size="lg" />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
