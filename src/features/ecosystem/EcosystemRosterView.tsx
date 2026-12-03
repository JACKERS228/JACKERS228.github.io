import React, { useEffect, useState } from 'react';
import {
  ArrowRightLeft,
  Baby,
  Crown,
  Heart,
  Lock,
  PawPrint,
  Search,
  Shield,
  Skull,
  Sparkles,
  Trash2,
  Unlock,
  UserPlus,
  X,
} from 'lucide-react';
import { CurrencyIcon } from '../../components/common/CurrencyBadge';
import { InfoTooltip } from '../../components/common/InfoTooltip';
import { TaxonomyBadge } from '../../components/common/TaxonomyBadge';
import { ArtworkDisplay } from '../../components/media/MediaDisplay';
import { ImageRefPicker } from '../../components/media/MediaPicker';
import {
  awardCharacterXp,
  blendOffspringDraft,
  getEcosystemCharacterDisplayName,
  getEcosystemStatBreakdown,
  getEffectiveEcosystemStats,
  getXpForNextLevel,
} from '../../engine/ecosystemCombatEngine';
import { getActiveProfile } from '../../engine/profileEconomy';
import { useGameStore } from '../../store/useGameStore';
import type { CharacterCard, CharacterStatusTag, EcosystemCharacter } from '../../types';
import { makeId } from '../../utils/id';

