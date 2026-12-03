import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  ArrowUpCircle,
  Box,
  Coins,
  Flame,
  Gift,
  Heart,
  Layers,
  Package,
  Play,
  RotateCcw,
  Shield,
  Skull,
  Sparkles,
  Swords,
  Trash2,
  Trophy,
  UserPlus,
  Zap,
} from 'lucide-react';
import { CardBackRenderer } from '../../components/cards/CardBackRenderer';
import { CardRenderer } from '../../components/cards/CardRenderer';
import { CurrencyIcon } from '../../components/common/CurrencyBadge';
import { InfoTooltip } from '../../components/common/InfoTooltip';
import { TaxonomyBadge } from '../../components/common/TaxonomyBadge';
import { AbilityFxOverlay } from '../../components/combat/AbilityFxOverlay';
import { BattlerSpriteDisplay } from '../../components/combat/BattlerSpriteDisplay';
import { ArtworkDisplay, IconDisplay } from '../../components/media/MediaDisplay';
import { getUnitEffectiveStat } from '../../engine/abilityEngine';
import { runFullAITurn } from '../../engine/battleAI';
import {
  attackTarget,
  canUnitAttack,
  createMatch,
  endTurn,
  hasAnyAvailableAction,
  isUnitTapped,
  playCardFromHand,
  swapActiveUnit,
  useActivatedAbility,
} from '../../engine/battleEngine';
import { useGameStore } from '../../store/useGameStore';
import type {
  BattleActionAnimEvent,
  BattleCardInstance,
  BattleUnit,
  BattleVisualFxEvent,
  CharacterCard,
  CombatLogEntry,
  CurrencyDef,
  DeckDef,
  EquipmentDef,
  MatchState,
  PetDef,
} from '../../types';
import { makeId } from '../../utils/id';

interface VictoryRewardItem {
  kind: 'currency' | 'pack' | 'box' | 'card';
  label: string;
  currency?: CurrencyDef;
}

