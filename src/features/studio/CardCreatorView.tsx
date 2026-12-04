import React, { useState } from 'react';
import { AlertTriangle, BookPlus, CheckCircle2, Copy, GitBranch, Plus, Scale, Search, Sparkles, Trash2, UserPlus, X } from 'lucide-react';
import { AbilityBuilder } from '../../components/cards/AbilityBuilder';
import { CardRenderer } from '../../components/cards/CardRenderer';
import { CollapsibleSection } from '../../components/common/CollapsibleSection';
import { InfoTooltip } from '../../components/common/InfoTooltip';
import { BattlerSpriteDisplay } from '../../components/combat/BattlerSpriteDisplay';
import { IconRefPicker, ImageRefPicker } from '../../components/media/MediaPicker';
import { IconDisplay } from '../../components/media/MediaDisplay';
import { analyzeCardBalance } from '../../engine/balanceEngine';
import { useGameStore } from '../../store/useGameStore';
import type { BattlerIdleAnimation, CardKind, CharacterCard } from '../../types';
import { deepClone, makeId } from '../../utils/id';

export const CardCreatorView: React.FC = () => {
  const {
    activeWorld,
    upsertCard,
    deleteCard,
    addDirectToCollection,
    addCharacterToEcosystem,
    updateSettings,
    setSubTab,
  } = useGameStore();

  const [editingId, setEditingId] = useState<string | null>(null);
  const [previewVarId, setPreviewVarId] = useState<string>('');
  const [search, setSearch] = useState('');
  const [setFilter, setSetFilter] = useState('all');
  const [rarityFilter, setRarityFilter] = useState('all');
  const [toast, setToast] = useState<string | null>(null);
  const [showBalanceModal, setShowBalanceModal] = useState(false);
  const [balanceKindFilter, setBalanceKindFilter] = useState<'all' | CardKind>('all');

  if (!activeWorld) return null;
  const { settings, studio } = activeWorld;
  const t = settings.featureToggles;
  const balanceReport = analyzeCardBalance(activeWorld);

  const cards = studio.cards.filter((c) => {
    if (search && !c.name.toLowerCase().includes(search.toLowerCase()) && !c.subtitle.toLowerCase().includes(search.toLowerCase())) {
      return false;
    }
    if (setFilter !== 'all' && (c.setId ?? '') !== setFilter) return false;
    if (rarityFilter !== 'all' && c.rarityId !== rarityFilter) return false;
    return true;
  });

  const current = editingId ? studio.cards.find((c) => c.id === editingId) : undefined;
  const activePreviewVar = previewVarId || settings.variations[0]?.id || 'var_std';

  const allResources = Array.from(
    new Map(activeWorld.tcg.rulesets.flatMap((r) => r.resources).map((r) => [r.id, r])).values()
  );

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2200);
  };

  const handleCreateCard = () => {
    const defaultStats: Record<string, number> = {};
    for (const s of settings.stats) defaultStats[s.id] = s.defaultValue;
    const created: CharacterCard = {
      id: makeId('card'),
      name: 'New Character',
      subtitle: 'Custom Hero',
      lore: 'A newly forged card in your universe.',
      rarityId: settings.rarities[0]?.id ?? '',
      setId: settings.sets[0]?.id,
      elementId: settings.elements[0]?.id,
      classId: settings.classes[0]?.id,
      raceId: settings.races[0]?.id,
      traitIds: [],
      stats: defaultStats,
      playCosts: allResources[0] ? { [allResources[0].id]: 2 } : {},
      variationArtOverrides: {},
      evolutionStage: 1,
      abilities: [],
      tags: ['core'],
      createdAt: Date.now(),
    };
    upsertCard(created);
    setEditingId(created.id);
  };

  const handleDuplicateCard = (source: CharacterCard) => {
    const copy: CharacterCard = {
      ...deepClone(source),
      id: makeId('card'),
      name: `${source.name} (Copy)`,
      createdAt: Date.now(),
    };
    upsertCard(copy);
    setEditingId(copy.id);
    showToast(`Duplicated "${source.name}"!`);
  };

  const patch = (partial: Partial<CharacterCard>) => {
    if (!current) return;
    upsertCard({ ...current, ...partial });
  };

  const evolvesInto = current ? studio.cards.filter((c) => c.evolvesFromId === current.id) : [];

  return (
    <div className="space-y-5">
      {/* Gallery Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-100 flex items-center gap-2">
            Cards ({studio.cards.length})
            <InfoTooltip text="Click any card to customize artwork, stats, abilities, evolutions, sets, and 2D battler sprites." />
          </h2>
          <p className="text-xs text-slate-400">
            Browse your card roster and click any card to edit art, stats, abilities, and evolutions.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            title="Analyze card stat budgets and detect statistical outliers across your card pool"
            onClick={() => setShowBalanceModal(true)}
            className={`px-3.5 py-2 rounded-lg border text-xs font-bold inline-flex items-center gap-1.5 ${
              balanceReport.overpoweredCount > 0
                ? 'bg-rose-500/20 hover:bg-rose-500/30 border-rose-400/50 text-rose-200'
                : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-emerald-300'
            }`}
          >
            <Scale size={14} /> Balance Check
            {balanceReport.overpoweredCount > 0 && (
              <span className="px-1.5 py-0.2 rounded-full bg-rose-500 text-white text-[10px] font-black">
                {balanceReport.overpoweredCount} Alert{balanceReport.overpoweredCount === 1 ? '' : 's'}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={handleCreateCard}
            className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-xs font-extrabold text-slate-950 inline-flex items-center gap-1.5 shadow-lg"
          >
            <Plus size={15} /> New Card
          </button>
        </div>
      </div>

      {toast && (
        <div className="px-3 py-2 rounded-lg bg-emerald-500/20 border border-emerald-500/40 text-xs text-emerald-200">
          {toast}
        </div>
      )}

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center gap-2.5 bg-[#131826] border border-slate-800 p-3 rounded-xl">
        <div className="relative flex-1 min-w-[180px]">
          <Search size={13} className="absolute left-2.5 top-2.5 text-slate-500" />
          <input
            type="text"
            placeholder="Search cards by name or title..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs"
          />
        </div>

        {t.sets && (
          <select
            value={setFilter}
            onChange={(e) => setSetFilter(e.target.value)}
            className="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs"
          >
            <option value="all">All Sets / Series</option>
            {settings.sets.map((s) => (
              <option key={s.id} value={s.id}>{s.name} ({s.code})</option>
            ))}
          </select>
        )}

        {t.rarities && (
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

      {/* Visual Card Gallery */}
      <div className="flex flex-wrap gap-5 items-stretch">
        {cards.map((card) => (
          <div key={card.id} className="group relative flex flex-col items-center">
            <CardRenderer
              world={activeWorld}
              kind="character"
              entity={card}
              variationId={settings.variations[0]?.id}
              size="md"
              onClick={() => setEditingId(card.id)}
            />
            <div className="mt-1.5 opacity-0 group-hover:opacity-100 transition text-[11px] text-amber-300 font-semibold pointer-events-none">
              Click to Customize
            </div>
          </div>
        ))}

        {/* Quick Create Card Tile */}
        <button
          type="button"
          onClick={handleCreateCard}
          className="w-56 min-h-[320px] rounded-xl border-2 border-dashed border-slate-700 hover:border-amber-400 bg-slate-900/40 hover:bg-slate-900/80 flex flex-col items-center justify-center gap-2 text-slate-400 hover:text-amber-300 transition"
        >
          <Plus size={28} />
          <span className="text-xs font-bold">New Character Card</span>
        </button>
      </div>

      {/* Click-to-Customize Modal */}
      {current && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-40">
          <div className="w-full max-w-6xl max-h-[92vh] overflow-y-auto rounded-2xl bg-[#131826] border border-slate-700 p-5 md:p-6 shadow-2xl">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3 mb-5">
              <div>
                <h3 className="text-lg font-bold text-slate-100">Edit Card: {current.name}</h3>
                <p className="text-xs text-slate-400">Changes save automatically.</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    addDirectToCollection('character', current.id, activePreviewVar, 1);
                    showToast(`Added "${current.name}" to Player Collection!`);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-sky-600/25 hover:bg-sky-600/35 border border-sky-500/40 text-xs font-semibold text-sky-200 inline-flex items-center gap-1.5"
                >
                  <BookPlus size={13} /> + Collection
                </button>
                <button
                  type="button"
                  onClick={() => {
                    addCharacterToEcosystem(
                      {
                        id: makeId('eco'),
                        cardId: current.id,
                        alive: true,
                        level: 1,
                        xp: 0,
                        age: 20,
                        statusTag: 'alive',
                        bio: current.lore,
                        titles: [],
                        parentIds: [],
                        childIds: [],
                        spouseIds: [],
                        ownedPets: [],
                        ownedEquipment: [],
                        record: { wins: 0, losses: 0, tournamentsWon: 0, bossesSlain: 0 },
                        createdAt: Date.now(),
                      },
                      `${current.name} entered the Living Ecosystem.`
                    );
                    showToast(`Spawned "${current.name}" in Living Ecosystem!`);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600/25 hover:bg-emerald-600/35 border border-emerald-500/40 text-xs font-semibold text-emerald-200 inline-flex items-center gap-1.5"
                >
                  <UserPlus size={13} /> + Ecosystem
                </button>
                <button
                  type="button"
                  onClick={() => handleDuplicateCard(current)}
                  className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-semibold text-slate-200 inline-flex items-center gap-1.5"
                  title="Duplicate this card"
                >
                  <Copy size={13} /> Duplicate
                </button>
                <button
                  type="button"
                  onClick={() => {
                    deleteCard(current.id);
                    setEditingId(null);
                  }}
                  className="p-1.5 rounded-lg bg-rose-950/60 hover:bg-rose-900/60 border border-rose-800/60 text-rose-300"
                  title="Delete card"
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
              {/* Form */}
              <div className="flex-1 min-w-0 space-y-5">
                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs text-slate-300 block mb-1">Card Name</label>
                    <input
                      type="text"
                      value={current.name}
                      onChange={(e) => patch({ name: e.target.value })}
                      className="w-full px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-sm"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-slate-300 block mb-1">Title / Subtitle</label>
                    <input
                      type="text"
                      value={current.subtitle}
                      onChange={(e) => patch({ subtitle: e.target.value })}
                      className="w-full px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-sm"
                    />
                  </div>
                </div>

                <CollapsibleSection
                  title="Artwork, Type Icon & Lore"
                  subtitle="Customize card illustration, header type icon, flavor text, and pool tags"
                >
                  <ImageRefPicker
                    worldId={activeWorld.id}
                    value={current.image}
                    onChange={(image) => patch({ image })}
                    previewName={current.name}
                    accentColor={settings.rarities.find((r) => r.id === current.rarityId)?.color ?? '#38bdf8'}
                  />

                  <div className="rounded-lg bg-slate-950/70 border border-slate-800 p-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div className="flex items-center gap-3">
                      <label className="inline-flex items-center gap-1.5 text-slate-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={
                            current.showTypeIcon ??
                            settings.cardAppearance?.cardTypeIcons?.character?.visible ??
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
                    {(current.showTypeIcon ?? settings.cardAppearance?.cardTypeIcons?.character?.visible ?? true) && (
                      <IconRefPicker
                        worldId={activeWorld.id}
                        label=""
                        value={current.typeIconOverride ?? settings.cardAppearance?.cardTypeIcons?.character?.icon}
                        onChange={(typeIconOverride) => patch({ typeIconOverride })}
                      />
                    )}
                  </div>

                  <div>
                    <label className="text-xs text-slate-300 block mb-1">Lore / Flavor Text</label>
                    <textarea
                      rows={2}
                      value={current.lore}
                      onChange={(e) => patch({ lore: e.target.value })}
                      className="w-full px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs"
                    />
                  </div>
                </CollapsibleSection>

                {/* Taxonomies, Set & Traits */}
                <CollapsibleSection
                  title="Identity, Set & Personality Traits"
                  subtitle="Assign rarity, set, element, class, race, and traits"
                >
                <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3">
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

                  {t.elements && (
                    <div>
                      <label className="text-xs text-slate-400 block mb-1">Element</label>
                      <select
                        value={current.elementId ?? ''}
                        onChange={(e) => patch({ elementId: e.target.value || undefined })}
                        className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs"
                      >
                        <option value="">None</option>
                        {settings.elements.map((el) => (
                          <option key={el.id} value={el.id}>{el.name}</option>
                        ))}
                      </select>
                    </div>
                  )}

                  {t.classes && (
                    <div>
                      <label className="text-xs text-slate-400 block mb-1">Class</label>
                      <select
                        value={current.classId ?? ''}
                        onChange={(e) => patch({ classId: e.target.value || undefined })}
                        className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs"
                      >
                        <option value="">None</option>
                        {settings.classes.map((c) => (
                          <option key={c.id} value={c.id}>{c.name}</option>
                        ))}
                      </select>
                    </div>
                  )}

                  {t.races && (
                    <div>
                      <label className="text-xs text-slate-400 block mb-1">Race</label>
                      <select
                        value={current.raceId ?? ''}
                        onChange={(e) => patch({ raceId: e.target.value || undefined })}
                        className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs"
                      >
                        <option value="">None</option>
                        {settings.races.map((r) => (
                          <option key={r.id} value={r.id}>{r.name}</option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>

                {/* Traits */}
                {t.personalityTraits && (
                  <div className="space-y-1.5">
                    <label className="text-xs text-slate-400 block">Personality Traits</label>
                    <div className="flex flex-wrap gap-1.5">
                      {settings.traits.map((tr) => {
                        const selected = current.traitIds.includes(tr.id);
                        return (
                          <button
                            key={tr.id}
                            type="button"
                            onClick={() =>
                              patch({
                                traitIds: selected
                                  ? current.traitIds.filter((id) => id !== tr.id)
                                  : [...current.traitIds, tr.id],
                              })
                            }
                            className={`px-2.5 py-1 rounded-full text-xs border transition ${
                              selected
                                ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                                : 'bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-600'
                            }`}
                          >
                            {tr.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
                </CollapsibleSection>

                {/* Stats & Play Costs */}
                {(t.stats || allResources.length > 0) && (
                <CollapsibleSection
                  title={`Stats (${settings.stats.length}) & TCG Play Costs`}
                  subtitle="Configure combat stats and resource play costs"
                >
                {t.stats && (
                  <div className="space-y-2">
                    <label className="text-xs font-semibold text-slate-300 block">
                      Stats ({settings.stats.length})
                    </label>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 max-h-56 overflow-y-auto pr-1">
                      {settings.stats.map((st) => (
                        <div key={st.id} className="p-2 rounded-lg bg-slate-950/80 border border-slate-800">
                          <div className="flex items-center justify-between text-[11px] mb-1 gap-1">
                            <span style={{ color: st.color }} className="font-bold inline-flex items-center gap-1 truncate">
                              {st.icon && <IconDisplay icon={st.icon} size={10} color={st.color} />}
                              {st.name}
                            </span>
                            <span className="text-slate-500 shrink-0">{st.shortLabel}</span>
                          </div>
                          <input
                            type="number"
                            min={st.min}
                            max={st.max}
                            value={current.stats[st.id] ?? st.defaultValue}
                            onChange={(e) =>
                              patch({
                                stats: { ...current.stats, [st.id]: Number(e.target.value) || 0 },
                              })
                            }
                            className="w-full px-2 py-1 rounded bg-slate-900 border border-slate-700 text-xs font-bold text-slate-100"
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Play Costs */}
                {allResources.length > 0 && (
                  <div className="flex flex-wrap gap-2.5 items-center">
                    <span className="text-xs font-semibold text-slate-300">TCG Play Costs:</span>
                    {allResources.map((res) => (
                      <label
                        key={res.id}
                        className="flex items-center gap-2 px-2.5 py-1 rounded-lg bg-slate-950/80 border border-slate-800 text-xs"
                      >
                        <span style={{ color: res.color }} className="font-semibold">{res.name}</span>
                        <input
                          type="number"
                          min={0}
                          value={current.playCosts[res.id] ?? 0}
                          onChange={(e) =>
                            patch({
                              playCosts: { ...current.playCosts, [res.id]: Math.max(0, Number(e.target.value) || 0) },
                            })
                          }
                          className="w-14 px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 text-xs"
                        />
                      </label>
                    ))}
                  </div>
                )}
                </CollapsibleSection>
                )}

                {/* Evolutions */}
                {t.evolutions && (
                  <CollapsibleSection
                    title="Evolution & Upgrade Chain"
                    icon={<GitBranch size={14} className="text-amber-300" />}
                    subtitle="Link base stages and evolved upgrades"
                  >
                    <div className="grid sm:grid-cols-3 gap-2.5">
                      <div>
                        <label className="text-[11px] text-slate-400 block mb-1">Evolves From</label>
                        <select
                          value={current.evolvesFromId ?? ''}
                          onChange={(e) => patch({ evolvesFromId: e.target.value || undefined })}
                          className="w-full px-2 py-1 rounded bg-slate-900 border border-slate-700 text-xs"
                        >
                          <option value="">Base Stage (None)</option>
                          {studio.cards
                            .filter((c) => c.id !== current.id)
                            .map((c) => (
                              <option key={c.id} value={c.id}>{c.name}</option>
                            ))}
                        </select>
                      </div>
                      <div>
                        <label className="text-[11px] text-slate-400 block mb-1">Stage</label>
                        <input
                          type="number"
                          min={1}
                          value={current.evolutionStage}
                          onChange={(e) => patch({ evolutionStage: Math.max(1, Number(e.target.value) || 1) })}
                          className="w-full px-2 py-1 rounded bg-slate-900 border border-slate-700 text-xs"
                        />
                      </div>
                      <div>
                        <label className="text-[11px] text-slate-400 block mb-1">Requirement Note</label>
                        <input
                          type="text"
                          value={current.evolutionRequirement ?? ''}
                          onChange={(e) => patch({ evolutionRequirement: e.target.value })}
                          className="w-full px-2 py-1 rounded bg-slate-900 border border-slate-700 text-xs"
                        />
                      </div>
                    </div>
                    {(current.evolvesFromId || evolvesInto.length > 0) && (
                      <div className="text-[11px] text-slate-300 flex flex-wrap items-center gap-2 pt-1">
                        {current.evolvesFromId && (
                          <button
                            type="button"
                            onClick={() => setEditingId(current.evolvesFromId!)}
                            className="px-2 py-0.5 rounded bg-slate-900 border border-slate-700 hover:border-amber-400"
                          >
                            From: {studio.cards.find((c) => c.id === current.evolvesFromId)?.name ?? 'Unknown'}
                          </button>
                        )}
                        <span className="text-amber-300 font-semibold">&rarr; {current.name} (Stage {current.evolutionStage})</span>
                        {evolvesInto.map((next) => (
                          <button
                            key={next.id}
                            type="button"
                            onClick={() => setEditingId(next.id)}
                            className="px-2 py-0.5 rounded bg-amber-500/15 border border-amber-500/40 text-amber-200 hover:bg-amber-500/25"
                          >
                            &rarr; {next.name}
                          </button>
                        ))}
                      </div>
                    )}
                  </CollapsibleSection>
                )}

                {/* Variation Art Overrides */}
                {t.variations && settings.variations.length > 1 && (
                  <CollapsibleSection
                    title="Alternate Art per Variation"
                    subtitle="Assign custom artwork for Foil, Alt Art, and other card variations"
                  >
                    <div className="grid sm:grid-cols-2 gap-3">
                      {settings.variations
                        .filter((v) => v.id !== settings.variations[0]?.id)
                        .map((v) => (
                          <div key={v.id} className="p-2 rounded bg-slate-900/70 border border-slate-800">
                            <ImageRefPicker
                              worldId={activeWorld.id}
                              label={`${v.name} (${v.badgeText}) Art`}
                              value={current.variationArtOverrides[v.id]}
                              onChange={(img) => {
                                const next = { ...current.variationArtOverrides };
                                if (img) next[v.id] = img;
                                else delete next[v.id];
                                patch({ variationArtOverrides: next });
                              }}
                              previewName={current.name}
                              accentColor={v.color}
                            />
                          </div>
                        ))}
                    </div>
                  </CollapsibleSection>
                )}

                {/* 2D Battler & Idle Animation */}
                <CollapsibleSection
                  title="2D Combat Battler & Idle Animation"
                  icon={<Sparkles size={14} className="text-sky-300" />}
                  subtitle="Optional animated sprite shown in battles when 2D Battlers is enabled"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    {!t.battlers2D ? (
                      <button
                        type="button"
                        onClick={() =>
                          updateSettings((s) => ({
                            ...s,
                            featureToggles: { ...s.featureToggles, battlers2D: true },
                          }))
                        }
                        className="px-2.5 py-1 rounded-md bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/40 text-[10px] font-bold text-sky-200"
                      >
                        Enable 2D Battlers in Settings
                      </button>
                    ) : (
                      <span className="px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-500/40 text-[10px] font-bold text-emerald-300">
                        2D Battlers Active
                      </span>
                    )}
                  </div>

                  <p className="text-[11px] text-slate-400">
                    Replaces the boxed card portrait with a live animated sprite standing above unit stats in TCG Battle Arena &amp; Ecosystem fights.
                  </p>

                  <div className="grid md:grid-cols-12 gap-3 items-start">
                    <div className="md:col-span-8 space-y-2.5">
                      <ImageRefPicker
                        worldId={activeWorld.id}
                        label="2D Battler Sprite Image (Transparent PNG / WebP / APNG)"
                        value={current.battler2D?.image}
                        onChange={(image) =>
                          patch({
                            battler2D: {
                              idleAnimation: current.battler2D?.idleAnimation ?? 'float',
                              scale: current.battler2D?.scale ?? 1,
                              image,
                            },
                          })
                        }
                        previewName={`${current.name} Battler`}
                      />

                      <div className="grid sm:grid-cols-2 gap-2.5 text-xs">
                        <div>
                          <label className="text-[11px] text-slate-400 block mb-1">Idle Motion</label>
                          <select
                            value={current.battler2D?.idleAnimation ?? 'float'}
                            onChange={(e) =>
                              patch({
                                battler2D: {
                                  ...(current.battler2D ?? { idleAnimation: 'float' }),
                                  idleAnimation: e.target.value as BattlerIdleAnimation,
                                },
                              })
                            }
                            className="w-full px-2.5 py-1.5 rounded bg-slate-900 border border-slate-700 text-xs"
                          >
                            <option value="none">Still (None)</option>
                            <option value="bounce">Light Bounce</option>
                            <option value="float">Gentle Float</option>
                            <option value="sway">Soft Sway</option>
                          </select>
                        </div>

                        <div>
                          <label className="text-[11px] text-slate-400 block mb-1">
                            Sprite Scale ({((current.battler2D?.scale ?? 1) * 100).toFixed(0)}%)
                          </label>
                          <input
                            type="range"
                            min={0.65}
                            max={1.45}
                            step={0.05}
                            value={current.battler2D?.scale ?? 1}
                            onChange={(e) =>
                              patch({
                                battler2D: {
                                  ...(current.battler2D ?? { idleAnimation: 'float' }),
                                  scale: Number(e.target.value) || 1,
                                },
                              })
                            }
                            className="w-full accent-sky-400 mt-1.5"
                          />
                        </div>
                      </div>
                    </div>

                    {/* Live Stage Preview */}
                    <div className="md:col-span-4 rounded-xl bg-gradient-to-b from-slate-900/90 to-slate-950 border border-slate-800 p-3 flex flex-col items-center justify-end min-h-[168px]">
                      <div className="text-[9px] uppercase tracking-widest text-slate-500 mb-2">Battle Stage Preview</div>
                      <BattlerSpriteDisplay
                        config={current.battler2D ?? { idleAnimation: 'float', image: current.image }}
                        name={current.name}
                        heightClass="h-24"
                      />
                      <div className="w-full mt-2 pt-1.5 border-t border-slate-800 flex justify-between text-[10px] font-bold">
                        <span className="text-emerald-400">HP {current.stats[settings.stats[0]?.id ?? 'stat_hp'] ?? 20}</span>
                        <span className="text-rose-400">ATK {current.stats[settings.stats[1]?.id ?? 'stat_atk'] ?? 5}</span>
                      </div>
                    </div>
                  </div>
                </CollapsibleSection>

                <CollapsibleSection
                  title="Pool Tags"
                  subtitle="Comma-separated booster pack pool tags"
                >
                  <input
                    type="text"
                    value={current.tags.join(', ')}
                    onChange={(e) =>
                      patch({
                        tags: e.target.value.split(',').map((s) => s.trim()).filter(Boolean),
                      })
                    }
                    className="w-full px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs"
                  />
                </CollapsibleSection>

                {t.abilities && (
                  <CollapsibleSection
                    title={`Custom Abilities (${current.abilities.length})`}
                    subtitle="Define triggers, effects, visual FX, and display styling"
                  >
                    <AbilityBuilder
                      world={activeWorld}
                      abilities={current.abilities}
                      onChange={(abilities) => patch({ abilities })}
                      context="character"
                    />
                  </CollapsibleSection>
                )}
              </div>

              {/* Sticky Preview */}
              <div className="lg:w-76 shrink-0 flex flex-col items-center gap-3">
                {t.variations && (
                  <select
                    value={activePreviewVar}
                    onChange={(e) => setPreviewVarId(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs"
                  >
                    {settings.variations.map((v) => (
                      <option key={v.id} value={v.id}>Preview: {v.name}</option>
                    ))}
                  </select>
                )}
                <CardRenderer
                  world={activeWorld}
                  kind="character"
                  entity={current}
                  variationId={activePreviewVar}
                  size="lg"
                />
                {(() => {
                  const rep = balanceReport.cards.find((c) => c.cardId === current.id);
                  if (!rep) return null;
                  return (
                    <div
                      className={`w-full rounded-xl border p-3 text-xs space-y-1.5 ${
                        rep.status === 'overpowered'
                          ? 'bg-rose-950/40 border-rose-500/50 text-rose-200'
                          : rep.status === 'strong'
                            ? 'bg-amber-950/35 border-amber-500/40 text-amber-200'
                            : rep.status === 'underpowered'
                              ? 'bg-sky-950/35 border-sky-500/40 text-sky-200'
                              : 'bg-emerald-950/30 border-emerald-500/35 text-emerald-200'
                      }`}
                    >
                      <div className="flex items-center justify-between font-bold">
                        <span className="inline-flex items-center gap-1 uppercase text-[10px]">
                          <Scale size={12} /> Balance: {rep.status}
                        </span>
                        <span>Power {rep.powerScore} (Avg {balanceReport.rosterMean})</span>
                      </div>
                      {rep.warnings.length > 0 && (
                        <ul className="space-y-0.5 text-[11px] list-disc pl-4">
                          {rep.warnings.map((w, wi) => (
                            <li key={wi}>{w}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                  );
                })()}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Balance Checker Modal */}
      {showBalanceModal && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="w-full max-w-4xl max-h-[88vh] flex flex-col rounded-2xl bg-[#131826] border border-slate-700 p-5 md:p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <h3 className="text-lg font-bold text-slate-100 flex items-center gap-2">
                  <Scale size={18} className="text-amber-400" /> Roster Balance &amp; Meta Analyzer
                </h3>
                <p className="text-xs text-slate-400">
                  Compares stats, play costs, rarities, and ability impact to highlight meta-breaking outlier cards.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowBalanceModal(false)}
                className="p-1.5 rounded bg-slate-800 text-slate-300"
              >
                <X size={16} />
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-slate-950 border border-slate-800">
                <div className="text-slate-400 text-[10px]">Roster Avg Power</div>
                <div className="text-lg font-black text-slate-100">{balanceReport.rosterMean}</div>
              </div>
              <div className="p-3 rounded-xl bg-rose-950/30 border border-rose-500/35">
                <div className="text-rose-300 text-[10px]">Overpowered Alerts</div>
                <div className="text-lg font-black text-rose-200">{balanceReport.overpoweredCount}</div>
              </div>
              <div className="p-3 rounded-xl bg-amber-950/30 border border-amber-500/35">
                <div className="text-amber-300 text-[10px]">Strong / Chase Watch</div>
                <div className="text-lg font-black text-amber-200">{balanceReport.strongCount}</div>
              </div>
              <div className="p-3 rounded-xl bg-emerald-950/30 border border-emerald-500/35">
                <div className="text-emerald-300 text-[10px]">Balanced Cards</div>
                <div className="text-lg font-black text-emerald-200">
                  {balanceReport.cards.filter((c) => c.status === 'balanced').length}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              {(['all', 'character', 'pet', 'equipment', 'instant'] as const).map((kf) => (
                <button
                  key={kf}
                  type="button"
                  onClick={() => setBalanceKindFilter(kf)}
                  className={`px-2.5 py-1 rounded-lg border font-semibold ${
                    balanceKindFilter === kf
                      ? 'bg-amber-500 text-slate-950 border-amber-400'
                      : 'bg-slate-900 text-slate-300 border-slate-700 hover:bg-slate-800'
                  }`}
                >
                  {kf === 'all'
                    ? `All (${balanceReport.cards.length})`
                    : kf === 'character'
                      ? `Characters (${balanceReport.cards.filter((c) => c.cardKind === 'character').length})`
                      : kf === 'pet'
                        ? `Companions (${balanceReport.cards.filter((c) => c.cardKind === 'pet').length})`
                        : kf === 'instant'
                          ? `Instants (${balanceReport.cards.filter((c) => c.cardKind === 'instant').length})`
                          : `Equipment (${balanceReport.cards.filter((c) => c.cardKind === 'equipment').length})`}
                </button>
              ))}
            </div>

            <div className="flex-1 overflow-y-auto space-y-2 pr-1 text-xs">
              {balanceReport.cards.filter((c) => balanceKindFilter === 'all' || c.cardKind === balanceKindFilter).length === 0 ? (
                <div className="py-10 text-center text-slate-500">
                  Create Character Cards, Companions, or Equipment in Studio to inspect roster balance.
                </div>
              ) : (
                balanceReport.cards
                  .filter((c) => balanceKindFilter === 'all' || c.cardKind === balanceKindFilter)
                  .map((rep) => (
                  <div
                    key={`${rep.cardKind}:${rep.cardId}`}
                    className={`rounded-xl border p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                      rep.status === 'overpowered'
                        ? 'bg-rose-950/25 border-rose-500/45'
                        : rep.status === 'strong'
                          ? 'bg-amber-950/20 border-amber-500/35'
                          : 'bg-slate-950/75 border-slate-800'
                    }`}
                  >
                    <div className="space-y-1 flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-slate-100">{rep.cardName}</span>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-800 text-slate-200 border border-slate-700 uppercase">
                          {rep.cardKind === 'pet' ? 'Companion' : rep.cardKind}
                        </span>
                        <span
                          className="px-2 py-0.5 rounded-full text-[10px] font-bold border border-white/15"
                          style={{ backgroundColor: `${rep.rarityColor}28`, color: rep.rarityColor }}
                        >
                          {rep.rarityName}
                        </span>
                        {rep.isSelfSacrifice && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-500/20 text-purple-200 border border-purple-400/40">
                            Self-Sacrifice (OP Exempt)
                          </span>
                        )}
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase inline-flex items-center gap-1 ${
                            rep.status === 'overpowered'
                              ? 'bg-rose-500 text-white'
                              : rep.status === 'strong'
                                ? 'bg-amber-500/25 text-amber-200 border border-amber-400/50'
                                : rep.status === 'underpowered'
                                  ? 'bg-sky-500/20 text-sky-200 border border-sky-400/40'
                                  : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                          }`}
                        >
                          {rep.status === 'overpowered' || rep.status === 'strong' ? (
                            <AlertTriangle size={10} />
                          ) : (
                            <CheckCircle2 size={10} />
                          )}
                          {rep.status}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-400">
                        Power: <strong className="text-slate-200">{rep.powerScore}</strong> • Total Cost:{' '}
                        <strong className="text-slate-200">{rep.costTotal}</strong> • Efficiency:{' '}
                        <strong className="text-slate-200">{rep.efficiencyScore}/cost</strong> • Ratio vs Roster:{' '}
                        <strong className="text-slate-200">{rep.ratioToRoster}×</strong>
                      </div>
                      {rep.warnings.length > 0 && (
                        <ul className="text-[11px] text-amber-200/95 list-disc pl-4 space-y-0.5 pt-0.5">
                          {rep.warnings.map((w, wi) => (
                            <li key={wi}>{w}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setShowBalanceModal(false);
                        if (rep.cardKind === 'character') {
                          setEditingId(rep.cardId);
                        } else if (rep.cardKind === 'pet') {
                          setSubTab('pets');
                        } else if (rep.cardKind === 'instant') {
                          setSubTab('instants');
                        } else {
                          setSubTab('equipment');
                        }
                      }}
                      className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold shrink-0"
                    >
                      {rep.cardKind === 'character'
                        ? 'Tune Card'
                        : rep.cardKind === 'pet'
                          ? 'Open Companions'
                          : rep.cardKind === 'instant'
                            ? 'Open Instants'
                            : 'Open Equipment'}
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
