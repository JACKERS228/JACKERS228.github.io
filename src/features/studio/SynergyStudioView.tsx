import React, { useEffect, useState } from 'react';
import { Copy, Plus, Save, Sparkles, Trash2, Trophy } from 'lucide-react';
import { AbilityBuilder } from '../../components/cards/AbilityBuilder';
import { CollapsibleSection } from '../../components/common/CollapsibleSection';
import { IconRefPicker } from '../../components/media/MediaPicker';
import { useGameStore } from '../../store/useGameStore';
import type { CardKind, SynergyCardRequirement, SynergyDef, WorldData } from '../../types';
import { deepClone, makeId } from '../../utils/id';

function createBlankSynergy(world: WorldData): SynergyDef {
  const defaultReqs: SynergyCardRequirement[] = world.studio.cards
    .slice(0, 2)
    .map((c) => ({ cardKind: 'character', entityId: c.id, minCount: 1 }));
  return {
    id: makeId('syn'),
    name: 'New Synergy',
    description: 'Triggers a powerful combo when all required cards assemble together.',
    color: '#f59e0b',
    requiredCards: defaultReqs,
    matchZone: 'board',
    triggerMode: 'automatic',
    triggerOncePerMatch: true,
    autoWin: false,
    abilities: [],
    visualEffect: {
      color: '#f59e0b',
      secondaryColor: '#38bdf8',
      label: 'SYNERGY ACTIVATED!',
    },
    createdAt: Date.now(),
  };
}

