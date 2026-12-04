import React, { useEffect, useState } from 'react';
import { Copy, EyeOff, Plus, Save, Trash2, Zap } from 'lucide-react';
import { AbilityBuilder } from '../../components/cards/AbilityBuilder';
import { CardRenderer } from '../../components/cards/CardRenderer';
import { CollapsibleSection } from '../../components/common/CollapsibleSection';
import { IconRefPicker, ImageRefPicker } from '../../components/media/MediaPicker';
import { useGameStore } from '../../store/useGameStore';
import type { InstantDef, InstantMode, InstantTrapTrigger, WorldData } from '../../types';
import { deepClone, makeId } from '../../utils/id';

const TRAP_TRIGGERS: Array<{ value: InstantTrapTrigger; label: string }> = [
  { value: 'turn_delay', label: 'After Turn Limit (Countdown Delay)' },
  { value: 'opponent_attack', label: 'When Opponent Declares an Attack' },
  { value: 'opponent_play_card', label: 'When Opponent Plays a Card' },
  { value: 'friendly_unit_damaged', label: 'When a Friendly Unit Takes Damage' },
  { value: 'friendly_unit_defeated', label: 'When a Friendly Unit Is Defeated' },
];

function createBlankInstant(world: WorldData): InstantDef {
  return {
    id: makeId('inst'),
    name: 'New Instant',
    subtitle: 'Immediate Spell',
    lore: '',
    rarityId: world.settings.rarities[0]?.id ?? 'rar_common',
    setId: world.settings.sets[0]?.id,
    playCosts: {},
    instantMode: 'immediate',
    trapDelayTurns: 2,
    trapTrigger: 'opponent_attack',
    abilities: [
      {
        id: makeId('ab'),
        name: 'Arcane Pulse',
        description: 'On Play: Deal 4 dmg to Chosen Enemy Unit (1 Target)',
        trigger: 'on_play',
        resourceCosts: {},
        cooldownTurns: 0,
        condition: { kind: 'always', value: '' },
        effects: [{ id: makeId('eff'), type: 'damage', target: 'chosen_enemy', amount: 4 }],
      },
    ],
    tags: [],
    createdAt: Date.now(),
  };
}