export const BattleArenaView: React.FC = () => {
  const { activeWorld, createProfile, grantBattleRewardsToProfile } = useGameStore();
  const [p1ProfileId, setP1ProfileId] = useState('');
  const [p2ProfileId, setP2ProfileId] = useState('');
  const [playerDeckId, setPlayerDeckId] = useState('');
  const [opponentDeckId, setOpponentDeckId] = useState('auto_roster');
  const [rulesetId, setRulesetId] = useState('');
  const [mode, setMode] = useState<'ai' | 'hotseat'>('ai');

  const [match, setMatch] = useState<MatchState | null>(null);
  const [activeMatchP1ProfileId, setActiveMatchP1ProfileId] = useState('');
  const [activeMatchP2ProfileId, setActiveMatchP2ProfileId] = useState('');
  const [victoryRewardItems, setVictoryRewardItems] = useState<VictoryRewardItem[]>([]);
  const rewardClaimedRef = useRef(false);

  const [selectedHandCard, setSelectedHandCard] = useState<BattleCardInstance | null>(null);
  const [selectedAttackerId, setSelectedAttackerId] = useState<string | null>(null);
  const [pendingAbility, setPendingAbility] = useState<{ unitId: string; abilityId: string } | null>(null);
  const [bannerMsg, setBannerMsg] = useState<string | null>(null);
  const [activeFx, setActiveFx] = useState<BattleVisualFxEvent | null>(null);
  const [draggingCardId, setDraggingCardId] = useState<string | null>(null);
  const [dropZoneHover, setDropZoneHover] = useState<string | null>(null);
  const [autoEndTurn, setAutoEndTurn] = useState(true);
  const [enteringUnitIds, setEnteringUnitIds] = useState<string[]>([]);
  const [discardToasts, setDiscardToasts] = useState<BattleActionAnimEvent[]>([]);

  useEffect(() => {
    const events = match?.recentEvents ?? [];
    if (events.length === 0) return;

    const playedIds = events
      .filter((ev) => ev.kind === 'opponent_play' && ev.unitId)
      .map((ev) => ev.unitId!);
    const discards = events.filter((ev) => ev.kind === 'discard');

    const timers: ReturnType<typeof setTimeout>[] = [];
    if (playedIds.length > 0) {
      setEnteringUnitIds(playedIds);
      timers.push(setTimeout(() => setEnteringUnitIds([]), 850));
    }
    if (discards.length > 0) {
      setDiscardToasts(discards);
      timers.push(setTimeout(() => setDiscardToasts([]), 1300));
    }

    return () => {
      timers.forEach((id) => clearTimeout(id));
    };
  }, [match?.recentEvents]);

  useEffect(() => {
    if (!match || !activeWorld || match.winner || !autoEndTurn || pendingAbility) return;
    const isControllableTurn = match.mode === 'hotseat' || match.activeSide === 'player';
    if (!isControllableTurn) return;
    const activeRule =
      activeWorld.tcg.rulesets.find((r) => r.id === match.rulesetId) ??
      activeWorld.tcg.rulesets[0];
    if (!activeRule) return;
    if (hasAnyAvailableAction(match, match.activeSide, activeRule, activeWorld)) return;

    setBannerMsg('No playable cards or valid actions remaining — ending turn...');
    const timer = setTimeout(() => {
      setSelectedHandCard(null);
      setSelectedAttackerId(null);
      setPendingAbility(null);
      setDraggingCardId(null);
      setDropZoneHover(null);
      setBannerMsg(null);
      let next = endTurn(match, activeRule, activeWorld);
      if (match.mode === 'ai' && next.activeSide === 'opponent' && !next.winner) {
        next = runFullAITurn(next, 'opponent', activeRule, activeWorld);
      }
      setMatch(next);
    }, 850);

    return () => clearTimeout(timer);
  }, [match, activeWorld, autoEndTurn, pendingAbility]);

  useEffect(() => {
    if (!activeWorld?.settings.featureToggles.abilityVisualEffects) {
      setActiveFx(null);
      return;
    }
    const latest = match?.recentFx?.[match.recentFx.length - 1];
    if (!latest) return;
    setActiveFx(latest);
    const t = setTimeout(() => setActiveFx(null), 880);
    return () => clearTimeout(t);
  }, [match?.recentFx, activeWorld?.settings.featureToggles.abilityVisualEffects]);

  useEffect(() => {
    if (!activeWorld) return;
    if (!p1ProfileId || !activeWorld.profiles.some((p) => p.id === p1ProfileId)) {
      setP1ProfileId(activeWorld.activeProfileId);
    }
    if (!p2ProfileId || !activeWorld.profiles.some((p) => p.id === p2ProfileId)) {
      const other = activeWorld.profiles.find((p) => p.id !== activeWorld.activeProfileId);
      setP2ProfileId(other?.id ?? activeWorld.activeProfileId);
    }
    if (!rulesetId && activeWorld.tcg.rulesets.length > 0) {
      setRulesetId(activeWorld.tcg.rulesets[0].id);
    }
  }, [activeWorld, p1ProfileId, p2ProfileId, rulesetId]);

  const p1Profile =
    activeWorld?.profiles.find((p) => p.id === p1ProfileId) ?? activeWorld?.profiles[0];
  const p2Profile =
    activeWorld?.profiles.find((p) => p.id === p2ProfileId) ?? activeWorld?.profiles[0];

  useEffect(() => {
    if (!p1Profile) return;
    if (!p1Profile.decks.some((d) => d.id === playerDeckId)) {
      setPlayerDeckId(p1Profile.decks[0]?.id ?? '');
    }
  }, [p1Profile, playerDeckId]);

  useEffect(() => {
    if (!match || !activeWorld) return;
    if ((match.winner === 'player' || match.winner === 'opponent') && !rewardClaimedRef.current) {
      rewardClaimedRef.current = true;
      const rule =
        activeWorld.tcg.rulesets.find((r) => r.id === match.rulesetId) ??
        activeWorld.tcg.rulesets[0];
      if (!rule?.victoryRewards) return;
      if (match.winner === 'opponent' && match.mode === 'ai') return;

      const winnerProfileId =
        match.winner === 'player' ? activeMatchP1ProfileId : activeMatchP2ProfileId;
      if (!winnerProfileId) return;

      const granted = grantBattleRewardsToProfile(winnerProfileId, rule.victoryRewards);
      const items: VictoryRewardItem[] = [];
      for (const [cid, amt] of Object.entries(granted.currenciesGained)) {
        const cur = activeWorld.settings.currencies.find((c) => c.id === cid);
        items.push({ kind: 'currency', label: `+${amt} ${cur?.name ?? cid}`, currency: cur });
      }
      for (const [pid, qty] of Object.entries(granted.packsGained)) {
        const pName = activeWorld.tcg.boosterPacks.find((p) => p.id === pid)?.name ?? 'Booster Pack';
        items.push({ kind: 'pack', label: `+${qty}× ${pName}` });
      }
      for (const [bid, qty] of Object.entries(granted.boxesGained ?? {})) {
        const bName = activeWorld.tcg.boxSets.find((b) => b.id === bid)?.name ?? 'Box Set';
        items.push({ kind: 'box', label: `+${qty}× ${bName}` });
      }
      for (const card of granted.cardsGained ?? []) {
        const entName =
          card.cardKind === 'pet'
            ? activeWorld.studio.pets.find((p) => p.id === card.entityId)?.name
            : card.cardKind === 'equipment'
              ? activeWorld.studio.equipment.find((eq) => eq.id === card.entityId)?.name
              : activeWorld.studio.cards.find((ch) => ch.id === card.entityId)?.name;
        const varName =
          activeWorld.settings.variations.find((v) => v.id === card.variationId)?.name ?? '';
        items.push({
          kind: 'card',
          label: `+${card.quantity}× ${entName ?? 'Card'}${varName && varName !== 'Standard' ? ` (${varName})` : ''}`,
        });
      }
      setVictoryRewardItems(items);
    }
  }, [
    match,
    activeWorld,
    activeMatchP1ProfileId,
    activeMatchP2ProfileId,
    grantBattleRewardsToProfile,
  ]);

  if (!activeWorld || !p1Profile || !p2Profile) return null;
  const { tcg, studio, settings } = activeWorld;
  const ruleset = tcg.rulesets.find((r) => r.id === (match?.rulesetId ?? rulesetId)) ?? tcg.rulesets[0];

  const notify = (msg: string) => {
    setBannerMsg(msg);
    setTimeout(() => setBannerMsg(null), 2600);
  };

  const buildRosterFallbackDeck = (label = 'Challenger Deck'): DeckDef => ({
    id: makeId('deck_auto'),
    name: label,
    description: 'Auto-assembled from studio cards.',
    cards: [
      ...studio.cards.slice(0, 8).map((c) => ({
        cardKind: 'character' as const,
        entityId: c.id,
        variationId: settings.variations[0]?.id ?? 'var_std',
        count: 2,
      })),
      ...studio.pets.filter((p) => p.usableAsTcgCard).slice(0, 2).map((p) => ({
        cardKind: 'pet' as const,
        entityId: p.id,
        variationId: settings.variations[0]?.id ?? 'var_std',
        count: 1,
      })),
    ],
    createdAt: Date.now(),
  });

  const startMatch = () => {
    const pDeck =
      p1Profile.decks.find((d) => d.id === playerDeckId) ??
      buildRosterFallbackDeck(`${p1Profile.name}'s Deck`);
    const p2Decks = mode === 'hotseat' ? p2Profile.decks : tcg.decks;
    const oDeck =
      opponentDeckId === 'auto_roster'
        ? buildRosterFallbackDeck(mode === 'hotseat' ? `${p2Profile.name}'s Auto Deck` : 'Aetheria Challenger')
        : p2Decks.find((d) => d.id === opponentDeckId) ?? buildRosterFallbackDeck();
    const activeRule = tcg.rulesets.find((r) => r.id === rulesetId) ?? tcg.rulesets[0];
    if (!activeRule) return;

    const created = createMatch(pDeck, oDeck, activeRule, activeWorld, mode);
    created.player.name = p1Profile.name;
    created.opponent.name = mode === 'hotseat' ? p2Profile.name : 'AI Challenger';

    rewardClaimedRef.current = false;
    setVictoryRewardItems([]);
    setActiveMatchP1ProfileId(p1Profile.id);
    setActiveMatchP2ProfileId(p2Profile.id);
    setMatch(created);
    setSelectedHandCard(null);
    setSelectedAttackerId(null);
    setPendingAbility(null);
  };

  // Pre-match Lobby
  if (!match) {
    const availableP2Decks = mode === 'hotseat' ? p2Profile.decks : tcg.decks;
    return (
      <div className="max-w-3xl mx-auto space-y-6">
        <div>
          <h2 className="text-2xl font-bold text-slate-100 flex items-center gap-2">
            Arena
            <InfoTooltip text="Play TCG matches solo vs AI or 2-Player Hotseat using custom rulesets and decks." />
          </h2>
          <p className="text-xs text-slate-400">
            Play vs AI or 2-Player Hotseat to earn rewards.
          </p>
        </div>

        <div className="rounded-xl bg-[#131826] border border-slate-800 p-5 space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            {/* Player 1 Profile + Deck */}
            <div className="rounded-xl bg-slate-950/60 border border-sky-500/25 p-3.5 space-y-2.5">
              <label className="text-xs font-bold text-sky-300 block">Player 1 Profile</label>
              <select
                value={p1Profile.id}
                onChange={(e) => setP1ProfileId(e.target.value)}
                className="w-full px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs"
              >
                {activeWorld.profiles.map((pr) => (
                  <option key={pr.id} value={pr.id}>
                    {pr.name} ({pr.decks.length} deck{pr.decks.length === 1 ? '' : 's'})
                  </option>
                ))}
              </select>

              <label className="text-xs font-semibold text-sky-200 block">Player 1 Deck</label>
              <select
                value={playerDeckId}
                onChange={(e) => setPlayerDeckId(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs"
              >
                {p1Profile.decks.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name} ({d.cards.reduce((s, c) => s + c.count, 0)} cards)
                  </option>
                ))}
                {p1Profile.decks.length === 0 && <option value="">Auto-Generated Studio Deck</option>}
              </select>
            </div>

            {/* Opponent / Player 2 Profile + Deck */}
            <div className="rounded-xl bg-slate-950/60 border border-rose-500/25 p-3.5 space-y-2.5">
              {mode === 'hotseat' ? (
                <>
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-rose-300">Player 2 Profile</label>
                    {activeWorld.profiles.length < 2 && (
                      <button
                        type="button"
                        onClick={() => {
                          const createdId = createProfile('Player 2', {
                            avatarColor: '#f43f5e',
                            cloneEcosystem: true,
                          });
                          if (createdId) setP2ProfileId(createdId);
                        }}
                        className="px-2 py-0.5 rounded bg-rose-500/20 border border-rose-500/40 text-[10px] font-bold text-rose-200 inline-flex items-center gap-1"
                      >
                        <UserPlus size={10} /> + Create P2 Profile
                      </button>
                    )}
                  </div>
                  <select
                    value={p2Profile.id}
                    onChange={(e) => {
                      setP2ProfileId(e.target.value);
                      setOpponentDeckId('auto_roster');
                    }}
                    className="w-full px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs"
                  >
                    {activeWorld.profiles.map((pr) => (
                      <option key={pr.id} value={pr.id}>
                        {pr.name} ({pr.decks.length} deck{pr.decks.length === 1 ? '' : 's'})
                      </option>
                    ))}
                  </select>
                </>
              ) : (
                <div className="text-xs font-bold text-rose-300 pt-0.5">AI Challenger</div>
              )}

              <label className="text-xs font-semibold text-rose-200 block">
                {mode === 'hotseat' ? 'Player 2 Deck' : 'Opponent Deck'}
              </label>
              <select
                value={opponentDeckId}
                onChange={(e) => setOpponentDeckId(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs"
              >
                <option value="auto_roster">Auto-Generated Roster Deck</option>
                {availableP2Decks.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name} ({d.cards.reduce((s, c) => s + c.count, 0)} cards)
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-semibold text-amber-300 flex items-center gap-1 mb-1">
                Ruleset
                <InfoTooltip text="Defines resources, turn draw rules, win conditions, and victory rewards." />
              </label>
              <select
                value={rulesetId}
                onChange={(e) => setRulesetId(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs"
              >
                {tcg.rulesets.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name} ({r.boardMode.replace('_', ' ')})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-xs font-semibold text-emerald-300 flex items-center gap-1 mb-1">
                Mode
                <InfoTooltip text="Battle an automated AI opponent or pass-and-play against another Player Profile." />
              </label>
              <select
                value={mode}
                onChange={(e) => setMode(e.target.value as 'ai' | 'hotseat')}
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs"
              >
                <option value="ai">Solo vs AI</option>
                <option value="hotseat">2-Player Hotseat</option>
              </select>
            </div>
          </div>

          {ruleset && (
            <div className="rounded-lg bg-slate-950/70 border border-slate-800 p-3 text-xs text-slate-300 space-y-1">
              <div className="font-semibold text-amber-300">{ruleset.name}</div>
              <div>{ruleset.description}</div>
              <div className="text-[11px] text-slate-400">
                Resources: {ruleset.resources.map((r) => r.name).join(', ')} • Win Condition:{' '}
                {ruleset.winCondition === 'resource_threshold'
                  ? `Obtain ${ruleset.targetResourceAmount ?? 12} ${
                      ruleset.resources.find((r) => r.id === ruleset.targetResourceId)?.name ?? 'Resource'
                    }`
                  : ruleset.winCondition.replace(/_/g, ' ')}
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={startMatch}
            className="w-full py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-sm inline-flex items-center justify-center gap-2 shadow-lg"
          >
            <Play size={16} /> Start Battle
          </button>
        </div>
      </div>
    );
  }

  const activeSide = match.activeSide;
  const isPlayerControllable = match.mode === 'hotseat' || activeSide === 'player';
  const currentOwner = activeSide === 'player' ? match.player : match.opponent;
  const currentEnemy = activeSide === 'player' ? match.opponent : match.player;

  const handlePlayDirectOrSummon = (card: BattleCardInstance, targetUnitId?: string) => {
    const res = playCardFromHand(match, activeSide, card.instanceId, ruleset, activeWorld, targetUnitId);
    if (res.error) notify(res.error);
    else {
      setMatch(res.match);
      setSelectedHandCard(null);
    }
  };

  const draggingCard = draggingCardId
    ? currentOwner.hand.find((c) => c.instanceId === draggingCardId) ?? null
    : null;

  const handleDropOnBoard = (targetSide: 'player' | 'opponent', e: React.DragEvent) => {
    e.preventDefault();
    setDropZoneHover(null);
    if (!isPlayerControllable || match.winner || targetSide !== activeSide) {
      setDraggingCardId(null);
      return;
    }
    const cardId = e.dataTransfer.getData('text/plain') || draggingCardId;
    setDraggingCardId(null);
    const card = currentOwner.hand.find((c) => c.instanceId === cardId);
    if (!card) return;
    if (card.cardKind === 'equipment') {
      notify('Drag Equipment directly onto a friendly unit on your board!');
      return;
    }
    handlePlayDirectOrSummon(card, currentEnemy.board[0]?.instanceId);
  };

  const handleDropOnUnit = (unit: BattleUnit, ownerSide: 'player' | 'opponent', e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDropZoneHover(null);
    if (!isPlayerControllable || match.winner || ownerSide !== activeSide) {
      setDraggingCardId(null);
      return;
    }
    const cardId = e.dataTransfer.getData('text/plain') || draggingCardId;
    setDraggingCardId(null);
    const card = currentOwner.hand.find((c) => c.instanceId === cardId);
    if (!card) return;
    if (card.cardKind === 'equipment') {
      handlePlayDirectOrSummon(card, unit.instanceId);
      return;
    }
    if (card.evolvesFromId && ruleset.allowEvolutionInBattle && unit.entityId === card.evolvesFromId) {
      handlePlayDirectOrSummon(card, unit.instanceId);
      return;
    }
    notify('Drop units on the open board, or drop matching Evolutions / Equipment onto a friendly unit!');
  };

  const handleUnitClick = (unit: BattleUnit, ownerSide: 'player' | 'opponent') => {
    if (!isPlayerControllable || match.winner) return;

    // 1. Pending Activated Ability Target
    if (pendingAbility && ownerSide !== activeSide) {
      const res = useActivatedAbility(
        match,
        activeSide,
        pendingAbility.unitId,
        pendingAbility.abilityId,
        ruleset,
        activeWorld,
        unit.instanceId
      );
      if (res.error) notify(res.error);
      else setMatch(res.match);
      setPendingAbility(null);
      return;
    }

    // 2. Equipping Equipment or Evolving from Hand onto friendly unit
    if (selectedHandCard && ownerSide === activeSide) {
      if (selectedHandCard.cardKind === 'equipment') {
        handlePlayDirectOrSummon(selectedHandCard, unit.instanceId);
        return;
      }
      if (selectedHandCard.evolvesFromId && unit.entityId === selectedHandCard.evolvesFromId) {
        handlePlayDirectOrSummon(selectedHandCard, unit.instanceId);
        return;
      }
    }

    // 3. Selecting friendly unit as attacker
    if (ownerSide === activeSide) {
      const check = canUnitAttack(unit, ruleset, match, activeWorld);
      if (!check.ok) {
        notify(check.reason ?? 'Cannot attack.');
        setSelectedAttackerId(null);
        return;
      }
      setSelectedAttackerId((prev) => (prev === unit.instanceId ? null : unit.instanceId));
      setSelectedHandCard(null);
      return;
    }

    // 4. Attacking enemy unit
    if (selectedAttackerId && ownerSide !== activeSide) {
      const res = attackTarget(match, activeSide, selectedAttackerId, unit.instanceId, ruleset, activeWorld);
      if (res.error) notify(res.error);
      else {
        setMatch(res.match);
        setSelectedAttackerId(null);
      }
    }
  };

  const handleEndTurn = () => {
    if (match.winner) return;
    setSelectedHandCard(null);
    setSelectedAttackerId(null);
    setPendingAbility(null);
    let next = endTurn(match, ruleset, activeWorld);
    if (match.mode === 'ai' && next.activeSide === 'opponent' && !next.winner) {
      next = runFullAITurn(next, 'opponent', ruleset, activeWorld);
    }
    setMatch(next);
  };

  const buildLiveEntityForUnit = (
    unit: BattleUnit
  ): { kind: 'character' | 'pet'; entity: CharacterCard | PetDef } => {
    const hpStat = settings.stats.find((s) => s.battleRole === 'health');
    const liveStats: Record<string, number> = {};
    for (const s of settings.stats) {
      liveStats[s.id] = getUnitEffectiveStat(unit, s.id, settings, unit.stats[s.id] ?? s.defaultValue);
    }
    if (hpStat) liveStats[hpStat.id] = unit.currentHp;

    if (unit.cardKind === 'pet') {
      const basePet = studio.pets.find((p) => p.id === unit.entityId);
      const entity: PetDef = {
        ...(basePet ?? {
          id: unit.entityId,
          name: unit.name,
          lore: '',
          rarityId: unit.rarityId,
          ecosystemStatBonuses: {},
          tcgStats: liveStats,
          playCosts: {},
          abilities: unit.abilities,
          usableAsTcgCard: true,
          usableInEcosystem: false,
          tags: [],
          createdAt: 0,
        }),
        name: unit.name,
        image: unit.image ?? basePet?.image,
        setId: unit.setId ?? basePet?.setId,
        rarityId: unit.rarityId,
        tcgStats: liveStats,
        abilities: unit.abilities,
      };
      return { kind: 'pet', entity };
    }

    const baseChar = studio.cards.find((c) => c.id === unit.entityId);
    const entity: CharacterCard = {
      ...(baseChar ?? {
        id: unit.entityId,
        name: unit.name,
        subtitle: '',
        lore: '',
        rarityId: unit.rarityId,
        traitIds: unit.traitIds,
        stats: liveStats,
        playCosts: {},
        variationArtOverrides: {},
        evolutionStage: unit.evolutionStage,
        abilities: unit.abilities,
        tags: [],
        createdAt: 0,
      }),
      name: unit.name,
      image: unit.image ?? baseChar?.image,
      setId: unit.setId ?? baseChar?.setId,
      rarityId: unit.rarityId,
      elementId: unit.elementId,
      classId: unit.classId,
      raceId: unit.raceId,
      traitIds: unit.traitIds,
      evolutionStage: unit.evolutionStage,
      stats: liveStats,
      abilities: unit.abilities,
    };
    return { kind: 'character', entity };
  };

  const buildLiveEntityForHandCard = (
    card: BattleCardInstance
  ): { kind: 'character' | 'pet' | 'equipment'; entity: CharacterCard | PetDef | EquipmentDef } => {
    if (card.cardKind === 'pet') {
      const base = studio.pets.find((p) => p.id === card.entityId);
      return {
        kind: 'pet',
        entity: {
          ...(base ?? {
            id: card.entityId,
            name: card.name,
            lore: '',
            rarityId: card.rarityId,
            ecosystemStatBonuses: {},
            tcgStats: card.stats,
            playCosts: card.playCosts,
            abilities: card.abilities,
            usableAsTcgCard: true,
            usableInEcosystem: false,
            tags: [],
            createdAt: 0,
          }),
          name: card.name,
          image: card.image ?? base?.image,
          setId: card.setId ?? base?.setId,
          rarityId: card.rarityId,
          tcgStats: card.stats,
          playCosts: card.playCosts,
          abilities: card.abilities,
        },
      };
    }
    if (card.cardKind === 'equipment') {
      const base = studio.equipment.find((e) => e.id === card.entityId);
      return {
        kind: 'equipment',
        entity: {
          ...(base ?? {
            id: card.entityId,
            name: card.name,
            lore: '',
            rarityId: card.rarityId,
            slotId: card.slotId ?? 'slot_weapon',
            statBonuses: card.stats,
            playCosts: card.playCosts,
            abilities: card.abilities,
            usableAsTcgCard: true,
            usableInEcosystem: false,
            tags: [],
            createdAt: 0,
          }),
          name: card.name,
          image: card.image ?? base?.image,
          setId: card.setId ?? base?.setId,
          rarityId: card.rarityId,
          slotId: card.slotId ?? base?.slotId ?? 'slot_weapon',
          statBonuses: card.stats,
          playCosts: card.playCosts,
          abilities: card.abilities,
        },
      };
    }
    const base = studio.cards.find((c) => c.id === card.entityId);
    return {
      kind: 'character',
      entity: {
        ...(base ?? {
          id: card.entityId,
          name: card.name,
          subtitle: '',
          lore: '',
          rarityId: card.rarityId,
          traitIds: card.traitIds,
          stats: card.stats,
          playCosts: card.playCosts,
          variationArtOverrides: {},
          evolutionStage: card.evolutionStage ?? 1,
          abilities: card.abilities,
          tags: [],
          createdAt: 0,
        }),
        name: card.name,
        image: card.image ?? base?.image,
        setId: card.setId ?? base?.setId,
        rarityId: card.rarityId,
        elementId: card.elementId,
        classId: card.classId,
        raceId: card.raceId,
        traitIds: card.traitIds,
        evolutionStage: card.evolutionStage ?? 1,
        stats: card.stats,
        playCosts: card.playCosts,
        abilities: card.abilities,
      },
    };
  };

  const renderUnitCard = (unit: BattleUnit, side: 'player' | 'opponent') => {
    const isFriendly = side === activeSide;
    const isAttacker = selectedAttackerId === unit.instanceId;
    const hpStatDef = settings.stats.find((s) => s.battleRole === 'health');
    const atkStatDef = settings.stats.find((s) => s.battleRole === 'attack');
    const defStatDef = settings.stats.find((s) => s.battleRole === 'defense');
    const atkVal = atkStatDef ? getUnitEffectiveStat(unit, atkStatDef.id, settings, 1) : 0;
    const defVal = defStatDef ? getUnitEffectiveStat(unit, defStatDef.id, settings, 0) : 0;
    const readyToAttack = isFriendly && canUnitAttack(unit, ruleset, match, activeWorld).ok;
    const rarColor = settings.rarities.find((r) => r.id === unit.rarityId)?.color ?? '#38bdf8';
    const use2DBattler = Boolean(settings.featureToggles.battlers2D && unit.battler2D?.image);
    const tapState = isUnitTapped(unit, ruleset, match);
    const isEnteringOpponent = side === 'opponent' && enteringUnitIds.includes(unit.instanceId);
    const canReceiveDrop = Boolean(
      isFriendly &&
        draggingCard &&
        (draggingCard.cardKind === 'equipment' ||
          (ruleset.allowEvolutionInBattle &&
            settings.featureToggles.evolutions &&
            draggingCard.evolvesFromId === unit.entityId))
    );
    const isUnitDropHovered = canReceiveDrop && dropZoneHover === unit.instanceId;
    const unitDropProps = isFriendly
      ? {
          onDragOver: (e: React.DragEvent) => {
            if (!canReceiveDrop) return;
            e.preventDefault();
            e.stopPropagation();
            if (dropZoneHover !== unit.instanceId) setDropZoneHover(unit.instanceId);
          },
          onDragLeave: () => {
            if (dropZoneHover === unit.instanceId) setDropZoneHover(null);
          },
          onDrop: (e: React.DragEvent) => handleDropOnUnit(unit, side, e),
        }
      : {};
    const dropRingClass = isUnitDropHovered
      ? 'ring-2 ring-amber-400 scale-105 bg-amber-500/10 rounded-xl'
      : canReceiveDrop
        ? 'ring-2 ring-dashed ring-amber-400/60 rounded-xl'
        : '';

    const renderUnitMetaAndActions = () => (
      <>
        {/* Custom Status Badges */}
        {unit.statuses.length > 0 && (
          <div className="flex flex-wrap gap-1 justify-center">
            {unit.statuses.map((st) => {
              const def = settings.statuses.find((d) => d.id === st.statusId);
              if (!def) return null;
              return (
                <span
                  key={st.id}
                  title={`${def.name}: ${def.description} (${st.remainingTurns}t)`}
                  className="px-1.5 py-0.5 rounded text-[9px] font-semibold inline-flex items-center gap-0.5 border border-white/10"
                  style={{ backgroundColor: `${def.color}25`, color: def.color }}
                >
                  <TaxonomyBadge
                    icon={def.icon}
                    label={def.name}
                    iconDisplayMode={def.iconDisplayMode}
                    replaceTextWithIcon={def.replaceTextWithIcon}
                    color={def.color}
                    iconSize={9}
                    suffix={<span>({st.remainingTurns})</span>}
                  />
                </span>
              );
            })}
          </div>
        )}

        {/* Attached Equipment */}
        {unit.attachedEquipment.length > 0 && (
          <div className="flex flex-wrap gap-1 justify-center">
            {unit.attachedEquipment.map((eq) => {
              const slotDef = settings.equipmentSlots.find((sl) => sl.id === eq.slotId);
              return (
                <span
                  key={eq.instanceId}
                  className="px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-500/30 text-[9px] text-amber-200 inline-flex items-center gap-0.5"
                >
                  {slotDef?.iconDisplayMode !== 'label_only' && (
                    <IconDisplay icon={slotDef?.icon} fallbackLucide="Shield" size={8} color="#fde68a" />
                  )}
                  {eq.name}
                </span>
              );
            })}
          </div>
        )}

        {/* Activated Ability Buttons & Active Swap */}
        {isFriendly && isPlayerControllable && (
          <div className="flex flex-wrap gap-1 w-full">
            {[...unit.abilities, ...unit.attachedEquipment.flatMap((e) => e.abilities)]
              .filter((a) => a.trigger === 'activated')
              .map((ab) => {
                const cd = unit.abilityCooldowns[ab.id] ?? 0;
                return (
                  <button
                    key={ab.id}
                    type="button"
                    disabled={cd > 0 || Boolean(unit.hasUsedAbilityThisTurn)}
                    onClick={(e) => {
                      e.stopPropagation();
                      const needsEnemyTarget = ab.effects.some((eff) => eff.target === 'chosen_enemy');
                      if (needsEnemyTarget && currentEnemy.board.length > 1) {
                        setPendingAbility({ unitId: unit.instanceId, abilityId: ab.id });
                        notify(`Click an enemy unit to target [${ab.name}].`);
                      } else {
                        const res = useActivatedAbility(
                          match,
                          activeSide,
                          unit.instanceId,
                          ab.id,
                          ruleset,
                          activeWorld,
                          currentEnemy.board[0]?.instanceId
                        );
                        if (res.error) notify(res.error);
                        else setMatch(res.match);
                      }
                    }}
                    className="w-full px-1.5 py-0.5 rounded bg-purple-600/25 hover:bg-purple-600/40 border border-purple-500/40 text-[10px] text-purple-200 inline-flex items-center justify-center gap-1 disabled:opacity-40"
                  >
                    <Zap size={9} /> {ab.name} {cd > 0 ? `(${cd}t)` : ''}
                  </button>
                );
              })}
            {ruleset.boardMode === 'active_bench' && !unit.isActiveSlot && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  const res = swapActiveUnit(match, activeSide, unit.instanceId, ruleset);
                  if (res.error) notify(res.error);
                  else setMatch(res.match);
                }}
                className="w-full px-1.5 py-0.5 rounded bg-sky-600/25 hover:bg-sky-600/40 border border-sky-500/40 text-[10px] text-sky-200 inline-flex items-center justify-center gap-1"
              >
                <ArrowLeftRight size={9} /> Make Active
              </button>
            )}
          </div>
        )}
      </>
    );

    // Circular Chip rendering for Summoned Tokens
    if (unit.cardKind === 'token') {
      const chipColor = unit.tokenColor || rarColor;
      const fallbackTokenStats = settings.stats.slice(0, 3);
      return (
        <div
          key={unit.instanceId}
          data-token-chip="true"
          data-tapped={tapState.tapped ? 'true' : undefined}
          onClick={() => handleUnitClick(unit, side)}
          {...unitDropProps}
          className={`w-36 flex flex-col items-center gap-1.5 cursor-pointer transition relative ${
            isEnteringOpponent ? 'arena-slide-in-opponent' : ''
          } ${dropRingClass} ${
            isAttacker
              ? 'scale-105'
              : readyToAttack && isPlayerControllable
                ? 'hover:scale-[1.03]'
                : 'opacity-95 hover:opacity-100'
          }`}
        >
          {ruleset.boardMode === 'active_bench' && unit.isActiveSlot && (
            <div className="px-1.5 py-0.5 rounded bg-amber-400 text-slate-950 text-[9px] font-black shadow">
              ACTIVE
            </div>
          )}
          {tapState.tapped && (
            <div className="px-1.5 py-0.5 rounded bg-slate-950/90 border border-amber-400/50 text-amber-300 text-[8px] font-extrabold uppercase tracking-wide z-20">
              Tapped • {tapState.reason}
            </div>
          )}

          {/* Circular Token Chip */}
          <div
            className={`w-32 h-32 rounded-full border-[3px] relative overflow-hidden flex flex-col items-center justify-between p-2 shadow-xl bg-[#101728] ${
              tapState.tapped ? 'card-tapped' : ''
            } ${
              isAttacker
                ? 'ring-2 ring-amber-400 shadow-amber-400/35'
                : readyToAttack && isPlayerControllable
                  ? 'ring-2 ring-emerald-400/70'
                  : ''
            }`}
            style={{
              borderColor: chipColor,
              boxShadow: `0 0 18px ${chipColor}44, inset 0 0 16px ${chipColor}28`,
            }}
          >
            {unit.image ? (
              <div className="absolute inset-0">
                <ArtworkDisplay image={unit.image} name={unit.name} accentColor={chipColor} />
                <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/35 to-black/70" />
              </div>
            ) : (
              <div className="absolute inset-0 flex items-center justify-center opacity-25 pointer-events-none">
                <IconDisplay
                  icon={unit.tokenIcon ?? { kind: 'lucide', value: 'Sparkles' }}
                  size={48}
                  color={chipColor}
                />
              </div>
            )}

            <span
              className="relative z-10 px-1.5 py-0.5 rounded-full text-[8px] font-black uppercase tracking-wider bg-black/75 border border-white/15"
              style={{ color: chipColor }}
            >
              TOKEN
            </span>

            {!unit.image && (
              <div className="relative z-10 flex items-center justify-center">
                <IconDisplay
                  icon={unit.tokenIcon ?? { kind: 'lucide', value: 'Sparkles' }}
                  size={24}
                  color={chipColor}
                />
              </div>
            )}

            <div className="relative z-10 w-full text-center space-y-0.5">
              <div className="text-[10px] font-extrabold text-white truncate px-1">{unit.name}</div>
              <div className="flex flex-wrap items-center justify-center gap-1 text-[9px] font-extrabold">
                {hpStatDef ? (
                  <span className="px-1.5 py-0.2 rounded-full bg-emerald-950/90 border border-emerald-400/40 text-emerald-300">
                    {unit.currentHp}/{unit.maxHp}
                  </span>
                ) : (
                  <span className="px-1.5 py-0.2 rounded-full bg-emerald-950/90 border border-emerald-400/40 text-emerald-300">
                    {unit.currentHp} HP
                  </span>
                )}
                {atkStatDef && (
                  <span className="px-1.5 py-0.2 rounded-full bg-rose-950/90 border border-rose-400/40 text-rose-300">
                    {atkVal} {atkStatDef.shortLabel}
                  </span>
                )}
                {defStatDef && (
                  <span className="px-1.5 py-0.2 rounded-full bg-sky-950/90 border border-sky-400/40 text-sky-300">
                    {defVal} {defStatDef.shortLabel}
                  </span>
                )}
                {!hpStatDef && !atkStatDef && !defStatDef &&
                  fallbackTokenStats.map((st) => (
                    <span
                      key={st.id}
                      className="px-1.5 py-0.2 rounded-full bg-slate-950/90 border border-white/20"
                      style={{ color: st.color }}
                    >
                      {getUnitEffectiveStat(unit, st.id, settings, 0)} {st.shortLabel}
                    </span>
                  ))}
              </div>
            </div>
          </div>

          {renderUnitMetaAndActions()}
        </div>
      );
    }

    if (use2DBattler && unit.battler2D) {
      return (
        <div
          key={unit.instanceId}
          data-tapped={tapState.tapped ? 'true' : undefined}
          onClick={() => handleUnitClick(unit, side)}
          {...unitDropProps}
          className={`w-40 p-2 flex flex-col items-center gap-1.5 cursor-pointer transition relative ${
            isEnteringOpponent ? 'arena-slide-in-opponent' : ''
          } ${dropRingClass} ${
            isAttacker
              ? 'scale-105 drop-shadow-[0_0_16px_rgba(251,191,36,0.55)]'
              : readyToAttack && isPlayerControllable
                ? 'hover:scale-[1.04]'
                : 'opacity-95 hover:opacity-100'
          }`}
        >
          {ruleset.boardMode === 'active_bench' && unit.isActiveSlot && (
            <div className="px-1.5 py-0.5 rounded bg-amber-400 text-slate-950 text-[9px] font-black shadow">
              ACTIVE
            </div>
          )}
          {tapState.tapped && (
            <div className="px-1.5 py-0.5 rounded bg-slate-950/90 border border-amber-400/50 text-amber-300 text-[8px] font-extrabold uppercase tracking-wide z-20">
              Tapped • {tapState.reason}
            </div>
          )}

          {/* Animated 2D Battler standing on battlefield with no card box */}
          <div className={`relative w-full flex flex-col items-center ${tapState.tapped ? 'card-tapped' : ''}`}>
            <BattlerSpriteDisplay config={unit.battler2D} name={unit.name} heightClass="h-24" />
            <div
              className="w-24 h-2.5 rounded-full -mt-1 blur-[2px] opacity-60"
              style={{
                backgroundColor: isAttacker
                  ? '#fbbf24'
                  : readyToAttack && isPlayerControllable
                    ? '#34d399'
                    : rarColor,
              }}
            />
          </div>

          {/* Relevant Stats Around Battler */}
          <div
            className={`w-full rounded-xl bg-[#0e1320]/90 border px-2 py-1.5 space-y-1 shadow-lg ${
              isAttacker
                ? 'border-amber-400 ring-1 ring-amber-400/60'
                : readyToAttack && isPlayerControllable
                  ? 'border-emerald-400/60'
                  : 'border-slate-700/80'
            }`}
          >
            <div className="flex items-center justify-between gap-1">
              <span className="text-[11px] font-bold text-slate-100 truncate">{unit.name}</span>
              {unit.evolutionStage > 1 && (
                <span className="text-[9px] px-1 rounded bg-amber-500/20 text-amber-300">S{unit.evolutionStage}</span>
              )}
            </div>
            <div className="flex items-center justify-between text-xs font-bold">
              <span className="text-emerald-400 inline-flex items-center gap-1">
                <Heart size={11} /> {unit.currentHp}/{unit.maxHp}
              </span>
              {atkStatDef && (
                <span className="text-rose-400 inline-flex items-center gap-1">
                  <Swords size={11} /> {atkVal}
                </span>
              )}
            </div>
            {renderUnitMetaAndActions()}
          </div>
        </div>
      );
    }

    // Full Card rendering for Board Units
    const live = buildLiveEntityForUnit(unit);
    const hpPct = unit.maxHp > 0 ? Math.max(0, Math.min(100, Math.round((unit.currentHp / unit.maxHp) * 100))) : 0;

    return (
      <div
        key={unit.instanceId}
        data-tapped={tapState.tapped ? 'true' : undefined}
        {...unitDropProps}
        className={`w-44 flex flex-col items-center gap-1.5 relative transition ${
          isEnteringOpponent ? 'arena-slide-in-opponent' : ''
        } ${dropRingClass} ${
          readyToAttack && isPlayerControllable ? 'ring-1 ring-emerald-400/60 rounded-xl' : ''
        }`}
      >
        {ruleset.boardMode === 'active_bench' && unit.isActiveSlot && (
          <div className="absolute -top-2 left-2 z-30 px-1.5 py-0.5 rounded bg-amber-400 text-slate-950 text-[9px] font-black shadow">
            ACTIVE
          </div>
        )}
        {tapState.tapped && (
          <div className="absolute -top-2 right-1.5 z-30 px-1.5 py-0.5 rounded bg-slate-950/95 border border-amber-400/60 text-amber-300 text-[8px] font-extrabold uppercase tracking-wide shadow">
            Tapped • {tapState.reason}
          </div>
        )}

        <div className={tapState.tapped ? 'card-tapped w-full' : 'w-full'}>
          <CardRenderer
            world={activeWorld}
            kind={live.kind}
            entity={live.entity}
            variationId={unit.variationId}
            setIdOverride={unit.setId}
            size="sm"
            disable3D
            useExactStats
            selected={isAttacker}
            onClick={() => handleUnitClick(unit, side)}
          />
        </div>

        {/* Live Battle HP Bar */}
        <div className="w-full px-1 space-y-1">
          <div className="flex items-center justify-between text-[10px] font-bold px-0.5">
            <span className="text-emerald-300 inline-flex items-center gap-1">
              <Heart size={10} /> {unit.currentHp}/{unit.maxHp}
            </span>
            {defStatDef && defVal > 0 && (
              <span className="text-sky-300">
                {defStatDef.shortLabel} {defVal}
              </span>
            )}
          </div>
          <div className="h-1.5 w-full rounded-full bg-slate-950 overflow-hidden border border-slate-800">
            <div className="h-full bg-emerald-400 transition-all" style={{ width: `${hpPct}%` }} />
          </div>
        </div>

        {renderUnitMetaAndActions()}
      </div>
    );
  };

  const renderPlayerHud = (p: typeof match.player, isTopOpponent: boolean) => {
    const vpTarget = ruleset.winCondition === 'resource_threshold' ? ruleset.targetResourceAmount ?? 12 : null;
    const vpResId = ruleset.targetResourceId;
    const vpCurrent = vpResId ? p.resources[vpResId] ?? 0 : 0;
    const vpName = ruleset.resources.find((r) => r.id === vpResId)?.name ?? 'Points';

    return (
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 rounded-xl bg-slate-900/90 border border-slate-800">
        <div className="flex items-center gap-3">
          <span className="text-sm font-bold text-slate-100">{p.name}</span>
          <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-xs font-bold text-emerald-300 inline-flex items-center gap-1">
            <Heart size={12} /> {p.hp}/{p.maxHp}
          </span>
          {ruleset.winCondition === 'ko_count' && (
            <span className="px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/30 text-xs font-bold text-amber-300">
              KOs: {p.koCount}/{ruleset.targetKoCount}
            </span>
          )}
          <div className="flex items-center gap-2">
            {p.deck.length > 0 && (
              <div className="relative shrink-0" title={`${p.name}'s Deck (${p.deck.length} cards)`}>
                <CardBackRenderer world={activeWorld} setId={p.deck[0]?.setId} size="xs" />
                <span className="absolute -bottom-1 -right-1 px-1 rounded bg-slate-950 border border-slate-700 text-[9px] font-black text-amber-300">
                  {p.deck.length}
                </span>
              </div>
            )}
            <span className="text-[11px] text-slate-400">Deck: {p.deck.length} • Hand: {p.hand.length}</span>
            {isTopOpponent && p.hand.length > 0 && (
              <div className="hidden sm:flex items-center -space-x-4 pl-1" title={`${p.name}'s Hidden Hand`}>
                {p.hand.slice(0, 6).map((hc) => (
                  <CardBackRenderer
                    key={hc.instanceId}
                    world={activeWorld}
                    setId={hc.setId}
                    size="xs"
                    className="scale-75 origin-left"
                  />
                ))}
                {p.hand.length > 6 && (
                  <span className="pl-5 text-[10px] font-bold text-slate-400">+{p.hand.length - 6}</span>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {ruleset.resources.map((r) => {
            const mode = r.iconDisplayMode ?? 'both';
            return (
              <span
                key={r.id}
                title={r.name}
                className="px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-800 text-xs font-bold inline-flex items-center gap-1.5"
                style={{ color: r.color }}
              >
                {mode !== 'label_only' && <IconDisplay icon={r.icon} size={12} color={r.color} />}
                {mode !== 'icon_only' && <span>{r.name}:</span>}
                <span>
                  {p.resources[r.id] ?? 0}
                  {r.resetMode === 'refill_to_max' ? `/${p.resourceMax[r.id] ?? r.maxCap}` : ''}
                </span>
              </span>
            );
          })}

          {vpTarget !== null && (
            <span className="px-2.5 py-1 rounded-lg bg-amber-500/20 border border-amber-400/50 text-xs font-extrabold text-amber-200 inline-flex items-center gap-1">
              <Trophy size={12} /> {vpName}: {vpCurrent}/{vpTarget}
            </span>
          )}

          {isTopOpponent && selectedAttackerId && ruleset.allowDirectPlayerAttack && (
            <button
              type="button"
              onClick={() => {
                const res = attackTarget(match, activeSide, selectedAttackerId, 'player', ruleset, activeWorld);
                if (res.error) notify(res.error);
                else {
                  setMatch(res.match);
                  setSelectedAttackerId(null);
                }
              }}
              className="px-3 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-xs font-bold text-white animate-pulse"
            >
              Attack {p.name} Directly!
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="grid xl:grid-cols-12 gap-4 items-start">
      {/* Main Battlefield */}
      <div className="xl:col-span-9 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-semibold text-slate-300">
            Turn {match.turn} • <span className="text-amber-300">{currentOwner.name}&apos;s Turn</span> ({ruleset.name})
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <label
              title="Automatically end your turn when no playable cards or valid actions remain"
              className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-[11px] text-slate-300 inline-flex items-center gap-1.5 cursor-pointer select-none"
            >
              <input
                type="checkbox"
                checked={autoEndTurn}
                onChange={(e) => setAutoEndTurn(e.target.checked)}
                className="rounded accent-amber-500"
              />
              Auto-End Turn
            </label>
            <button
              type="button"
              onClick={handleEndTurn}
              disabled={Boolean(match.winner)}
              className="px-4 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold disabled:opacity-40"
            >
              End Turn
            </button>
            <button
              type="button"
              onClick={() => setMatch(null)}
              title="Leave current battle and return to Arena setup"
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-300 inline-flex items-center gap-1"
            >
              <RotateCcw size={13} /> Exit
            </button>
          </div>
        </div>

        {bannerMsg && (
          <div className="px-3 py-2 rounded-lg bg-amber-500/20 border border-amber-400/50 text-xs text-amber-200">
            {bannerMsg}
          </div>
        )}

        {match.winner && (
          <div className="rounded-xl bg-gradient-to-r from-amber-500/20 to-emerald-500/20 border border-amber-400 p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="text-lg font-extrabold text-amber-300">
                {match.winner === 'player'
                  ? `${match.player.name} Wins!`
                  : match.winner === 'opponent'
                    ? `${match.opponent.name} Wins!`
                    : 'Draw!'}
              </div>
              <div className="text-xs text-slate-200">{match.winReason}</div>
              {victoryRewardItems.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1 items-center">
                  <span className="text-[11px] font-bold text-emerald-300 inline-flex items-center gap-1">
                    <Gift size={12} /> Rewards:
                  </span>
                  {victoryRewardItems.map((item, i) => (
                    <span
                      key={i}
                      className="px-2 py-0.5 rounded-full bg-emerald-950/80 border border-emerald-500/40 text-[11px] font-bold text-emerald-200 inline-flex items-center gap-1"
                    >
                      {item.kind === 'currency' && <CurrencyIcon currency={item.currency} size={11} />}
                      {item.kind === 'pack' && <Package size={11} className="text-purple-300" />}
                      {item.kind === 'box' && <Box size={11} className="text-indigo-300" />}
                      {item.kind === 'card' && <Layers size={11} className="text-cyan-300" />}
                      {item.label}
                    </span>
                  ))}
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={startMatch}
              className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold"
            >
              Play Again
            </button>
          </div>
        )}

        {/* Opponent HUD & Board + Ability Visual FX Stage */}
        <div className="relative space-y-3">
          {activeFx && (
            <AbilityFxOverlay
              fxKey={activeFx.id}
              effect={activeFx.effect}
              abilityName={activeFx.abilityName}
            />
          )}

          {discardToasts.length > 0 && (
            <div className="pointer-events-none fixed right-6 bottom-6 z-40 flex flex-col gap-2">
              {discardToasts.map((ev) => (
                <div
                  key={ev.id}
                  data-discard-toast="true"
                  className="arena-slide-out-discard px-3 py-2 rounded-xl bg-slate-950/95 border border-orange-500/60 shadow-xl flex items-center gap-2 text-xs font-bold text-orange-200"
                >
                  <Trash2 size={13} className="text-orange-400 shrink-0" />
                  <span>
                    {ev.side === 'player' ? match.player.name : match.opponent.name} discarded {ev.cardName}
                  </span>
                </div>
              ))}
            </div>
          )}

          {renderPlayerHud(match.opponent, activeSide === 'player')}
          <div
            data-board-zone="opponent"
            onDragOver={(e) => {
              if (!isPlayerControllable || activeSide !== 'opponent' || !draggingCard || draggingCard.cardKind === 'equipment') return;
              e.preventDefault();
              if (dropZoneHover !== 'board_opponent') setDropZoneHover('board_opponent');
            }}
            onDragLeave={() => {
              if (dropZoneHover === 'board_opponent') setDropZoneHover(null);
            }}
            onDrop={(e) => handleDropOnBoard('opponent', e)}
            className={`min-h-[170px] rounded-xl bg-[#0e1320] border p-3 flex flex-wrap gap-3 items-center justify-center transition ${
              dropZoneHover === 'board_opponent'
                ? 'border-amber-400 ring-2 ring-amber-400/50 bg-amber-500/5'
                : isPlayerControllable && activeSide === 'opponent' && draggingCard && draggingCard.cardKind !== 'equipment'
                  ? 'border-amber-400/60 border-dashed'
                  : 'border-slate-800'
            }`}
          >
            {match.opponent.board.length === 0 ? (
              <span className="text-xs text-slate-600">Opponent board is empty</span>
            ) : (
              match.opponent.board.map((u) => renderUnitCard(u, 'opponent'))
            )}
          </div>

          {/* Player Board & HUD */}
          <div
            data-board-zone="player"
            onDragOver={(e) => {
              if (!isPlayerControllable || activeSide !== 'player' || !draggingCard || draggingCard.cardKind === 'equipment') return;
              e.preventDefault();
              if (dropZoneHover !== 'board_player') setDropZoneHover('board_player');
            }}
            onDragLeave={() => {
              if (dropZoneHover === 'board_player') setDropZoneHover(null);
            }}
            onDrop={(e) => handleDropOnBoard('player', e)}
            className={`min-h-[170px] rounded-xl bg-[#0e1320] border p-3 flex flex-wrap gap-3 items-center justify-center transition ${
              dropZoneHover === 'board_player'
                ? 'border-amber-400 ring-2 ring-amber-400/50 bg-amber-500/5'
                : isPlayerControllable && activeSide === 'player' && draggingCard && draggingCard.cardKind !== 'equipment'
                  ? 'border-amber-400/60 border-dashed'
                  : 'border-slate-800'
            }`}
          >
            {match.player.board.length === 0 ? (
              <span className="text-xs text-slate-600">Board empty — play or drag a card from hand.</span>
            ) : (
              match.player.board.map((u) => renderUnitCard(u, 'player'))
            )}
          </div>
          {renderPlayerHud(match.player, activeSide === 'opponent')}
        </div>

        {/* Active Player Hand */}
        <div className="rounded-xl bg-[#131826] border border-slate-800 p-3 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-300">
              {currentOwner.name}&apos;s Hand ({currentOwner.hand.length}){' '}
              <span className="text-[10px] font-normal text-slate-500">
                • Click or drag to play
              </span>
            </span>
            {selectedHandCard && (
              <span className="text-xs text-amber-300">
                {selectedHandCard.cardKind === 'equipment'
                  ? `Selected Equipment [${selectedHandCard.name}]: click or drag onto a friendly unit!`
                  : selectedHandCard.evolvesFromId
                    ? `Selected [${selectedHandCard.name}]: click Play Standalone or drag onto its base unit to Evolve!`
                    : `Selected [${selectedHandCard.name}]`}
              </span>
            )}
          </div>

          <div className="flex flex-wrap gap-3 items-start">
            {currentOwner.hand.map((card) => {
              const isSelected = selectedHandCard?.instanceId === card.instanceId;
              const isDragging = draggingCardId === card.instanceId;
              const liveHand = buildLiveEntityForHandCard(card);

              return (
                <div
                  key={card.instanceId}
                  draggable={isPlayerControllable && !match.winner}
                  onDragStart={(e) => {
                    if (!isPlayerControllable || match.winner) {
                      e.preventDefault();
                      return;
                    }
                    e.dataTransfer.setData('text/plain', card.instanceId);
                    e.dataTransfer.effectAllowed = 'move';
                    setDraggingCardId(card.instanceId);
                    setSelectedAttackerId(null);
                  }}
                  onDragEnd={() => {
                    setDraggingCardId(null);
                    setDropZoneHover(null);
                  }}
                  className={`flex flex-col items-center gap-1.5 transition hover:-translate-y-1.5 ${
                    isPlayerControllable && !match.winner ? 'cursor-grab active:cursor-grabbing' : ''
                  } ${isDragging ? 'opacity-50 scale-95' : ''}`}
                >
                  <CardRenderer
                    world={activeWorld}
                    kind={liveHand.kind}
                    entity={liveHand.entity}
                    variationId={card.variationId}
                    setIdOverride={card.setId}
                    size="sm"
                    disable3D
                    useExactStats
                    selected={isSelected}
                    onClick={() => {
                      if (!isPlayerControllable || match.winner) return;
                      if (card.cardKind === 'equipment') {
                        setSelectedHandCard(isSelected ? null : card);
                        setSelectedAttackerId(null);
                        return;
                      }
                      const hasBaseOnBoard =
                        ruleset.allowEvolutionInBattle &&
                        card.evolvesFromId &&
                        currentOwner.board.some((u) => u.entityId === card.evolvesFromId);
                      if (hasBaseOnBoard) {
                        setSelectedHandCard(isSelected ? null : card);
                      } else {
                        handlePlayDirectOrSummon(card, currentEnemy.board[0]?.instanceId);
                      }
                    }}
                  />
                  {isSelected && card.cardKind !== 'equipment' && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handlePlayDirectOrSummon(card, currentEnemy.board[0]?.instanceId);
                      }}
                      className="w-full py-1 rounded bg-amber-500 hover:bg-amber-400 text-slate-950 text-[10px] font-bold shadow"
                    >
                      Play
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Right: Expressive Combat Log */}
      <div className="xl:col-span-3 rounded-xl bg-[#131826] border border-slate-800 p-4 space-y-2.5 max-h-[82vh] flex flex-col">
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
          <Sparkles size={13} className="text-amber-400" /> Combat Log
        </h3>
        <div className="flex-1 overflow-y-auto space-y-1.5 pr-1 text-[11px]">
          {[...match.log].reverse().map((entry) => {
            if (entry.kind === 'turn') {
              return (
                <div
                  key={entry.id}
                  data-log-kind="turn"
                  className="px-2.5 py-1.5 my-1 rounded-lg bg-gradient-to-r from-amber-500/20 via-slate-800/85 to-amber-500/20 border border-amber-400/50 text-amber-200 font-black uppercase tracking-wider text-[10px] text-center shadow-sm"
                >
                  {entry.text}
                </div>
              );
            }

            const STYLE_MAP: Record<
              Exclude<CombatLogEntry['kind'], 'turn'>,
              { box: string; tag: string; icon: React.ReactNode }
            > = {
              damage: {
                box: 'bg-rose-950/35 border-rose-800/60 border-l-rose-400 text-rose-100',
                tag: 'DMG',
                icon: <Swords size={11} className="text-rose-400 shrink-0" />,
              },
              heal: {
                box: 'bg-emerald-950/35 border-emerald-800/60 border-l-emerald-400 text-emerald-100',
                tag: 'HEAL',
                icon: <Heart size={11} className="text-emerald-400 shrink-0" />,
              },
              ko: {
                box: 'bg-purple-950/45 border-purple-700/70 border-l-purple-400 text-purple-100 font-semibold',
                tag: 'KO',
                icon: <Skull size={11} className="text-purple-300 shrink-0" />,
              },
              summon: {
                box: 'bg-sky-950/35 border-sky-800/60 border-l-sky-400 text-sky-100',
                tag: 'PLAY',
                icon: <Sparkles size={11} className="text-sky-400 shrink-0" />,
              },
              ability: {
                box: 'bg-fuchsia-950/35 border-fuchsia-800/60 border-l-fuchsia-400 text-fuchsia-100',
                tag: 'SKILL',
                icon: <Zap size={11} className="text-fuchsia-400 shrink-0" />,
              },
              equip: {
                box: 'bg-amber-950/35 border-amber-800/60 border-l-amber-400 text-amber-100',
                tag: 'GEAR',
                icon: <Shield size={11} className="text-amber-400 shrink-0" />,
              },
              evolve: {
                box: 'bg-cyan-950/35 border-cyan-700/60 border-l-cyan-400 text-cyan-100 font-semibold',
                tag: 'EVO',
                icon: <ArrowUpCircle size={11} className="text-cyan-300 shrink-0" />,
              },
              discard: {
                box: 'bg-orange-950/35 border-orange-800/60 border-l-orange-400 text-orange-100',
                tag: 'DROP',
                icon: <Trash2 size={11} className="text-orange-400 shrink-0" />,
              },
              status: {
                box: 'bg-violet-950/35 border-violet-800/60 border-l-violet-400 text-violet-100',
                tag: 'FX',
                icon: <Flame size={11} className="text-violet-400 shrink-0" />,
              },
              resource: {
                box: 'bg-yellow-950/30 border-yellow-800/50 border-l-yellow-400 text-yellow-100',
                tag: 'RES',
                icon: <Coins size={11} className="text-yellow-400 shrink-0" />,
              },
              system: {
                box: 'bg-slate-900/80 border-slate-700 border-l-slate-400 text-slate-200',
                tag: 'SYS',
                icon: <Sparkles size={11} className="text-slate-400 shrink-0" />,
              },
              info: {
                box: 'bg-slate-900/70 border-slate-800 border-l-slate-500 text-slate-300',
                tag: 'INFO',
                icon: <Sparkles size={11} className="text-slate-400 shrink-0" />,
              },
            };

            const meta = STYLE_MAP[entry.kind] ?? STYLE_MAP.info;
            return (
              <div
                key={entry.id}
                data-log-kind={entry.kind}
                className={`px-2 py-1.5 rounded-md border border-l-[3px] flex items-start gap-1.5 ${meta.box}`}
              >
                <span className="mt-0.5">{meta.icon}</span>
                <div className="min-w-0 flex-1 leading-snug">
                  <span className="text-[9px] font-black uppercase tracking-wider opacity-75 mr-1">
                    [T{entry.turn} {meta.tag}]
                  </span>
                  <span>{entry.text}</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
