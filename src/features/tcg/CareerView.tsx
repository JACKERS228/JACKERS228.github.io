import React from 'react';
import {
  Award,
  BarChart3,
  BookOpen,
  Box,
  Coins,
  Layers,
  PackageOpen,
  Sparkles,
  Swords,
  Trophy,
} from 'lucide-react';
import { CardRenderer } from '../../components/cards/CardRenderer';
import { CurrencyAmount, CurrencyIcon } from '../../components/common/CurrencyBadge';
import { InfoTooltip } from '../../components/common/InfoTooltip';
import { normalizeCareerStats } from '../../data/normalizeWorld';
import { estimateBoxSetValue, estimateCardValue, estimatePackValue } from '../../engine/marketEngine';
import { calculateSetCompletion } from '../../engine/packEngine';
import { getActiveProfile } from '../../engine/profileEconomy';
import { useGameStore } from '../../store/useGameStore';
import type { BoardMode, CardKind } from '../../types';

const MODE_LABELS: Array<{ id: BoardMode; label: string; subtitle: string; color: string }> = [
  { id: 'lane_tcg', label: 'Lane TCG', subtitle: 'Field lanes & counter-strikes', color: '#38bdf8' },
  { id: 'active_bench', label: 'Active + Bench', subtitle: 'Active vanguard & tactical bench', color: '#f59e0b' },
  { id: 'party_rpg', label: 'Party RPG', subtitle: 'Pre-deployed squad combat', color: '#34d399' },
];

