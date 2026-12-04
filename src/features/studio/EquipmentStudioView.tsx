import React, { useState } from 'react';
import { BookPlus, Copy, Plus, Search, Trash2, X } from 'lucide-react';
import { AbilityBuilder } from '../../components/cards/AbilityBuilder';
import { CardRenderer } from '../../components/cards/CardRenderer';
import { CollapsibleSection } from '../../components/common/CollapsibleSection';
import { InfoTooltip } from '../../components/common/InfoTooltip';
import { IconDisplay } from '../../components/media/MediaDisplay';
import { IconRefPicker, ImageRefPicker } from '../../components/media/MediaPicker';
import { useGameStore } from '../../store/useGameStore';
import type { EquipmentDef } from '../../types';
import { deepClone, makeId } from '../../utils/id';

export const EquipmentStudioView: React.FC = () => {
  const { activeWorld, upsertEquipment, deleteEquipment, addDirectToCollection } = useGameStore();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [toast, setToast] = useState<string | null>(null);

  if (!activeWorld) return null;
  const { settings, studio } = activeWorld;
  const t = settings.featureToggles;
  const equipmentList = studio.equipment.filter((e) =>
    e.name.toLowerCase().includes(search.toLowerCase())
  );
  const current = editingId ? studio.equipment.find((e) => e.id === editingId) : undefined;

  const allResources = Array.from(
    new Map(activeWorld.tcg.rulesets.flatMap((r) => r.resources).map((r) => [r.id, r])).values()
  );

  const handleCreate = () => {
    const bonuses: Record<string, number> = {};
    for (const s of settings.stats) {
      bonuses[s.id] = s.battleRole === 'attack' ? 3 : 0;
    }
    const created: EquipmentDef = {
      id: makeId('eq'),
      name: 'New Equipment',
      lore: 'Custom gear forged for heroes or TCG decks.',
      rarityId: settings.rarities[1]?.id ?? settings.rarities[0]?.id ?? 'rar_common',
      setId: settings.sets[1]?.id ?? settings.sets[0]?.id,
      slotId: settings.equipmentSlots[0]?.id ?? 'slot_weapon',
      statBonuses: bonuses,
      playCosts: allResources[0] ? { [allResources[0].id]: 1 } : {},
      abilities: [],
      usableAsTcgCard: true,
      usableInEcosystem: true,
      tags: ['companions'],
      createdAt: Date.now(),
    };
    upsertEquipment(created);
    setEditingId(created.id);
  };

  const handleDuplicate = (source: EquipmentDef) => {
    const copy: EquipmentDef = {
      ...deepClone(source),
      id: makeId('eq'),
      name: `${source.name} (Copy)`,
      createdAt: Date.now(),
    };
    upsertEquipment(copy);
    setEditingId(copy.id);
    setToast(`Duplicated "${source.name}"!`);
    setTimeout(() => setToast(null), 2200);
  };

  const patch = (p: Partial<EquipmentDef>) => current && upsertEquipment({ ...current, ...p });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-100 flex items-center gap-2">
            Equipment ({studio.equipment.length})
            <InfoTooltip text="Design gear items equippable by Life Mode characters and/or usable as attachable TCG cards." />
          </h2>
          <p className="text-xs text-slate-400">
            Click any Equipment card to customize art, slot, stat bonuses, Set, and abilities.
          </p>
        </div>
        <button
          type="button"
          onClick={handleCreate}
          className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-xs font-extrabold text-slate-950 inline-flex items-center gap-1.5"
        >
          <Plus size={15} /> New Equipment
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
          placeholder="Filter equipment..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-[#131826] border border-slate-800 text-xs"
        />
      </div>

      <div className="flex flex-wrap gap-5 items-stretch">
        {equipmentList.map((eq) => (
          <div key={eq.id} className="group flex flex-col items-center gap-1.5">
            <CardRenderer
              world={activeWorld}
              kind="equipment"
              entity={eq}
              size="md"
              onClick={() => setEditingId(eq.id)}
            />
            <div className="text-[10px] text-slate-400">
              {eq.usableAsTcgCard ? 'TCG Attach Card' : ''}{eq.usableAsTcgCard && eq.usableInEcosystem ? ' • ' : ''}{eq.usableInEcosystem ? 'Ecosystem Gear' : ''}
            </div>
          </div>
        ))}

        <button
          type="button"
          onClick={handleCreate}
          className="w-56 min-h-[320px] rounded-xl border-2 border-dashed border-slate-700 hover:border-amber-400 bg-slate-900/40 hover:bg-slate-900/80 flex flex-col items-center justify-center gap-2 text-slate-400 hover:text-amber-300 transition"
        >
          <Plus size={28} />
          <span className="text-xs font-bold">New Equipment</span>
        </button>
      </div>

      {current && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-40">
          <div className="w-full max-w-5xl max-h-[92vh] overflow-y-auto rounded-2xl bg-[#131826] border border-slate-700 p-5 md:p-6 shadow-2xl">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3 mb-5">
              <h3 className="text-lg font-bold text-slate-100">Edit Equipment: {current.name}</h3>
              <div className="flex gap-2">
                {current.usableAsTcgCard && (
                  <button
                    type="button"
                    onClick={() => {
                      addDirectToCollection('equipment', current.id, settings.variations[0]?.id ?? 'var_std', 1);
                      setToast(`Added "${current.name}" Equipment Card to Collection!`);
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
                  title="Duplicate equipment"
                >
                  <Copy size={13} /> Duplicate
                </button>
                <button
                  type="button"
                  onClick={() => {
                    deleteEquipment(current.id);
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
                    <label className="text-xs text-slate-400 block mb-1">Equipment Name</label>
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
                    <label className="text-xs text-slate-400 block mb-1">Slot</label>
                    <select
                      value={current.slotId}
                      onChange={(e) => patch({ slotId: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs"
                    >
                      {settings.equipmentSlots.map((sl) => (
                        <option key={sl.id} value={sl.id}>{sl.name}</option>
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
                    accentColor={settings.rarities.find((r) => r.id === current.rarityId)?.color ?? '#f59e0b'}
                  />

                  <div className="rounded-lg bg-slate-950/70 border border-slate-800 p-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div className="flex items-center gap-3">
                      <label className="inline-flex items-center gap-1.5 text-slate-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={
                            current.showTypeIcon ??
                            settings.cardAppearance?.cardTypeIcons?.equipment?.visible ??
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
                    {(current.showTypeIcon ?? settings.cardAppearance?.cardTypeIcons?.equipment?.visible ?? true) && (
                      <IconRefPicker
                        worldId={activeWorld.id}
                        label=""
                        value={current.typeIconOverride ?? settings.cardAppearance?.cardTypeIcons?.equipment?.icon}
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
                      Equippable by Characters in Living Ecosystem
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
                    title={`Stat Bonuses (${settings.stats.length}) & TCG Play Costs`}
                    subtitle="Configure stat boosts granted to equipped hosts and play costs"
                  >
                {t.stats && (
                  <div className="p-3 rounded-lg bg-slate-950/60 border border-slate-800 space-y-2">
                    <div className="text-xs font-semibold text-amber-300">Stat Bonuses ({settings.stats.length})</div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 max-h-48 overflow-y-auto pr-1">
                      {settings.stats.map((st) => (
                        <label key={st.id} className="flex items-center justify-between gap-2 text-xs bg-slate-900 p-2 rounded">
                          <span style={{ color: st.color }} className="inline-flex items-center gap-1 truncate">
                            {st.icon && <IconDisplay icon={st.icon} size={10} color={st.color} />}
                            {st.shortLabel}
                          </span>
                          <input
                            type="number"
                            value={current.statBonuses[st.id] ?? 0}
                            onChange={(e) =>
                              patch({
                                statBonuses: { ...current.statBonuses, [st.id]: Number(e.target.value) || 0 },
                              })
                            }
                            className="w-14 px-1.5 py-0.5 rounded bg-slate-950 border border-slate-700 text-xs"
                          />
                        </label>
                      ))}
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
                    subtitle="Define On Equip and ongoing combat abilities for this Equipment"
                  >
                    <AbilityBuilder
                      world={activeWorld}
                      abilities={current.abilities}
                      onChange={(abilities) => patch({ abilities })}
                      context="equipment"
                    />
                  </CollapsibleSection>
                )}
              </div>

              <div className="lg:w-76 shrink-0 flex flex-col items-center">
                <CardRenderer world={activeWorld} kind="equipment" entity={current} size="lg" />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