export const EcosystemRosterView: React.FC = () => {
  const {
    activeWorld,
    addCharacterToEcosystem,
    upsertEcosystemCharacter,
    deleteEcosystemCharacter,
    upsertRelationship,
    deleteRelationship,
    upsertCard,
    updateEcosystem,
    unlockNextChampionSlot,
    designateChampion,
    removeChampion,
  } = useGameStore();

  const [editingId, setEditingId] = useState<string | null>(null);
  const [modalTab, setModalTab] = useState<'profile' | 'relations' | 'gear'>('profile');
  const [search, setSearch] = useState('');
  const [importModal, setImportModal] = useState(false);
  const [offspringModal, setOffspringModal] = useState(false);
  const [deathModal, setDeathModal] = useState(false);

  // Relationship form
  const [relTargetId, setRelTargetId] = useState('');
  const [relTypeId, setRelTypeId] = useState('');
  const [relNote, setRelNote] = useState('');

  // Pet & Equipment forms
  const [petDefToAdd, setPetDefToAdd] = useState('');
  const [petNickname, setPetNickname] = useState('');
  const [eqDefToAdd, setEqDefToAdd] = useState('');
  const [transferTargetByEqId, setTransferTargetByEqId] = useState<Record<string, string>>({});
  const [titleInput, setTitleInput] = useState('');
  const [manualXpGrant, setManualXpGrant] = useState(100);
  const [championMsg, setChampionMsg] = useState<string | null>(null);

  // Offspring form
  const [parentBId, setParentBId] = useState('');
  const [childName, setChildName] = useState('');
  const [childAge, setChildAge] = useState(0);
  const [childBaseCardId, setChildBaseCardId] = useState('');
  const [childRaceId, setChildRaceId] = useState('');
  const [childElementId, setChildElementId] = useState('');
  const [childClassId, setChildClassId] = useState('');
  const [childBio, setChildBio] = useState('');
  const [childStats, setChildStats] = useState<Record<string, number>>({});
  const [alsoCreateStudioCard, setAlsoCreateStudioCard] = useState(true);

  // Death form
  const [causeOfDeath, setCauseOfDeath] = useState('');
  const [executionerName, setExecutionerName] = useState('');

  useEffect(() => {
    if (!activeWorld) return;
    if (!relTypeId && activeWorld.settings.relationshipTypes.length > 0) {
      setRelTypeId(activeWorld.settings.relationshipTypes[0].id);
    }
    if (!petDefToAdd && activeWorld.studio.pets.length > 0) {
      setPetDefToAdd(activeWorld.studio.pets[0].id);
    }
    if (!eqDefToAdd && activeWorld.studio.equipment.length > 0) {
      setEqDefToAdd(activeWorld.studio.equipment[0].id);
    }
  }, [activeWorld, relTypeId, petDefToAdd, eqDefToAdd]);

  if (!activeWorld) return null;
  const { ecosystem, studio, settings } = activeWorld;
  const t = settings.featureToggles;

  const current = editingId ? ecosystem.characters.find((c) => c.id === editingId) : undefined;
  const baseCard = current ? studio.cards.find((c) => c.id === current.cardId) : undefined;
  const effectiveStats = current ? getEffectiveEcosystemStats(current, activeWorld) : {};

  const filteredChars = ecosystem.characters.filter((ch) =>
    getEcosystemCharacterDisplayName(ch, activeWorld).toLowerCase().includes(search.toLowerCase())
  );

  const patchChar = (partial: Partial<EcosystemCharacter>) => {
    if (!current) return;
    upsertEcosystemCharacter({ ...current, ...partial });
  };

  const openOffspringModal = () => {
    if (!current) return;
    const spouseId = current.spouseIds[0] ?? '';
    setParentBId(spouseId);
    const parentB = ecosystem.characters.find((c) => c.id === spouseId);
    const draft = blendOffspringDraft(current, parentB, activeWorld);
    setChildName(draft.suggestedName);
    setChildAge(0);
    setChildBaseCardId(draft.baseCardId);
    setChildRaceId(draft.raceId ?? '');
    setChildElementId(draft.elementId ?? '');
    setChildClassId(draft.classId ?? '');
    setChildStats(draft.stats);
    setChildBio(
      `Born to ${getEcosystemCharacterDisplayName(current, activeWorld)}${
        parentB ? ` and ${getEcosystemCharacterDisplayName(parentB, activeWorld)}` : ''
      }.`
    );
    setOffspringModal(true);
  };

  const applyBlendFromParents = () => {
    if (!current) return;
    const parentB = ecosystem.characters.find((c) => c.id === parentBId);
    const draft = blendOffspringDraft(current, parentB, activeWorld);
    setChildName(draft.suggestedName);
    setChildBaseCardId(draft.baseCardId);
    setChildRaceId(draft.raceId ?? '');
    setChildElementId(draft.elementId ?? '');
    setChildClassId(draft.classId ?? '');
    setChildStats(draft.stats);
  };

  const handleConfirmOffspring = () => {
    if (!current) return;
    let cardIdToUse = childBaseCardId || current.cardId;
    if (alsoCreateStudioCard) {
      const parentCard = studio.cards.find((c) => c.id === cardIdToUse);
      const newCard: CharacterCard = {
        id: makeId('card'),
        name: childName.trim() || 'New Scion',
        subtitle: 'Lineage Heir',
        lore: childBio,
        rarityId: parentCard?.rarityId ?? settings.rarities[0]?.id ?? 'rar_common',
        setId: parentCard?.setId,
        elementId: childElementId || undefined,
        classId: childClassId || undefined,
        raceId: childRaceId || undefined,
        traitIds: parentCard?.traitIds.slice(0, 2) ?? [],
        stats: childStats,
        playCosts: parentCard?.playCosts ?? {},
        variationArtOverrides: {},
        evolutionStage: 1,
        abilities: [],
        tags: ['lineage'],
        createdAt: Date.now(),
      };
      upsertCard(newCard);
      cardIdToUse = newCard.id;
    }

    const parentIds = [current.id, ...(parentBId && parentBId !== current.id ? [parentBId] : [])];
    const child: EcosystemCharacter = {
      id: makeId('eco'),
      cardId: cardIdToUse,
      customNameOverride: childName.trim() || 'New Scion',
      alive: true,
      level: 1,
      xp: 0,
      age: childAge,
      statusTag: 'alive',
      bio: childBio,
      titles: [],
      parentIds,
      childIds: [],
      spouseIds: [],
      factionId: current.factionId,
      ownedPets: [],
      ownedEquipment: [],
      record: { wins: 0, losses: 0, tournamentsWon: 0, bossesSlain: 0 },
      createdAt: Date.now(),
    };

    updateEcosystem((eco) => ({
      ...eco,
      characters: [
        ...eco.characters.map((c) =>
          parentIds.includes(c.id) ? { ...c, childIds: [...c.childIds, child.id] } : c
        ),
        child,
      ],
      chronicle: [
        {
          id: makeId('chr'),
          eraLabel: eco.currentEraLabel,
          category: 'birth',
          text: `${child.customNameOverride} was born to ${parentIds
            .map((pid) => {
              const p = eco.characters.find((x) => x.id === pid);
              return p ? getEcosystemCharacterDisplayName(p, activeWorld) : 'Unknown';
            })
            .join(' & ')}.`,
          involvedCharacterIds: [child.id, ...parentIds],
          createdAt: Date.now(),
        },
        ...eco.chronicle,
      ],
    }));

    setOffspringModal(false);
    setEditingId(child.id);
  };

  const handleAddRelationship = () => {
    if (!current || !relTargetId || relTargetId === current.id || !relTypeId) return;
    const relType = settings.relationshipTypes.find((r) => r.id === relTypeId);
    const target = ecosystem.characters.find((c) => c.id === relTargetId);
    if (!target) return;

    const myName = getEcosystemCharacterDisplayName(current, activeWorld);
    const targetName = getEcosystemCharacterDisplayName(target, activeWorld);

    upsertRelationship(
      {
        id: makeId('rel'),
        charAId: current.id,
        charBId: target.id,
        typeId: relTypeId,
        notes: relNote,
      },
      `${myName} and ${targetName} became ${relType?.name ?? 'connected'}.`
    );

    if (relType?.isMarriage) {
      updateEcosystem((eco) => ({
        ...eco,
        characters: eco.characters.map((c) => {
          if (c.id === current.id && !c.spouseIds.includes(target.id)) {
            return { ...c, spouseIds: [...c.spouseIds, target.id] };
          }
          if (c.id === target.id && !c.spouseIds.includes(current.id)) {
            return { ...c, spouseIds: [...c.spouseIds, current.id] };
          }
          return c;
        }),
      }));
    }
    setRelNote('');
  };

  const handleMarkFallen = () => {
    if (!current) return;
    const charName = getEcosystemCharacterDisplayName(current, activeWorld);
    updateEcosystem((eco) => ({
      ...eco,
      characters: eco.characters.map((c) => {
        if (c.id === current.id) {
          return {
            ...c,
            alive: false,
            statusTag: 'fallen',
            deathInfo: {
              eraLabel: eco.currentEraLabel,
              causeOfDeath: causeOfDeath.trim() || 'Fell in battle.',
              executionerName: executionerName.trim() || undefined,
            },
          };
        }
        if (current.spouseIds.includes(c.id) && c.alive) {
          return { ...c, statusTag: 'widowed' };
        }
        return c;
      }),
      memorials: [
        ...eco.memorials.filter((m) => m.characterId !== current.id),
        {
          characterId: current.id,
          epitaph: `In memory of ${charName}.`,
          candlesLit: 1,
          resurrectedCount: 0,
        },
      ],
      chronicle: [
        {
          id: makeId('chr'),
          eraLabel: eco.currentEraLabel,
          category: 'death',
          text: `${charName} fell: ${causeOfDeath.trim() || 'Fell in battle.'}`,
          involvedCharacterIds: [current.id],
          createdAt: Date.now(),
        },
        ...eco.chronicle,
      ],
    }));
    setDeathModal(false);
    setCauseOfDeath('');
    setExecutionerName('');
  };

  const charRelationships = current
    ? ecosystem.relationships.filter((r) => r.charAId === current.id || r.charBId === current.id)
    : [];
  const activeProfile = getActiveProfile(activeWorld);
  const champIds = activeProfile.championCharacterIds;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-100 flex items-center gap-2">
            Roster ({ecosystem.characters.length})
            <InfoTooltip text="Click any character card to edit level, XP, traits, lineages, companions, and gear." />
          </h2>
          <p className="text-xs text-slate-400">
            Click a character to inspect or edit stats, level, bonds, companions, and equipment.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setImportModal(true)}
          title="Import any Studio character card as a living fighter"
          className="px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-xs font-extrabold text-slate-950 inline-flex items-center gap-1.5 shadow-lg"
        >
          <UserPlus size={15} /> Add Character
        </button>
      </div>

      {/* 3-Slot Player Champions Bar */}
      <div className="rounded-2xl bg-[#131826] border border-amber-500/35 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-amber-300 flex items-center gap-2">
              <Crown size={15} /> {activeProfile.name}&apos;s Champions ({champIds.length} / {activeProfile.unlockedChampionSlots} Slots)
              <InfoTooltip text="Designate up to 3 living characters as Champions so Life Mode victories grant XP and TCG rewards to your profile." />
            </h3>
            <p className="text-[11px] text-slate-400">
              Champions win currencies, Booster Packs, Box Sets, and Cards for your TCG Profile.
            </p>
          </div>
          {championMsg && (
            <span className="text-xs px-2.5 py-1 rounded bg-rose-950/70 border border-rose-500/40 text-rose-200">
              {championMsg}
            </span>
          )}
        </div>

        <div className="grid md:grid-cols-3 gap-3">
          {[0, 1, 2].map((slotIdx) => {
            const isUnlocked = slotIdx < activeProfile.unlockedChampionSlots;
            const champId = champIds[slotIdx];
            const champChar = champId ? ecosystem.characters.find((c) => c.id === champId && c.alive) : undefined;
            const champCard = champChar ? studio.cards.find((c) => c.id === champChar.cardId) : undefined;

            if (!isUnlocked) {
              const isNextUnlockable = slotIdx === activeProfile.unlockedChampionSlots;
              const costCfg = slotIdx === 1 ? settings.championConfig.slot2Cost : settings.championConfig.slot3Cost;
              const cur = settings.currencies.find((c) => c.id === costCfg.currencyId);
              return (
                <div
                  key={slotIdx}
                  className="rounded-xl bg-slate-950/60 border border-dashed border-slate-700 p-3 flex items-center justify-between gap-2"
                >
                  <div className="space-y-0.5">
                    <div className="text-xs font-bold text-slate-400 flex items-center gap-1.5">
                      <Lock size={12} /> Champion Slot #{slotIdx + 1}
                    </div>
                    <div className="text-[10px] text-slate-500 inline-flex items-center gap-1">
                      Cost:{' '}
                      {settings.featureToggles.sandboxFreeMode ? (
                        'Free (Sandbox)'
                      ) : (
                        <>
                          <CurrencyIcon currency={cur} size={11} />
                          <span style={{ color: cur?.color }}>{costCfg.amount}</span> {cur?.name ?? 'Currency'}
                        </>
                      )}
                    </div>
                  </div>
                  {isNextUnlockable && (
                    <button
                      type="button"
                      onClick={() => {
                        const res = unlockNextChampionSlot();
                        setChampionMsg(res.ok ? null : res.error ?? 'Cannot unlock slot.');
                      }}
                      className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-[11px] font-extrabold inline-flex items-center gap-1"
                    >
                      <Unlock size={11} /> Unlock
                    </button>
                  )}
                </div>
              );
            }

            if (champChar) {
              const chName = getEcosystemCharacterDisplayName(champChar, activeWorld);
              return (
                <div
                  key={slotIdx}
                  onClick={() => setEditingId(champChar.id)}
                  className="rounded-xl bg-gradient-to-r from-amber-500/15 to-slate-900 border border-amber-400/60 p-2.5 flex items-center justify-between gap-2.5 cursor-pointer hover:border-amber-300"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-10 h-10 rounded-lg overflow-hidden border border-amber-400 shrink-0">
                      <ArtworkDisplay
                        image={champChar.customImageOverride ?? champCard?.image}
                        name={chName}
                        accentColor="#fbbf24"
                      />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold text-amber-200 truncate flex items-center gap-1">
                        <Crown size={11} className="shrink-0" /> {chName}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        Lv.{champChar.level ?? 1} • {champChar.record.wins}W / {champChar.record.losses}L
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      removeChampion(champChar.id);
                    }}
                    className="px-2 py-1 rounded bg-slate-800 hover:bg-rose-950 text-[10px] text-slate-300 hover:text-rose-200"
                  >
                    Remove
                  </button>
                </div>
              );
            }

            return (
              <div
                key={slotIdx}
                className="rounded-xl bg-slate-950/70 border border-amber-500/25 p-3 flex flex-col justify-center"
              >
                <div className="text-xs font-bold text-amber-200/80">Champion Slot #{slotIdx + 1} (Open)</div>
                <div className="text-[10px] text-slate-500">Click &ldquo;Make Champion&rdquo; on any living character below.</div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="relative max-w-sm">
        <Search size={13} className="absolute left-2.5 top-2.5 text-slate-500" />
        <input
          type="text"
          placeholder="Search living characters..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-[#131826] border border-slate-800 text-xs"
        />
      </div>

      {/* Visual Showcase Grid of Character Portrait Cards */}
      <div className="flex flex-wrap gap-5 items-stretch">
        {filteredChars.map((ch) => {
          const card = studio.cards.find((c) => c.id === ch.cardId);
          const name = getEcosystemCharacterDisplayName(ch, activeWorld);
          const eff = getEffectiveEcosystemStats(ch, activeWorld);
          const faction = ecosystem.factions.find((f) => f.id === ch.factionId);
          const lv = ch.level ?? 1;
          const xpNeed = getXpForNextLevel(lv, settings.levelingConfig);
          const xpPct = Math.min(100, Math.round(((ch.xp ?? 0) / xpNeed) * 100));

          return (
            <div
              key={ch.id}
              onClick={() => {
                setEditingId(ch.id);
                setModalTab('profile');
              }}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => e.key === 'Enter' && setEditingId(ch.id)}
              className={`w-56 rounded-2xl bg-[#131826] border-2 p-3 flex flex-col justify-between gap-2.5 cursor-pointer card-tilt shadow-xl ${
                !ch.alive ? 'opacity-65 grayscale-[45%]' : ''
              }`}
              style={{ borderColor: faction?.color ?? (ch.alive ? '#10b981' : '#f43f5e') }}
            >
              <div className="flex items-start justify-between gap-1.5">
                <div className="min-w-0">
                  <div className="text-sm font-bold text-slate-100 truncate">{name}</div>
                  <div className="text-[10px] text-slate-400 truncate">
                    {faction ? faction.name : 'Independent'}
                    {t.characterAge && ch.age !== undefined ? ` • Age ${ch.age}` : ''}
                  </div>
                </div>
                {t.ecosystemLevels && (
                  <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/50 text-[10px] font-black text-emerald-200 shrink-0">
                    Lv.{lv}
                  </span>
                )}
              </div>

              <div className="h-36 rounded-xl overflow-hidden bg-slate-950 border border-white/10 relative">
                <ArtworkDisplay
                  image={ch.customImageOverride ?? card?.image}
                  name={name}
                  accentColor={faction?.color ?? '#34d399'}
                />
                <div className="absolute bottom-1.5 left-1.5 right-1.5 flex items-center justify-between gap-1">
                  <span
                    className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase backdrop-blur-md ${
                      ch.alive ? 'bg-emerald-500/80 text-slate-950' : 'bg-rose-600/85 text-white'
                    }`}
                  >
                    {ch.alive ? (ch.statusTag === 'widowed' ? 'Widowed' : 'Alive') : 'Fallen'}
                  </span>
                  <div className="flex gap-1">
                    {ch.ownedPets.length > 0 && (
                      <span className="px-1.5 py-0.5 rounded bg-black/75 text-emerald-300 text-[9px] font-bold inline-flex items-center gap-0.5">
                        <PawPrint size={9} /> {ch.ownedPets.length}
                      </span>
                    )}
                    {ch.ownedEquipment.length > 0 && (
                      <span className="px-1.5 py-0.5 rounded bg-black/75 text-amber-300 text-[9px] font-bold inline-flex items-center gap-0.5">
                        <Shield size={9} /> {ch.ownedEquipment.length}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {t.ecosystemLevels && (
                <div className="space-y-0.5">
                  <div className="flex justify-between text-[9px] text-slate-400">
                    <span>XP</span>
                    <span>{ch.xp ?? 0}/{xpNeed}</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-slate-950 overflow-hidden border border-slate-800">
                    <div className="h-full bg-emerald-400" style={{ width: `${xpPct}%` }} />
                  </div>
                </div>
              )}

              {t.stats && settings.stats.length > 0 && (
                <div
                  className={`${
                    settings.stats.length < 4
                      ? 'flex flex-wrap justify-center gap-1.5'
                      : 'grid grid-cols-4 gap-1'
                  } ${settings.stats.length > 4 ? 'max-h-24 overflow-y-auto pr-0.5' : ''}`}
                >
                  {settings.stats.map((st) => (
                    <div
                      key={st.id}
                      className={`rounded bg-slate-950 p-1 text-center border border-slate-800/80 ${
                        settings.stats.length < 4 ? 'min-w-[44px]' : ''
                      }`}
                    >
                      <div className="text-[8px] font-bold flex items-center justify-center" style={{ color: st.labelColor ?? st.color }}>
                        <TaxonomyBadge
                          icon={st.icon}
                          label={st.shortLabel}
                          iconDisplayMode={st.iconDisplayMode}
                          replaceTextWithIcon={st.replaceTextWithIcon}
                          color={st.color}
                          iconColor={st.iconColor}
                          labelColor={st.labelColor}
                          iconSize={9}
                        />
                      </div>
                      <div className="text-[11px] font-bold text-slate-100">{eff[st.id] ?? 0}</div>
                    </div>
                  ))}
                </div>
              )}

              {ch.alive && (() => {
                const isChamp = champIds.includes(ch.id);
                return (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (isChamp) {
                        removeChampion(ch.id);
                        setChampionMsg(null);
                      } else {
                        const res = designateChampion(ch.id);
                        setChampionMsg(res.ok ? null : res.error ?? 'All Champion slots are occupied.');
                      }
                    }}
                    className={`w-full py-1 rounded-lg text-[10px] font-bold border inline-flex items-center justify-center gap-1 ${
                      isChamp
                        ? 'bg-amber-500 text-slate-950 border-amber-300'
                        : 'bg-slate-900 hover:bg-amber-500/20 text-amber-300 border-amber-500/30'
                    }`}
                  >
                    <Crown size={10} /> {isChamp ? 'Champion (Unset)' : 'Make Champion'}
                  </button>
                );
              })()}
            </div>
          );
        })}
      </div>

      {/* CLICK-TO-CUSTOMIZE CHARACTER MODAL */}
      {current && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-40">
          <div className="w-full max-w-4xl max-h-[92vh] overflow-y-auto rounded-2xl bg-[#131826] border border-slate-700 p-5 md:p-6 space-y-5 shadow-2xl">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-800 pb-4">
              <div className="flex items-center gap-4">
                <div className="w-20 h-20 rounded-xl overflow-hidden border-2 border-emerald-500/60 bg-slate-950 shrink-0">
                  <ArtworkDisplay
                    image={current.customImageOverride ?? baseCard?.image}
                    name={getEcosystemCharacterDisplayName(current, activeWorld)}
                    accentColor="#34d399"
                  />
                </div>
                <div>
                  <h3 className="text-xl font-bold text-slate-100">
                    {getEcosystemCharacterDisplayName(current, activeWorld)}
                  </h3>
                  <div className="text-xs text-slate-400">
                    {t.ecosystemLevels ? `Lv.${current.level ?? 1} • ` : ''}
                    {current.record.wins}W / {current.record.losses}L • Bosses Slain: {current.record.bossesSlain}
                  </div>
                  <div className="flex flex-wrap gap-1.5 mt-1.5">
                    {current.titles.map((title, idx) => (
                      <span
                        key={idx}
                        className="px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-500/40 text-[10px] font-semibold text-amber-200 inline-flex items-center gap-1"
                      >
                        <Crown size={10} /> {title}
                        <button
                          type="button"
                          onClick={() => patchChar({ titles: current.titles.filter((_, i) => i !== idx) })}
                          className="ml-0.5 text-amber-400 hover:text-rose-300"
                        >
                          ×
                        </button>
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                {current.alive && (
                  <button
                    type="button"
                    onClick={() => {
                      if (champIds.includes(current.id)) {
                        removeChampion(current.id);
                      } else {
                        const res = designateChampion(current.id);
                        setChampionMsg(res.ok ? null : res.error ?? 'No free Champion slot.');
                      }
                    }}
                    className={`px-3 py-1.5 rounded-lg border text-xs font-bold inline-flex items-center gap-1.5 ${
                      champIds.includes(current.id)
                        ? 'bg-amber-500 text-slate-950 border-amber-300'
                        : 'bg-amber-500/20 border-amber-500/40 text-amber-200'
                    }`}
                  >
                    <Crown size={14} /> {champIds.includes(current.id) ? 'Active Champion' : 'Designate Champion'}
                  </button>
                )}
                {t.ecosystemLineages && (
                  <button
                    type="button"
                    onClick={openOffspringModal}
                    className="px-3 py-1.5 rounded-lg bg-sky-600/25 border border-sky-500/40 text-xs font-semibold text-sky-200 inline-flex items-center gap-1.5"
                  >
                    <Baby size={14} /> Create Offspring
                  </button>
                )}
                {t.ecosystemPermadeath && current.alive && (
                  <button
                    type="button"
                    onClick={() => setDeathModal(true)}
                    className="px-3 py-1.5 rounded-lg bg-rose-950/70 border border-rose-700/60 text-xs font-semibold text-rose-200 inline-flex items-center gap-1.5"
                  >
                    <Skull size={14} /> Mark Fallen
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    deleteEcosystemCharacter(current.id);
                    setEditingId(null);
                  }}
                  className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-950 text-slate-400 hover:text-rose-300"
                  title="Remove from Ecosystem"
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

            {/* Modal Subtabs */}
            <div className="flex gap-2 border-b border-slate-800 pb-2">
              {[
                { id: 'profile' as const, label: 'Profile, Level & Stats' },
                { id: 'gear' as const, label: `Companions (${current.ownedPets.length}) & Gear (${current.ownedEquipment.length})` },
                { id: 'relations' as const, label: `Relationships (${charRelationships.length})` },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setModalTab(tab.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                    modalTab === tab.id ? 'bg-emerald-500 text-slate-950' : 'bg-slate-900 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {modalTab === 'profile' && (
              <div className="space-y-4">
                <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div>
                    <label className="text-[11px] text-slate-400 block mb-1">Custom Name Override</label>
                    <input
                      type="text"
                      placeholder={baseCard?.name ?? 'Character Name'}
                      value={current.customNameOverride ?? ''}
                      onChange={(e) => patchChar({ customNameOverride: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs"
                    />
                  </div>
                  {t.characterAge && (
                    <div>
                      <label className="text-[11px] text-slate-400 block mb-1">Age (Manual)</label>
                      <input
                        type="number"
                        min={0}
                        value={current.age ?? 20}
                        onChange={(e) => patchChar({ age: Math.max(0, Number(e.target.value) || 0) })}
                        className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs"
                      />
                    </div>
                  )}
                  <div>
                    <label className="text-[11px] text-slate-400 block mb-1">Life Status</label>
                    <select
                      value={current.statusTag}
                      onChange={(e) => {
                        const tag = e.target.value as CharacterStatusTag;
                        patchChar({ statusTag: tag, alive: tag !== 'fallen' });
                      }}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs"
                    >
                      <option value="alive">Alive</option>
                      <option value="widowed">Widowed</option>
                      <option value="retired">Retired</option>
                      <option value="fallen">Fallen</option>
                      <option value="custom">Custom</option>
                    </select>
                  </div>
                  {t.ecosystemFactions && (
                    <div>
                      <label className="text-[11px] text-slate-400 block mb-1">Faction</label>
                      <select
                        value={current.factionId ?? ''}
                        onChange={(e) => {
                          const nextFacId = e.target.value || undefined;
                          updateEcosystem((eco) => ({
                            ...eco,
                            characters: eco.characters.map((c) =>
                              c.id === current.id ? { ...c, factionId: nextFacId } : c
                            ),
                            factions: eco.factions.map((f) => ({
                              ...f,
                              memberCharacterIds:
                                f.id === nextFacId
                                  ? Array.from(new Set([...f.memberCharacterIds, current.id]))
                                  : f.memberCharacterIds.filter((id) => id !== current.id),
                            })),
                          }));
                        }}
                        className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs"
                      >
                        <option value="">Independent</option>
                        {ecosystem.factions.map((f) => (
                          <option key={f.id} value={f.id}>{f.name}</option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>

                {/* Level & XP Controls */}
                {t.ecosystemLevels && (
                  <div className="p-3.5 rounded-xl bg-slate-950/70 border border-emerald-800/50 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-emerald-300">
                        Level {current.level ?? 1} / {settings.levelingConfig.maxLevel} • XP: {current.xp ?? 0} /{' '}
                        {getXpForNextLevel(current.level ?? 1, settings.levelingConfig)}
                      </span>
                      <div className="flex items-center gap-2">
                        <label className="flex items-center gap-1">
                          Set Lv
                          <input
                            type="number"
                            min={1}
                            max={settings.levelingConfig.maxLevel}
                            value={current.level ?? 1}
                            onChange={(e) =>
                              patchChar({
                                level: Math.max(1, Math.min(settings.levelingConfig.maxLevel, Number(e.target.value) || 1)),
                              })
                            }
                            className="w-14 px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700"
                          />
                        </label>
                        <input
                          type="number"
                          min={1}
                          value={manualXpGrant}
                          onChange={(e) => setManualXpGrant(Math.max(1, Number(e.target.value) || 1))}
                          className="w-16 px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const res = awardCharacterXp(current, manualXpGrant, settings.levelingConfig);
                            patchChar({ level: res.nextLevel, xp: res.nextXp });
                          }}
                          className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-semibold"
                        >
                          + Grant XP
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                <div className="grid md:grid-cols-2 gap-4">
                  <ImageRefPicker
                    worldId={activeWorld.id}
                    label="Portrait Override"
                    value={current.customImageOverride}
                    onChange={(customImageOverride) => patchChar({ customImageOverride })}
                    previewName={getEcosystemCharacterDisplayName(current, activeWorld)}
                    accentColor="#34d399"
                  />
                  <div className="space-y-2">
                    <label className="text-[11px] text-slate-400 block">Personal Biography</label>
                    <textarea
                      rows={2}
                      value={current.bio}
                      onChange={(e) => patchChar({ bio: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs"
                    />
                    <div className="flex gap-2">
                      <input
                        type="text"
                        placeholder="Grant custom title..."
                        value={titleInput}
                        onChange={(e) => setTitleInput(e.target.value)}
                        className="flex-1 px-2.5 py-1 rounded bg-slate-950 border border-slate-700 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (!titleInput.trim()) return;
                          patchChar({ titles: [...current.titles, titleInput.trim()] });
                          setTitleInput('');
                        }}
                        className="px-3 py-1 rounded bg-amber-500/20 border border-amber-500/40 text-xs text-amber-200"
                      >
                        + Title
                      </button>
                    </div>
                  </div>
                </div>

                {t.stats && (() => {
                  const breakdown = getEcosystemStatBreakdown(current, activeWorld);
                  return (
                    <div className="rounded-xl bg-slate-950/70 border border-slate-800 p-3.5 space-y-2.5">
                      <div className="text-xs font-bold text-emerald-300">
                        Effective Stats &amp; Source Breakdown (Base + Level + Traits + Faction Role + Companions + Gear + Rewards)
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 max-h-64 overflow-y-auto pr-1">
                        {settings.stats.map((st) => {
                          const statData = breakdown[st.id];
                          const total = effectiveStats[st.id] ?? st.defaultValue;
                          const sources = statData?.sources ?? [];
                          return (
                            <div
                              key={st.id}
                              className="p-2.5 rounded-xl bg-slate-900/90 border border-slate-800 space-y-1.5 text-xs"
                            >
                              <div className="flex items-center justify-between border-b border-slate-800 pb-1">
                                <span style={{ color: st.color }} className="font-bold">
                                  {st.name} ({st.shortLabel})
                                </span>
                                <span className="text-sm font-black text-slate-100">{total}</span>
                              </div>
                              <div className="space-y-0.5 text-[10px]">
                                {sources.map((src, i) => (
                                  <div key={i} className="flex items-center justify-between gap-2">
                                    <span className="text-slate-400 truncate">{src.label}</span>
                                    <span
                                      className={`font-bold shrink-0 ${
                                        src.category === 'base'
                                          ? 'text-slate-200'
                                          : src.delta > 0
                                            ? 'text-emerald-300'
                                            : src.delta < 0
                                              ? 'text-rose-400'
                                              : 'text-slate-400'
                                      }`}
                                    >
                                      {src.category === 'base'
                                        ? src.delta
                                        : src.delta > 0
                                          ? `+${src.delta}`
                                          : src.delta}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })()}
              </div>
            )}

            {modalTab === 'gear' && (
              <div className="grid lg:grid-cols-2 gap-4">
                {t.pets && (
                  <div className="rounded-xl bg-slate-950/60 border border-slate-800 p-4 space-y-3">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-300">
                      <PawPrint size={14} /> Owned Companions ({current.ownedPets.length})
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <select
                        value={petDefToAdd}
                        onChange={(e) => setPetDefToAdd(e.target.value)}
                        className="flex-1 px-2 py-1 rounded bg-slate-900 border border-slate-700 text-xs"
                      >
                        {studio.pets
                          .filter((p) => p.usableInEcosystem)
                          .map((p) => (
                            <option key={p.id} value={p.id}>{p.name}</option>
                          ))}
                      </select>
                      <input
                        type="text"
                        placeholder="Nickname"
                        value={petNickname}
                        onChange={(e) => setPetNickname(e.target.value)}
                        className="w-28 px-2 py-1 rounded bg-slate-900 border border-slate-700 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (!petDefToAdd) return;
                          patchChar({
                            ownedPets: [
                              ...current.ownedPets,
                              {
                                id: makeId('epet'),
                                petDefId: petDefToAdd,
                                nickname: petNickname.trim() || undefined,
                                bondLevel: 1,
                              },
                            ],
                          });
                          setPetNickname('');
                        }}
                        className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white"
                      >
                        Assign
                      </button>
                    </div>

                    <div className="space-y-1.5">
                      {current.ownedPets.map((op) => {
                        const def = studio.pets.find((p) => p.id === op.petDefId);
                        return (
                          <div key={op.id} className="flex items-center justify-between p-2 rounded bg-slate-900 border border-slate-800 text-xs">
                            <div>
                              <div className="font-semibold text-slate-100">
                                {op.nickname ? `${op.nickname} (${def?.name ?? 'Companion'})` : def?.name ?? 'Companion'}
                              </div>
                              <div className="text-[10px] text-slate-400">Bond Lv. {op.bondLevel}</div>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  patchChar({
                                    ownedPets: current.ownedPets.map((p) =>
                                      p.id === op.id ? { ...p, bondLevel: p.bondLevel + 1 } : p
                                    ),
                                  })
                                }
                                className="px-2 py-0.5 rounded bg-slate-800 text-[10px] text-amber-300"
                              >
                                +Bond
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  patchChar({ ownedPets: current.ownedPets.filter((p) => p.id !== op.id) })
                                }
                                className="p-1 text-rose-400"
                              >
                                <Trash2 size={12} />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {t.equipment && (
                  <div className="rounded-xl bg-slate-950/60 border border-slate-800 p-4 space-y-3">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-amber-300">
                      <Shield size={14} /> Equipment &amp; Heirlooms ({current.ownedEquipment.length})
                    </div>
                    <div className="flex gap-2">
                      <select
                        value={eqDefToAdd}
                        onChange={(e) => setEqDefToAdd(e.target.value)}
                        className="flex-1 px-2 py-1 rounded bg-slate-900 border border-slate-700 text-xs"
                      >
                        {studio.equipment
                          .filter((eq) => eq.usableInEcosystem)
                          .map((eq) => (
                            <option key={eq.id} value={eq.id}>{eq.name}</option>
                          ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => {
                          if (!eqDefToAdd) return;
                          const def = studio.equipment.find((e) => e.id === eqDefToAdd);
                          patchChar({
                            ownedEquipment: [
                              ...current.ownedEquipment,
                              {
                                id: makeId('eeq'),
                                equipmentDefId: eqDefToAdd,
                                equippedSlotId: def?.slotId,
                              },
                            ],
                          });
                        }}
                        className="px-2.5 py-1 rounded bg-amber-500 hover:bg-amber-400 text-xs font-bold text-slate-950"
                      >
                        Give &amp; Equip
                      </button>
                    </div>

                    <div className="space-y-1.5">
                      {current.ownedEquipment.map((oe) => {
                        const def = studio.equipment.find((e) => e.id === oe.equipmentDefId);
                        const slotName = settings.equipmentSlots.find((s) => s.id === def?.slotId)?.name ?? 'Gear';
                        const transferId = transferTargetByEqId[oe.id] ?? '';
                        return (
                          <div key={oe.id} className="p-2 rounded bg-slate-900 border border-slate-800 text-xs space-y-1.5">
                            <div className="flex items-center justify-between">
                              <div>
                                <div className="font-semibold text-slate-100">{oe.customName ?? def?.name ?? 'Item'}</div>
                                <div className="text-[10px] text-slate-400">
                                  {slotName} • {oe.equippedSlotId ? 'Equipped' : 'In Inventory'}
                                </div>
                              </div>
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() =>
                                    patchChar({
                                      ownedEquipment: current.ownedEquipment.map((item) =>
                                        item.id === oe.id
                                          ? { ...item, equippedSlotId: item.equippedSlotId ? undefined : def?.slotId }
                                          : item
                                      ),
                                    })
                                  }
                                  className="px-2 py-0.5 rounded bg-slate-800 text-[10px] text-sky-300"
                                >
                                  {oe.equippedSlotId ? 'Unequip' : 'Equip'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    patchChar({
                                      ownedEquipment: current.ownedEquipment.filter((i) => i.id !== oe.id),
                                    })
                                  }
                                  className="p-1 text-rose-400"
                                >
                                  <Trash2 size={12} />
                                </button>
                              </div>
                            </div>

                            <div className="flex items-center gap-1.5">
                              <select
                                value={transferId}
                                onChange={(e) =>
                                  setTransferTargetByEqId({ ...transferTargetByEqId, [oe.id]: e.target.value })
                                }
                                className="flex-1 px-1.5 py-0.5 rounded bg-slate-950 border border-slate-700 text-[10px]"
                              >
                                <option value="">Pass heirloom to...</option>
                                {ecosystem.characters
                                  .filter((c) => c.id !== current.id)
                                  .map((c) => (
                                    <option key={c.id} value={c.id}>
                                      {getEcosystemCharacterDisplayName(c, activeWorld)}
                                    </option>
                                  ))}
                              </select>
                              <button
                                type="button"
                                disabled={!transferId}
                                onClick={() => {
                                  if (!transferId) return;
                                  updateEcosystem((eco) => ({
                                    ...eco,
                                    characters: eco.characters.map((c) => {
                                      if (c.id === current.id) {
                                        return { ...c, ownedEquipment: c.ownedEquipment.filter((i) => i.id !== oe.id) };
                                      }
                                      if (c.id === transferId) {
                                        return {
                                          ...c,
                                          ownedEquipment: [...c.ownedEquipment, { ...oe, inheritedFromCharacterId: current.id }],
                                        };
                                      }
                                      return c;
                                    }),
                                  }));
                                }}
                                className="px-2 py-0.5 rounded bg-purple-600/30 border border-purple-500/40 text-[10px] text-purple-200 inline-flex items-center gap-1 disabled:opacity-40"
                              >
                                <ArrowRightLeft size={10} /> Pass
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}

            {modalTab === 'relations' && (
              <div className="space-y-3">
                <div className="flex flex-wrap gap-2">
                  <select
                    value={relTargetId}
                    onChange={(e) => setRelTargetId(e.target.value)}
                    className="px-2.5 py-1.5 rounded bg-slate-950 border border-slate-700 text-xs"
                  >
                    <option value="">Select Character...</option>
                    {ecosystem.characters
                      .filter((c) => c.id !== current.id)
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          {getEcosystemCharacterDisplayName(c, activeWorld)}
                        </option>
                      ))}
                  </select>
                  <select
                    value={relTypeId}
                    onChange={(e) => setRelTypeId(e.target.value)}
                    className="px-2.5 py-1.5 rounded bg-slate-950 border border-slate-700 text-xs"
                  >
                    {settings.relationshipTypes.map((rt) => (
                      <option key={rt.id} value={rt.id}>{rt.name}</option>
                    ))}
                  </select>
                  <input
                    type="text"
                    placeholder="Note (optional)"
                    value={relNote}
                    onChange={(e) => setRelNote(e.target.value)}
                    className="flex-1 min-w-[140px] px-2.5 py-1.5 rounded bg-slate-950 border border-slate-700 text-xs"
                  />
                  <button
                    type="button"
                    onClick={handleAddRelationship}
                    className="px-3 py-1.5 rounded bg-rose-600 hover:bg-rose-500 text-xs font-semibold text-white inline-flex items-center gap-1"
                  >
                    <Heart size={13} /> Set Relationship
                  </button>
                </div>

                <div className="grid sm:grid-cols-2 gap-2">
                  {charRelationships.map((rel) => {
                    const otherId = rel.charAId === current.id ? rel.charBId : rel.charAId;
                    const other = ecosystem.characters.find((c) => c.id === otherId);
                    const rType = settings.relationshipTypes.find((rt) => rt.id === rel.typeId);
                    return (
                      <div key={rel.id} className="flex items-center justify-between p-2.5 rounded-lg bg-slate-900 border border-slate-800 text-xs">
                        <div>
                          <span
                            className="px-1.5 py-0.5 rounded text-[10px] font-bold mr-2 inline-flex items-center"
                            style={{ backgroundColor: `${rType?.color ?? '#38bdf8'}25`, color: rType?.labelColor ?? rType?.color ?? '#38bdf8' }}
                          >
                            <TaxonomyBadge
                              icon={rType?.icon}
                              label={rType?.name ?? 'Bond'}
                              iconDisplayMode={rType?.iconDisplayMode}
                              replaceTextWithIcon={rType?.replaceTextWithIcon}
                              color={rType?.color ?? '#38bdf8'}
                              iconColor={rType?.iconColor}
                              labelColor={rType?.labelColor}
                              iconSize={10}
                            />
                          </span>
                          <span className="font-semibold text-slate-100">
                            {other ? getEcosystemCharacterDisplayName(other, activeWorld) : 'Unknown'}
                          </span>
                          {rel.notes && <div className="text-[10px] text-slate-400 mt-0.5">{rel.notes}</div>}
                        </div>
                        <button
                          type="button"
                          onClick={() => deleteRelationship(rel.id)}
                          className="p-1 text-slate-500 hover:text-rose-400"
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Import Card Modal */}
      {importModal && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="w-full max-w-lg max-h-[80vh] flex flex-col rounded-xl bg-[#131826] border border-slate-700 p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-100">Spawn Character</h3>
              <button type="button" onClick={() => setImportModal(false)} className="text-xs text-slate-400">Close</button>
            </div>
            <div className="overflow-y-auto space-y-2">
              {studio.cards.map((card) => (
                <div key={card.id} className="flex items-center justify-between p-2.5 rounded-lg bg-slate-900 border border-slate-800 text-xs">
                  <div>
                    <div className="font-semibold text-slate-100">{card.name}</div>
                    <div className="text-[10px] text-slate-400">{card.subtitle}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const spawned: EcosystemCharacter = {
                        id: makeId('eco'),
                        cardId: card.id,
                        alive: true,
                        level: 1,
                        xp: 0,
                        age: 20,
                        statusTag: 'alive',
                        bio: card.lore,
                        titles: [],
                        parentIds: [],
                        childIds: [],
                        spouseIds: [],
                        ownedPets: [],
                        ownedEquipment: [],
                        record: { wins: 0, losses: 0, tournamentsWon: 0, bossesSlain: 0 },
                        createdAt: Date.now(),
                      };
                      addCharacterToEcosystem(spawned, `${card.name} entered the Living Ecosystem.`);
                      setEditingId(spawned.id);
                      setImportModal(false);
                    }}
                    className="px-3 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white"
                  >
                    Spawn
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Create Offspring Modal */}
      {offspringModal && current && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-xl bg-[#131826] border border-slate-700 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-100 flex items-center gap-2">
                <Baby size={18} className="text-sky-400" /> Create Offspring (Full Control)
              </h3>
              <button type="button" onClick={() => setOffspringModal(false)} className="text-xs text-slate-400">Cancel</button>
            </div>

            <div className="grid sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="text-slate-400 block mb-1">Parent A</label>
                <div className="px-3 py-2 rounded bg-slate-900 border border-slate-800 font-semibold">
                  {getEcosystemCharacterDisplayName(current, activeWorld)}
                </div>
              </div>
              <div>
                <label className="text-slate-400 block mb-1">Parent B (Optional)</label>
                <select
                  value={parentBId}
                  onChange={(e) => setParentBId(e.target.value)}
                  className="w-full px-2.5 py-2 rounded bg-slate-950 border border-slate-700"
                >
                  <option value="">Single Parent</option>
                  {ecosystem.characters
                    .filter((c) => c.id !== current.id)
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {getEcosystemCharacterDisplayName(c, activeWorld)}
                      </option>
                    ))}
                </select>
              </div>
            </div>

            <button
              type="button"
              onClick={applyBlendFromParents}
              className="px-3 py-1.5 rounded-lg bg-purple-600/25 border border-purple-500/40 text-xs text-purple-200 inline-flex items-center gap-1.5"
            >
              <Sparkles size={13} /> Blend Stats &amp; Heritage Suggestion from Parents
            </button>

            <div className="grid sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="text-slate-400 block mb-1">Child Name</label>
                <input
                  type="text"
                  value={childName}
                  onChange={(e) => setChildName(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded bg-slate-950 border border-slate-700"
                />
              </div>
              {t.characterAge && (
                <div>
                  <label className="text-slate-400 block mb-1">Starting Age</label>
                  <input
                    type="number"
                    min={0}
                    value={childAge}
                    onChange={(e) => setChildAge(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full px-2.5 py-1.5 rounded bg-slate-950 border border-slate-700"
                  />
                </div>
              )}
            </div>

            <div className="grid grid-cols-3 gap-2 text-xs">
              {t.elements && (
                <select value={childElementId} onChange={(e) => setChildElementId(e.target.value)} className="px-2 py-1.5 rounded bg-slate-950 border border-slate-700">
                  <option value="">Element...</option>
                  {settings.elements.map((el) => <option key={el.id} value={el.id}>{el.name}</option>)}
                </select>
              )}
              {t.classes && (
                <select value={childClassId} onChange={(e) => setChildClassId(e.target.value)} className="px-2 py-1.5 rounded bg-slate-950 border border-slate-700">
                  <option value="">Class...</option>
                  {settings.classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              )}
              {t.races && (
                <select value={childRaceId} onChange={(e) => setChildRaceId(e.target.value)} className="px-2 py-1.5 rounded bg-slate-950 border border-slate-700">
                  <option value="">Race...</option>
                  {settings.races.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
                </select>
              )}
            </div>

            {t.stats && (
              <div className="grid grid-cols-4 gap-2 text-xs max-h-44 overflow-y-auto pr-1">
                {settings.stats.map((st) => (
                  <label key={st.id} className="bg-slate-950 p-2 rounded border border-slate-800">
                    <span style={{ color: st.color }} className="block text-[10px] font-bold">{st.shortLabel}</span>
                    <input
                      type="number"
                      value={childStats[st.id] ?? st.defaultValue}
                      onChange={(e) => setChildStats({ ...childStats, [st.id]: Number(e.target.value) || 0 })}
                      className="w-full bg-transparent font-bold"
                    />
                  </label>
                ))}
              </div>
            )}

            <textarea
              rows={2}
              value={childBio}
              onChange={(e) => setChildBio(e.target.value)}
              placeholder="Biography..."
              className="w-full px-2.5 py-1.5 rounded bg-slate-950 border border-slate-700 text-xs"
            />

            <label className="flex items-center gap-2 text-xs text-slate-300">
              <input
                type="checkbox"
                checked={alsoCreateStudioCard}
                onChange={(e) => setAlsoCreateStudioCard(e.target.checked)}
              />
              Also register this offspring as a new Character Card in Studio
            </label>

            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setOffspringModal(false)} className="px-3 py-1.5 rounded bg-slate-800 text-xs">
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmOffspring}
                className="px-4 py-1.5 rounded bg-sky-600 hover:bg-sky-500 text-xs font-bold text-white"
              >
                Confirm Birth &amp; Link Lineage
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Manual Fall Modal */}
      {deathModal && current && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="w-full max-w-md rounded-xl bg-[#131826] border border-rose-800/60 p-5 space-y-4">
            <h3 className="text-base font-bold text-rose-200 flex items-center gap-2">
              <Skull size={18} /> Memorialize {getEcosystemCharacterDisplayName(current, activeWorld)}
            </h3>
            <div className="space-y-2 text-xs">
              <label className="text-slate-400 block">Cause of Death</label>
              <input
                type="text"
                placeholder="e.g. Fell defending the northern gate"
                value={causeOfDeath}
                onChange={(e) => setCauseOfDeath(e.target.value)}
                className="w-full px-3 py-1.5 rounded bg-slate-950 border border-slate-700"
              />
              <label className="text-slate-400 block">Executioner / Nemesis (Optional)</label>
              <input
                type="text"
                placeholder="e.g. Vaelkor the Ashen"
                value={executionerName}
                onChange={(e) => setExecutionerName(e.target.value)}
                className="w-full px-3 py-1.5 rounded bg-slate-950 border border-slate-700"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setDeathModal(false)} className="px-3 py-1.5 rounded bg-slate-800 text-xs">Cancel</button>
              <button
                type="button"
                onClick={handleMarkFallen}
                className="px-4 py-1.5 rounded bg-rose-600 hover:bg-rose-500 text-xs font-bold text-white"
              >
                Move to Memorial Hall
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