export const SynergyStudioView: React.FC = () => {
  const { activeWorld, upsertSynergy, deleteSynergy } = useGameStore();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draft, setDraft] = useState<SynergyDef | null>(null);
  const [savedMsg, setSavedMsg] = useState('');
  const [addKind, setAddKind] = useState<CardKind>('character');
  const [addEntityId, setAddEntityId] = useState<string>('');

  const synergies = activeWorld?.studio.synergies ?? [];

  useEffect(() => {
    if (!activeWorld) return;
    if (selectedId) {
      const found = synergies.find((s) => s.id === selectedId);
      if (found) {
        setDraft(deepClone(found));
        return;
      }
    }
    if (synergies.length > 0 && !draft) {
      setSelectedId(synergies[0].id);
      setDraft(deepClone(synergies[0]));
    } else if (synergies.length === 0 && !draft) {
      setDraft(createBlankSynergy(activeWorld));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeWorld?.id, selectedId]);

  if (!activeWorld || !draft) return null;

  const entityOptionsByKind = (kind: CardKind) => {
    if (kind === 'character') return activeWorld.studio.cards.map((c) => ({ id: c.id, name: c.name }));
    if (kind === 'pet') return activeWorld.studio.pets.map((p) => ({ id: p.id, name: p.name }));
    if (kind === 'instant') return (activeWorld.studio.instants ?? []).map((i) => ({ id: i.id, name: i.name }));
    return activeWorld.studio.equipment.map((e) => ({ id: e.id, name: e.name }));
  };

  const getEntityName = (kind: CardKind, id: string) =>
    entityOptionsByKind(kind).find((o) => o.id === id)?.name ?? id;

  const currentOptions = entityOptionsByKind(addKind);
  const effectiveEntityId =
    currentOptions.some((o) => o.id === addEntityId) ? addEntityId : currentOptions[0]?.id ?? '';

  const handleSave = () => {
    upsertSynergy(draft);
    setSelectedId(draft.id);
    setSavedMsg('Saved Synergy!');
    setTimeout(() => setSavedMsg(''), 1800);
  };

  const handleDuplicate = (source: SynergyDef) => {
    const copy: SynergyDef = {
      ...deepClone(source),
      id: makeId('syn'),
      name: `${source.name} (Copy)`,
      createdAt: Date.now(),
    };
    upsertSynergy(copy);
    setSelectedId(copy.id);
    setDraft(deepClone(copy));
    setSavedMsg(`Duplicated "${source.name}"!`);
    setTimeout(() => setSavedMsg(''), 1800);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-100 flex items-center gap-2">
            <Sparkles className="text-amber-400" size={20} /> Synergies Studio
          </h2>
          <p className="text-xs text-slate-400">
            Define card group synergies that trigger dramatic effects—or even an Exodia-style instant victory—when specific cards assemble in TCG Mode.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            const fresh = createBlankSynergy(activeWorld);
            setSelectedId(null);
            setDraft(fresh);
          }}
          className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold inline-flex items-center gap-1.5"
        >
          <Plus size={14} /> New Synergy
        </button>
      </div>

      <div className="grid xl:grid-cols-12 gap-5 items-start">
        {/* Synergy Roster */}
        <div className="xl:col-span-4 space-y-2 max-h-[75vh] overflow-y-auto pr-1">
          {synergies.length === 0 && (
            <div className="p-4 rounded-xl border border-dashed border-slate-700 text-xs text-slate-400 text-center">
              No Synergies defined yet. Create combos like Exodia or dual-champion ultimates!
            </div>
          )}
          {synergies.map((syn) => {
            const active = draft.id === syn.id;
            return (
              <div
                key={syn.id}
                className={`p-3 rounded-xl border transition flex items-center justify-between gap-2 ${
                  active
                    ? 'bg-slate-800/90 border-amber-400'
                    : 'bg-slate-900/60 border-slate-800 hover:border-slate-700'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    setSelectedId(syn.id);
                    setDraft(deepClone(syn));
                  }}
                  className="flex-1 text-left min-w-0"
                >
                  <div className="flex items-center gap-1.5">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: syn.color }}
                    />
                    <span className="text-xs font-bold text-slate-100 truncate">{syn.name}</span>
                    {syn.autoWin && (
                      <span className="px-1.5 py-0.2 rounded bg-amber-500/20 text-amber-300 text-[9px] font-black uppercase">
                        Auto-Win
                      </span>
                    )}
                  </div>
                  <div className="text-[10px] text-slate-400 mt-0.5">
                    {syn.requiredCards.length} required card(s) • {syn.matchZone.replace(/_/g, ' ')} • {syn.triggerMode}
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => handleDuplicate(syn)}
                  className="p-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300"
                  title="Duplicate Synergy"
                >
                  <Copy size={13} />
                </button>
              </div>
            );
          })}
        </div>

        {/* Synergy Editor */}
        <div className="xl:col-span-8 rounded-xl bg-[#131826] border border-slate-800 p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
            <h3 className="text-sm font-bold text-slate-100">Synergy Designer</h3>
            <div className="flex items-center gap-2">
              {savedMsg && <span className="text-xs text-emerald-400 font-semibold">{savedMsg}</span>}
              <button
                type="button"
                onClick={() => handleDuplicate(draft)}
                className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs inline-flex items-center gap-1"
              >
                <Copy size={13} /> Duplicate
              </button>
              <button
                type="button"
                onClick={handleSave}
                className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold inline-flex items-center gap-1"
              >
                <Save size={13} /> Save
              </button>
              {synergies.some((s) => s.id === draft.id) && (
                <button
                  type="button"
                  onClick={() => {
                    deleteSynergy(draft.id);
                    const next = synergies.find((s) => s.id !== draft.id);
                    setSelectedId(next?.id ?? null);
                    setDraft(next ? deepClone(next) : createBlankSynergy(activeWorld));
                  }}
                  className="p-1.5 rounded-lg bg-rose-950/60 hover:bg-rose-900/70 text-rose-300 border border-rose-500/30"
                >
                  <Trash2 size={14} />
                </button>
              )}
            </div>
          </div>

          <div className="grid sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="text-[11px] text-slate-400 block mb-1">Synergy Name</label>
              <input
                type="text"
                value={draft.name}
                onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                className="w-full px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-sm font-semibold text-slate-100"
              />
            </div>
            <div>
              <label className="text-[11px] text-slate-400 block mb-1">Accent Color</label>
              <input
                type="color"
                value={draft.color}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    color: e.target.value,
                    visualEffect: { ...(draft.visualEffect ?? { color: e.target.value }), color: e.target.value },
                  })
                }
                className="w-full h-9 rounded-lg bg-slate-950 border border-slate-700 cursor-pointer"
              />
            </div>
          </div>

          <div>
            <label className="text-[11px] text-slate-400 block mb-1">Description</label>
            <textarea
              rows={2}
              value={draft.description}
              onChange={(e) => setDraft({ ...draft, description: e.target.value })}
              className="w-full px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-200"
            />
          </div>

          <div className="grid sm:grid-cols-3 gap-3">
            <div>
              <label className="text-[11px] text-slate-400 block mb-1">Required Card Zone</label>
              <select
                value={draft.matchZone}
                onChange={(e) =>
                  setDraft({ ...draft, matchZone: e.target.value as SynergyDef['matchZone'] })
                }
                className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs"
              >
                <option value="board">In Play (Board &amp; Equipped Gear)</option>
                <option value="hand">In Hand (e.g. Exodia pieces)</option>
                <option value="board_or_hand">Board or Hand Combined</option>
              </select>
            </div>
            <div>
              <label className="text-[11px] text-slate-400 block mb-1">Trigger Mode</label>
              <select
                value={draft.triggerMode}
                onChange={(e) =>
                  setDraft({ ...draft, triggerMode: e.target.value as SynergyDef['triggerMode'] })
                }
                className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs"
              >
                <option value="automatic">Automatic (Fires Immediately)</option>
                <option value="activated">Activated (Player Clicks Trigger)</option>
              </select>
            </div>
            <div className="flex flex-col justify-center gap-1.5 pt-3">
              <label className="flex items-center gap-2 text-xs text-amber-200 font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(draft.autoWin)}
                  onChange={(e) => setDraft({ ...draft, autoWin: e.target.checked })}
                />
                <Trophy size={13} className="text-amber-400" /> Instant Match Victory (Auto-Win)
              </label>
              <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.triggerOncePerMatch !== false}
                  onChange={(e) => setDraft({ ...draft, triggerOncePerMatch: e.target.checked })}
                />
                Trigger Once Per Match
              </label>
            </div>
          </div>

          {/* Required Card Group */}
          <CollapsibleSection
            title={`Assigned Card Group (${draft.requiredCards.length})`}
            subtitle="Choose which cards must be present to complete this synergy"
          >
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={addKind}
                onChange={(e) => setAddKind(e.target.value as CardKind)}
                className="px-2.5 py-1.5 rounded bg-slate-900 border border-slate-700 text-xs"
              >
                <option value="character">Character</option>
                <option value="pet">Companion</option>
                <option value="equipment">Equipment</option>
                <option value="instant">Instant</option>
              </select>
              <select
                value={effectiveEntityId}
                onChange={(e) => setAddEntityId(e.target.value)}
                className="flex-1 min-w-[160px] px-2.5 py-1.5 rounded bg-slate-900 border border-slate-700 text-xs"
              >
                {currentOptions.map((o) => (
                  <option key={o.id} value={o.id}>{o.name}</option>
                ))}
              </select>
              <button
                type="button"
                disabled={!effectiveEntityId}
                onClick={() => {
                  if (!effectiveEntityId) return;
                  const existingIdx = draft.requiredCards.findIndex(
                    (r) => r.cardKind === addKind && r.entityId === effectiveEntityId
                  );
                  if (existingIdx >= 0) {
                    const next = [...draft.requiredCards];
                    next[existingIdx] = {
                      ...next[existingIdx],
                      minCount: (next[existingIdx].minCount ?? 1) + 1,
                    };
                    setDraft({ ...draft, requiredCards: next });
                  } else {
                    setDraft({
                      ...draft,
                      requiredCards: [
                        ...draft.requiredCards,
                        { cardKind: addKind, entityId: effectiveEntityId, minCount: 1 },
                      ],
                    });
                  }
                }}
                className="px-3 py-1.5 rounded bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-200 text-xs font-semibold"
              >
                + Add Card
              </button>
            </div>

            <div className="space-y-1.5">
              {draft.requiredCards.length === 0 && (
                <div className="text-xs text-slate-500 italic">No required cards assigned yet.</div>
              )}
              {draft.requiredCards.map((req, idx) => (
                <div
                  key={`${req.cardKind}:${req.entityId}:${idx}`}
                  className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="px-1.5 py-0.5 rounded bg-slate-800 text-[10px] uppercase font-bold text-slate-300">
                      {req.cardKind === 'pet' ? 'Companion' : req.cardKind}
                    </span>
                    <span className="font-semibold text-slate-100 truncate">
                      {getEntityName(req.cardKind, req.entityId)}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <label className="text-[11px] text-slate-400 flex items-center gap-1">
                      Qty
                      <input
                        type="number"
                        min={1}
                        max={5}
                        value={req.minCount ?? 1}
                        onChange={(e) => {
                          const next = [...draft.requiredCards];
                          next[idx] = { ...req, minCount: Math.max(1, Number(e.target.value) || 1) };
                          setDraft({ ...draft, requiredCards: next });
                        }}
                        className="w-12 px-1.5 py-0.5 rounded bg-slate-950 border border-slate-700 text-xs text-center"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        setDraft({
                          ...draft,
                          requiredCards: draft.requiredCards.filter((_, i) => i !== idx),
                        })
                      }
                      className="text-rose-400 hover:text-rose-300"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </CollapsibleSection>

          {/* Synergy Abilities */}
          <CollapsibleSection
            title={`Synergy Triggered Abilities (${draft.abilities.length})`}
            subtitle="Effects executed immediately when this synergy triggers"
          >
            <AbilityBuilder
              world={activeWorld}
              abilities={draft.abilities}
              onChange={(abilities) => setDraft({ ...draft, abilities })}
              context="synergy"
            />
          </CollapsibleSection>

          {/* Visual Effect Banner */}
          <CollapsibleSection
            title="Visual Burst Effect & Icon"
            subtitle="Customize the dramatic visual burst displayed in TCG battles when triggered"
          >
            <div className="grid sm:grid-cols-3 gap-3">
              <div>
                <label className="text-[11px] text-slate-400 block mb-1">Burst Banner Label</label>
                <input
                  type="text"
                  value={draft.visualEffect?.label ?? 'SYNERGY ACTIVATED!'}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      visualEffect: {
                        color: draft.visualEffect?.color ?? draft.color,
                        secondaryColor: draft.visualEffect?.secondaryColor ?? '#38bdf8',
                        label: e.target.value,
                      },
                    })
                  }
                  className="w-full px-2.5 py-1.5 rounded bg-slate-950 border border-slate-700 text-xs"
                />
              </div>
              <div>
                <label className="text-[11px] text-slate-400 block mb-1">Primary Glow</label>
                <input
                  type="color"
                  value={draft.visualEffect?.color ?? draft.color}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      visualEffect: {
                        ...(draft.visualEffect ?? { color: e.target.value }),
                        color: e.target.value,
                      },
                    })
                  }
                  className="w-full h-8 rounded bg-transparent cursor-pointer"
                />
              </div>
              <div>
                <label className="text-[11px] text-slate-400 block mb-1">Secondary Glow</label>
                <input
                  type="color"
                  value={draft.visualEffect?.secondaryColor ?? '#38bdf8'}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      visualEffect: {
                        color: draft.visualEffect?.color ?? draft.color,
                        secondaryColor: e.target.value,
                        label: draft.visualEffect?.label,
                      },
                    })
                  }
                  className="w-full h-8 rounded bg-transparent cursor-pointer"
                />
              </div>
            </div>
            <IconRefPicker
              worldId={activeWorld.id}
              label="Synergy Emblem Icon"
              value={draft.icon}
              color={draft.color}
              onChange={(icon) => setDraft({ ...draft, icon })}
            />
          </CollapsibleSection>
        </div>
      </div>
    </div>
  );
};