export const InstantStudioView: React.FC = () => {
  const { activeWorld, upsertInstant, deleteInstant, addDirectToCollection } = useGameStore();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draft, setDraft] = useState<InstantDef | null>(null);
  const [savedMsg, setSavedMsg] = useState('');

  const instants = activeWorld?.studio.instants ?? [];

  useEffect(() => {
    if (!activeWorld) return;
    if (selectedId) {
      const found = instants.find((i) => i.id === selectedId);
      if (found) {
        setDraft(deepClone(found));
        return;
      }
    }
    if (instants.length > 0 && !draft) {
      setSelectedId(instants[0].id);
      setDraft(deepClone(instants[0]));
    } else if (instants.length === 0 && !draft) {
      setDraft(createBlankInstant(activeWorld));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeWorld?.id, selectedId]);

  if (!activeWorld || !draft) return null;
  const { settings } = activeWorld;
  const allResources = Array.from(
    new Map(activeWorld.tcg.rulesets.flatMap((r) => r.resources).map((r) => [r.id, r])).values()
  );

  const handleSave = () => {
    upsertInstant(draft);
    setSelectedId(draft.id);
    setSavedMsg('Saved Instant!');
    setTimeout(() => setSavedMsg(''), 1800);
  };

  const handleDuplicate = (source: InstantDef) => {
    const copy: InstantDef = {
      ...deepClone(source),
      id: makeId('inst'),
      name: `${source.name} (Copy)`,
      createdAt: Date.now(),
    };
    upsertInstant(copy);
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
            <Zap className="text-sky-400" size={20} /> Instants Studio (Spells &amp; Traps)
          </h2>
          <p className="text-xs text-slate-400">
            Create Immediate spells that resolve and discard right away, or Hidden Trap instants that wait face-down until their turn limit or condition triggers.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            const fresh = createBlankInstant(activeWorld);
            setSelectedId(null);
            setDraft(fresh);
          }}
          className="px-3 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-bold inline-flex items-center gap-1.5"
        >
          <Plus size={14} /> New Instant
        </button>
      </div>

      <div className="grid xl:grid-cols-12 gap-5 items-start">
        {/* Roster List */}
        <div className="xl:col-span-3 space-y-2 max-h-[75vh] overflow-y-auto pr-1">
          {instants.length === 0 && (
            <div className="p-4 rounded-xl border border-dashed border-slate-700 text-xs text-slate-400 text-center">
              No Instants created yet. Click &ldquo;New Instant&rdquo; to forge your first spell or trap.
            </div>
          )}
          {instants.map((inst) => {
            const rar = settings.rarities.find((r) => r.id === inst.rarityId);
            const active = draft.id === inst.id;
            return (
              <div
                key={inst.id}
                className={`p-2.5 rounded-xl border transition flex items-center justify-between gap-2 ${
                  active
                    ? 'bg-slate-800/90 border-sky-400'
                    : 'bg-slate-900/60 border-slate-800 hover:border-slate-700'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    setSelectedId(inst.id);
                    setDraft(deepClone(inst));
                  }}
                  className="flex-1 text-left min-w-0"
                >
                  <div className="text-xs font-bold text-slate-100 truncate">{inst.name}</div>
                  <div className="text-[10px] text-slate-400 flex items-center gap-1.5">
                    <span className={inst.instantMode === 'trap' ? 'text-purple-300' : 'text-sky-300'}>
                      {inst.instantMode === 'trap' ? 'Trap' : 'Immediate'}
                    </span>
                    {rar && <span style={{ color: rar.color }}>• {rar.name}</span>}
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => handleDuplicate(inst)}
                  className="p-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300"
                  title="Duplicate Instant"
                >
                  <Copy size={13} />
                </button>
              </div>
            );
          })}
        </div>

        {/* Editor */}
        <div className="xl:col-span-6 rounded-xl bg-[#131826] border border-slate-800 p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
            <h3 className="text-sm font-bold text-slate-100">Instant Designer</h3>
            <div className="flex items-center gap-2">
              {savedMsg && <span className="text-xs text-emerald-400 font-semibold">{savedMsg}</span>}
              <button
                type="button"
                onClick={() => handleDuplicate(draft)}
                className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs inline-flex items-center gap-1"
                title="Duplicate this Instant"
              >
                <Copy size={13} /> Duplicate
              </button>
              <button
                type="button"
                onClick={handleSave}
                className="px-3 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-bold inline-flex items-center gap-1"
              >
                <Save size={13} /> Save
              </button>
              {instants.some((i) => i.id === draft.id) && (
                <button
                  type="button"
                  onClick={() => {
                    deleteInstant(draft.id);
                    const next = instants.find((i) => i.id !== draft.id);
                    setSelectedId(next?.id ?? null);
                    setDraft(next ? deepClone(next) : createBlankInstant(activeWorld));
                  }}
                  className="p-1.5 rounded-lg bg-rose-950/60 hover:bg-rose-900/70 text-rose-300 border border-rose-500/30"
                  title="Delete Instant"
                >
                  <Trash2 size={14} />
                </button>
              )}
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="text-[11px] text-slate-400 block mb-1">Instant Name</label>
              <input
                type="text"
                value={draft.name}
                onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                className="w-full px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-sm font-semibold text-slate-100"
              />
            </div>
            <div>
              <label className="text-[11px] text-slate-400 block mb-1">Subtitle</label>
              <input
                type="text"
                value={draft.subtitle ?? ''}
                onChange={(e) => setDraft({ ...draft, subtitle: e.target.value })}
                placeholder="e.g. Arcane Spell, Ambush Trap"
                className="w-full px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100"
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="text-[11px] text-slate-400 block mb-1">Execution Mode</label>
              <div className="grid grid-cols-2 gap-1.5">
                {(['immediate', 'trap'] as InstantMode[]).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setDraft({ ...draft, instantMode: mode })}
                    className={`px-2.5 py-2 rounded-lg border text-xs font-semibold flex items-center justify-center gap-1.5 ${
                      draft.instantMode === mode
                        ? mode === 'trap'
                          ? 'bg-purple-500/20 border-purple-400 text-purple-200'
                          : 'bg-sky-500/20 border-sky-400 text-sky-200'
                        : 'bg-slate-950 border-slate-800 text-slate-400'
                    }`}
                  >
                    {mode === 'trap' ? <EyeOff size={13} /> : <Zap size={13} />}
                    {mode === 'trap' ? 'Hidden Trap' : 'Immediate Spell'}
                  </button>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {settings.featureToggles.rarities && (
                <div>
                  <label className="text-[11px] text-slate-400 block mb-1">Rarity</label>
                  <select
                    value={draft.rarityId}
                    onChange={(e) => setDraft({ ...draft, rarityId: e.target.value })}
                    className="w-full px-2 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs"
                  >
                    {settings.rarities.map((r) => (
                      <option key={r.id} value={r.id}>{r.name}</option>
                    ))}
                  </select>
                </div>
              )}
              {settings.featureToggles.sets && (
                <div>
                  <label className="text-[11px] text-slate-400 block mb-1">Set</label>
                  <select
                    value={draft.setId ?? ''}
                    onChange={(e) => setDraft({ ...draft, setId: e.target.value || undefined })}
                    className="w-full px-2 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs"
                  >
                    <option value="">No Set</option>
                    {settings.sets.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.code}{s.year ? ` • ${s.year}` : ''})
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          </div>

          {draft.instantMode === 'trap' && (
            <div className="p-3 rounded-lg bg-purple-950/20 border border-purple-500/30 grid sm:grid-cols-2 gap-3">
              <div>
                <label className="text-[11px] text-purple-200 block mb-1">Trap Trigger Condition</label>
                <select
                  value={draft.trapTrigger ?? 'opponent_attack'}
                  onChange={(e) =>
                    setDraft({ ...draft, trapTrigger: e.target.value as InstantTrapTrigger })
                  }
                  className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-purple-500/40 text-xs text-slate-100"
                >
                  {TRAP_TRIGGERS.map((tt) => (
                    <option key={tt.value} value={tt.value}>{tt.label}</option>
                  ))}
                </select>
              </div>
              {draft.trapTrigger === 'turn_delay' && (
                <div>
                  <label className="text-[11px] text-purple-200 block mb-1">Delay Turn Limit</label>
                  <input
                    type="number"
                    min={1}
                    max={10}
                    value={draft.trapDelayTurns ?? 2}
                    onChange={(e) =>
                      setDraft({ ...draft, trapDelayTurns: Math.max(1, Number(e.target.value) || 1) })
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-purple-500/40 text-xs text-slate-100"
                  />
                </div>
              )}
            </div>
          )}

          {/* Collapsible Options (collapsed by default) */}
          <CollapsibleSection
            title="Artwork, Type Icon & Lore"
            subtitle="Customize instant artwork, flavor text, and pack pool tags"
          >
            <ImageRefPicker
              worldId={activeWorld.id}
              label="Instant Card Artwork"
              value={draft.image}
              onChange={(image) => setDraft({ ...draft, image })}
              previewName={draft.name}
            />
            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-300">
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.showTypeIcon ?? true}
                  onChange={(e) => setDraft({ ...draft, showTypeIcon: e.target.checked })}
                />
                Show Card Type Icon
              </label>
              <div className="flex-1 min-w-[200px]">
                <IconRefPicker
                  worldId={activeWorld.id}
                  label="Custom Type Icon Override"
                  value={draft.typeIconOverride}
                  onChange={(typeIconOverride) => setDraft({ ...draft, typeIconOverride })}
                />
              </div>
            </div>
            <div>
              <label className="text-[11px] text-slate-400 block mb-1">Flavor / Lore Text</label>
              <textarea
                rows={2}
                value={draft.lore}
                onChange={(e) => setDraft({ ...draft, lore: e.target.value })}
                className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-200"
              />
            </div>
            <div>
              <label className="text-[11px] text-slate-400 block mb-1">Tags (comma separated)</label>
              <input
                type="text"
                value={draft.tags.join(', ')}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    tags: e.target.value
                      .split(',')
                      .map((s) => s.trim())
                      .filter(Boolean),
                  })
                }
                placeholder="core, magic, trap"
                className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-200"
              />
            </div>
          </CollapsibleSection>

          <CollapsibleSection
            title="Play Costs (Ruleset Resources)"
            subtitle="Set resource costs to cast or set this Instant from your hand"
          >
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {allResources.map((res) => (
                <label
                  key={res.id}
                  className="p-2 rounded-lg bg-slate-950 border border-slate-800 flex items-center justify-between gap-2 text-xs"
                >
                  <span style={{ color: res.color }} className="font-semibold truncate">{res.name}</span>
                  <input
                    type="number"
                    min={0}
                    value={draft.playCosts[res.id] ?? 0}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        playCosts: { ...draft.playCosts, [res.id]: Math.max(0, Number(e.target.value) || 0) },
                      })
                    }
                    className="w-14 px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-xs text-right"
                  />
                </label>
              ))}
            </div>
          </CollapsibleSection>

          <CollapsibleSection
            title={`Instant Abilities (${draft.abilities.length})`}
            subtitle="Effects triggered immediately on cast or when the hidden trap springs"
          >
            <AbilityBuilder
              world={activeWorld}
              abilities={draft.abilities}
              onChange={(abilities) => setDraft({ ...draft, abilities })}
              context="instant"
            />
          </CollapsibleSection>
        </div>

        {/* Live Card Preview */}
        <div className="xl:col-span-3 flex flex-col items-center gap-3 sticky top-20">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Live Instant Card Preview
          </div>
          <CardRenderer world={activeWorld} kind="instant" entity={draft} size="lg" />
          <button
            type="button"
            onClick={() => {
              upsertInstant(draft);
              addDirectToCollection(
                'instant',
                draft.id,
                settings.variations[0]?.id ?? 'var_std',
                1,
                draft.setId
              );
              setSavedMsg('Saved & added 1 copy to Collection!');
              setTimeout(() => setSavedMsg(''), 2000);
            }}
            className="px-3 py-1.5 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/40 text-emerald-200 text-xs font-semibold"
          >
            + Add 1 Copy to Collection
          </button>
        </div>
      </div>
    </div>
  );
};