export const CareerView: React.FC = () => {
  const { activeWorld, setSubTab } = useGameStore();

  if (!activeWorld) return null;
  const { settings, studio, tcg } = activeWorld;
  const activeProfile = getActiveProfile(activeWorld);
  const career = normalizeCareerStats(activeProfile.careerStats, tcg.pullHistory.length);
  const primaryCurrency = settings.currencies[0];

  // 1. Collection Size & Catalog Coverage
  const totalCopiesOwned = tcg.collection.reduce((sum, e) => sum + e.quantity, 0);
  const uniqueOwnedVariants = tcg.collection.filter((e) => e.quantity > 0).length;
  const ownedEntityKeys = new Set(
    tcg.collection.filter((e) => e.quantity > 0).map((e) => `${e.cardKind}:${e.entityId}`)
  );
  const playableCatalogCount =
    studio.cards.length +
    (settings.featureToggles.pets ? studio.pets.filter((p) => p.usableAsTcgCard).length : 0) +
    (settings.featureToggles.equipment ? studio.equipment.filter((e) => e.usableAsTcgCard).length : 0) +
    (settings.featureToggles.instants !== false ? (studio.instants ?? []).length : 0);

  // 2. Total Collection Value (Cards + Graded Slabs + Sealed Packs & Boxes)
  const cardCollectionValue = tcg.collection.reduce((sum, entry) => {
    const unitVal = estimateCardValue(
      entry.cardKind,
      entry.entityId,
      entry.variationId,
      activeWorld,
      entry.promoStatBoosts,
      entry.grade
    );
    return sum + unitVal * entry.quantity;
  }, 0);

  const sealedPackValue = Object.entries(activeProfile.packInventory).reduce((sum, [packId, qty]) => {
    if (qty <= 0) return sum;
    const pack = tcg.boosterPacks.find((p) => p.id === packId);
    return sum + (pack ? estimatePackValue(pack, activeWorld) * qty : 0);
  }, 0);

  const sealedBoxValue = Object.entries(activeProfile.boxInventory).reduce((sum, [boxId, qty]) => {
    if (qty <= 0) return sum;
    const box = tcg.boxSets.find((b) => b.id === boxId);
    return sum + (box ? estimateBoxSetValue(box, activeWorld) * qty : 0);
  }, 0);

  const totalCollectionValue = cardCollectionValue + sealedPackValue + sealedBoxValue;

  // 3. Currency Spent Breakdown
  const spentEntries = settings.currencies
    .map((cur) => ({
      cur,
      amount: career.currencySpentById[cur.id] ?? 0,
    }))
    .filter((x) => x.amount > 0 || x.cur.id === primaryCurrency?.id);

  // 4. Games Won & Win Rate
  const winRatePct =
    career.gamesPlayed > 0 ? Math.round((career.gamesWonTotal / career.gamesPlayed) * 100) : 0;

  // 5. Completed Sets
  const setSummaries = settings.sets.map((st) => ({
    set: st,
    summary: calculateSetCompletion(st.id, studio, tcg.collection, settings, tcg.boosterPacks),
  }));
  const completedSetsCount = setSummaries.filter((x) => x.summary.isStandardComplete).length;
  const masterSetsCount = setSummaries.filter((x) => x.summary.isMasterComplete).length;

  // 6. Favorite Card (Most Used in Decks)
  interface DeckUsageAgg {
    key: string;
    cardKind: CardKind;
    entityId: string;
    variationId: string;
    totalCopiesInDecks: number;
    deckCount: number;
    deckNames: string[];
  }

  const usageMap = new Map<string, DeckUsageAgg>();
  for (const deck of tcg.decks) {
    const seenInDeck = new Set<string>();
    for (const ref of deck.cards) {
      const entityKey = `${ref.cardKind}:${ref.entityId}`;
      const prev = usageMap.get(entityKey);
      if (prev) {
        prev.totalCopiesInDecks += ref.count;
        if (!seenInDeck.has(entityKey)) {
          prev.deckCount += 1;
          prev.deckNames.push(deck.name);
        }
      } else {
        usageMap.set(entityKey, {
          key: entityKey,
          cardKind: ref.cardKind,
          entityId: ref.entityId,
          variationId: ref.variationId,
          totalCopiesInDecks: ref.count,
          deckCount: 1,
          deckNames: [deck.name],
        });
      }
      seenInDeck.add(entityKey);
    }
  }

  const resolveEntity = (kind: CardKind, id: string) => {
    if (kind === 'character') return studio.cards.find((c) => c.id === id);
    if (kind === 'pet') return studio.pets.find((p) => p.id === id);
    if (kind === 'instant') return (studio.instants ?? []).find((i) => i.id === id);
    return studio.equipment.find((e) => e.id === id);
  };

  const favoriteUsage = Array.from(usageMap.values())
    .filter((u) => Boolean(resolveEntity(u.cardKind, u.entityId)))
    .sort((a, b) => {
      if (b.totalCopiesInDecks !== a.totalCopiesInDecks) {
        return b.totalCopiesInDecks - a.totalCopiesInDecks;
      }
      return b.deckCount - a.deckCount;
    })[0];

  const favoriteEntity = favoriteUsage
    ? resolveEntity(favoriteUsage.cardKind, favoriteUsage.entityId)
    : undefined;

  return (
    <div className="space-y-6">
      {/* Hero Banner */}
      <div className="rounded-2xl bg-gradient-to-br from-[#161e31] via-[#131826] to-[#1a1328] border border-amber-500/30 p-6 shadow-2xl relative overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-4 relative z-10">
          <div className="flex items-center gap-4">
            <div
              className="w-14 h-14 rounded-2xl flex items-center justify-center font-black text-xl text-slate-950 shadow-lg border-2 border-white/20"
              style={{ backgroundColor: activeProfile.avatarColor || '#f59e0b' }}
            >
              <Trophy size={26} />
            </div>
            <div>
              <div className="text-[11px] font-bold uppercase tracking-widest text-amber-300">
                TCG Collector &amp; Duelist Profile
              </div>
              <h2 className="text-2xl font-black text-slate-100 flex items-center gap-2">
                {activeProfile.name}&apos;s Career
                <InfoTooltip text="Tracks cumulative TCG collection size, estimated market valuation, total currency spent, victories per battle mode, packs opened, set completion, and signature deck card." />
              </h2>
              <p className="text-xs text-slate-400">
                {tcg.decks.length} Built Deck(s) • {ownedEntityKeys.size}/{playableCatalogCount} Unique Studio Cards Discovered
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setSubTab('packs_open')}
              className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold inline-flex items-center gap-1.5"
            >
              <PackageOpen size={14} /> Open Packs
            </button>
            <button
              type="button"
              onClick={() => setSubTab('arena')}
              className="px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-extrabold inline-flex items-center gap-1.5"
            >
              <Swords size={14} /> Enter Arena
            </button>
          </div>
        </div>
      </div>

      {/* Primary KPI Strip */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {/* Collection Size */}
        <div className="rounded-2xl bg-[#131826] border border-slate-800 p-5 space-y-2 shadow-lg">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span className="font-semibold uppercase tracking-wider">Collection Size</span>
            <BookOpen size={16} className="text-sky-400" />
          </div>
          <div className="text-3xl font-black text-slate-100">{totalCopiesOwned.toLocaleString()} Cards</div>
          <div className="text-xs text-slate-400 flex flex-wrap gap-x-3 gap-y-1">
            <span>{uniqueOwnedVariants} Unique Variants</span>
            <span>•</span>
            <span>{ownedEntityKeys.size}/{playableCatalogCount} Catalog</span>
          </div>
        </div>

        {/* Total Collection Value */}
        <div className="rounded-2xl bg-[#131826] border border-amber-500/30 p-5 space-y-2 shadow-lg">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span className="font-semibold uppercase tracking-wider">Total Collection Value</span>
            <CurrencyIcon currency={primaryCurrency} size={16} />
          </div>
          <div className="text-3xl font-black text-amber-300">
            <CurrencyAmount currency={primaryCurrency} amount={totalCollectionValue.toLocaleString()} size={18} />
          </div>
          <div className="text-xs text-slate-400 flex flex-wrap gap-x-3 gap-y-1">
            <span>Cards: {cardCollectionValue.toLocaleString()}</span>
            <span>•</span>
            <span>Sealed: {(sealedPackValue + sealedBoxValue).toLocaleString()}</span>
          </div>
        </div>

        {/* Total Currency Spent */}
        <div className="rounded-2xl bg-[#131826] border border-rose-500/25 p-5 space-y-2 shadow-lg">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span className="font-semibold uppercase tracking-wider">Total Currency Spent</span>
            <Coins size={16} className="text-rose-400" />
          </div>
          <div className="text-3xl font-black text-rose-200">{career.totalCurrencySpent.toLocaleString()}</div>
          <div className="flex flex-wrap gap-2 pt-0.5">
            {spentEntries.map(({ cur, amount }) => (
              <span
                key={cur.id}
                className="px-2 py-0.5 rounded-full bg-slate-950 border border-slate-800 text-[11px]"
              >
                <CurrencyAmount currency={cur} amount={amount.toLocaleString()} useShortLabel size={11} />
              </span>
            ))}
          </div>
        </div>

        {/* Packs Opened */}
        <div className="rounded-2xl bg-[#131826] border border-purple-500/25 p-5 space-y-2 shadow-lg">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span className="font-semibold uppercase tracking-wider">Packs &amp; Boxes Opened</span>
            <PackageOpen size={16} className="text-purple-400" />
          </div>
          <div className="text-3xl font-black text-purple-200">{career.packsOpened.toLocaleString()} Packs</div>
          <div className="text-xs text-slate-400">
            +{career.boxesOpened.toLocaleString()} Collector Box Sets Unsealed
          </div>
        </div>

        {/* Completed Sets */}
        <div className="rounded-2xl bg-[#131826] border border-emerald-500/25 p-5 space-y-2 shadow-lg">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span className="font-semibold uppercase tracking-wider">Completed Sets</span>
            <Award size={16} className="text-emerald-400" />
          </div>
          <div className="text-3xl font-black text-emerald-300">
            {completedSetsCount} / {settings.sets.length}
          </div>
          <div className="text-xs text-slate-400">
            {masterSetsCount} Master Set(s) (100% Variations)
          </div>
        </div>

        {/* Total Wins */}
        <div className="rounded-2xl bg-[#131826] border border-sky-500/25 p-5 space-y-2 shadow-lg">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span className="font-semibold uppercase tracking-wider">TCG Arena Record</span>
            <Trophy size={16} className="text-sky-400" />
          </div>
          <div className="text-3xl font-black text-sky-200">{career.gamesWonTotal} Wins</div>
          <div className="text-xs text-slate-400">
            {career.gamesPlayed} Played ({winRatePct}% Win Rate) • AI: {career.gamesWonByOpponent.ai} / Local: {career.gamesWonByOpponent.hotseat}
          </div>
        </div>
      </div>

      {/* Bottom 2-Column Showcase: Mode Wins Breakdown + Favorite Card Spotlight */}
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Wins by Game Type + Set Progress */}
        <div className="lg:col-span-7 space-y-5">
          <div className="rounded-2xl bg-[#131826] border border-slate-800 p-5 space-y-4">
            <h3 className="text-sm font-bold text-slate-100 flex items-center gap-2 border-b border-slate-800 pb-2.5">
              <BarChart3 size={16} className="text-amber-400" /> Games Won by Game Type
            </h3>
            <div className="space-y-3">
              {MODE_LABELS.map((mode) => {
                const wins = career.gamesWonByMode[mode.id] ?? 0;
                const pct =
                  career.gamesWonTotal > 0 ? Math.round((wins / career.gamesWonTotal) * 100) : 0;
                return (
                  <div key={mode.id} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <div>
                        <span className="font-bold text-slate-100">{mode.label}</span>
                        <span className="text-[11px] text-slate-400 ml-2">{mode.subtitle}</span>
                      </div>
                      <span className="font-black text-sm" style={{ color: mode.color }}>
                        {wins} {wins === 1 ? 'Win' : 'Wins'}
                      </span>
                    </div>
                    <div className="h-2.5 rounded-full bg-slate-950 border border-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{ width: `${Math.max(wins > 0 ? 8 : 0, pct)}%`, backgroundColor: mode.color }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="rounded-2xl bg-[#131826] border border-slate-800 p-5 space-y-3">
            <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
              <h3 className="text-sm font-bold text-slate-100 flex items-center gap-2">
                <Box size={16} className="text-emerald-400" /> Set Completion Overview
              </h3>
              <button
                type="button"
                onClick={() => setSubTab('sets_tracker')}
                className="text-[11px] text-sky-300 hover:underline font-semibold"
              >
                Open Sets Tracker &rarr;
              </button>
            </div>
            {setSummaries.length === 0 ? (
              <div className="text-xs text-slate-500 py-4 text-center">No sets configured in Settings yet.</div>
            ) : (
              <div className="grid sm:grid-cols-2 gap-3">
                {setSummaries.map(({ set, summary }) => {
                  const pct =
                    summary.totalItems > 0
                      ? Math.round((summary.ownedUniqueCount / summary.totalItems) * 100)
                      : 0;
                  return (
                    <div key={set.id} className="p-3 rounded-xl bg-slate-950/70 border border-slate-800 space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold text-slate-100 truncate">{set.name}</span>
                        <span
                          className={`text-[10px] font-extrabold px-1.5 py-0.5 rounded ${
                            summary.isStandardComplete
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : 'bg-slate-800 text-slate-300'
                          }`}
                        >
                          {summary.isStandardComplete ? 'COMPLETE' : `${pct}%`}
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-slate-900 overflow-hidden">
                        <div
                          className="h-full"
                          style={{
                            width: `${pct}%`,
                            backgroundColor: summary.isStandardComplete ? '#22c55e' : set.color,
                          }}
                        />
                      </div>
                      <div className="text-[10px] text-slate-400">
                        {summary.ownedUniqueCount} / {summary.totalItems} Standard • {summary.ownedMasterSlots} / {summary.totalMasterSlots} Master
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Favorite Card Spotlight */}
        <div className="lg:col-span-5 rounded-2xl bg-gradient-to-b from-[#161c2e] to-[#111625] border border-amber-500/35 p-5 flex flex-col items-center gap-4 shadow-xl">
          <div className="w-full flex items-center justify-between border-b border-slate-800 pb-2.5">
            <h3 className="text-sm font-bold text-amber-300 flex items-center gap-2">
              <Sparkles size={16} /> Favorite Card (Most Used in Decks)
            </h3>
            <button
              type="button"
              onClick={() => setSubTab('decks')}
              className="text-[11px] text-sky-300 hover:underline font-semibold"
            >
              Decks &rarr;
            </button>
          </div>

          {favoriteUsage && favoriteEntity ? (
            <>
              <CardRenderer
                world={activeWorld}
                kind={favoriteUsage.cardKind}
                entity={favoriteEntity}
                variationId={favoriteUsage.variationId}
                size="md"
              />
              <div className="w-full grid grid-cols-2 gap-2.5 text-center text-xs">
                <div className="p-2.5 rounded-xl bg-slate-950/80 border border-slate-800">
                  <div className="text-[10px] text-slate-400">Total Copies in Decks</div>
                  <div className="text-lg font-black text-amber-300">
                    {favoriteUsage.totalCopiesInDecks}×
                  </div>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-950/80 border border-slate-800">
                  <div className="text-[10px] text-slate-400">Featured In</div>
                  <div className="text-lg font-black text-sky-300">
                    {favoriteUsage.deckCount} {favoriteUsage.deckCount === 1 ? 'Deck' : 'Decks'}
                  </div>
                </div>
              </div>
              <div className="w-full text-[11px] text-slate-400 text-center">
                Decks: <span className="text-slate-200">{favoriteUsage.deckNames.join(', ')}</span>
              </div>
            </>
          ) : (
            <div className="py-16 text-center space-y-3 text-xs text-slate-400">
              <Layers size={30} className="mx-auto text-slate-600" />
              <div>Build a TCG Deck to crown your most-played Signature Card!</div>
              <button
                type="button"
                onClick={() => setSubTab('decks')}
                className="px-4 py-2 rounded-lg bg-amber-500 text-slate-950 font-bold"
              >
                Go to Deck Builder
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
