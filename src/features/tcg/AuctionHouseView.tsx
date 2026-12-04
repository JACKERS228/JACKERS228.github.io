import React, { useEffect, useState } from 'react';
import {
  ArrowLeftRight,
  Box,
  Clock,
  Gavel,
  Handshake,
  Layers,
  Package,
  Plus,
  RefreshCw,
  ScrollText,
  ShoppingBag,
  Sparkles,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { CardRenderer } from '../../components/cards/CardRenderer';
import { GradedCardSlab } from '../../components/cards/GradedCardSlab';
import { CurrencyIcon } from '../../components/common/CurrencyBadge';
import { InfoTooltip } from '../../components/common/InfoTooltip';
import { ArtworkDisplay } from '../../components/media/MediaDisplay';
import {
  estimateAssetListValue,
  estimateBoxSetValue,
  estimateCardValue,
  estimatePackValue,
  formatAssetSpecLabel,
  formatCardEntryDisplayName,
  NPC_PERSONALITY_LABELS,
} from '../../engine/marketEngine';
import { getActiveProfile } from '../../engine/profileEconomy';
import { useGameStore } from '../../store/useGameStore';
import type { CardKind, MarketAssetSpec, MarketItemType, MarketListing } from '../../types';

interface MarketDealModalInfo {
  title: string;
  subtitle?: string;
  isError?: boolean;
  currencySummary?: Array<{ label: string; currencyId: string; amount: number; sign: '+' | '-' }>;
  details?: string[];
}

export const AuctionHouseView: React.FC = () => {
  const {
    activeWorld,
    refreshMarketListings,
    buyMarketListing,
    submitHaggleOffer,
    placeMarketBid,
    createPlayerMarketListing,
    cancelPlayerMarketListing,
    advanceAuctionRound,
    createPlayerTradeRequest,
    cancelPlayerTradeRequest,
    fulfillTradeRequest,
  } = useGameStore();

  const [subTab, setSubTab] = useState<'browse' | 'trade' | 'sell' | 'log'>('browse');
  const [filterType, setFilterType] = useState<'all' | MarketItemType>('all');
  const [haggleTargetId, setHaggleTargetId] = useState<string | null>(null);
  const [haggleOffer, setHaggleOffer] = useState(50);
  const [bidDrafts, setBidDrafts] = useState<Record<string, number>>({});
  const [dealModal, setDealModal] = useState<MarketDealModalInfo | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Player Sell Form (Single Multi-Copy or Bundle Lot)
  const [sellLotKind, setSellLotKind] = useState<'single' | 'bundle'>('single');
  const [sellType, setSellType] = useState<'card' | 'booster_pack' | 'box_set'>('card');
  const [sellCardEntryId, setSellCardEntryId] = useState('');
  const [sellPackId, setSellPackId] = useState('');
  const [sellBoxId, setSellBoxId] = useState('');
  const [sellQty, setSellQty] = useState(1);
  const [bundleItems, setBundleItems] = useState<MarketAssetSpec[]>([]);
  const [bundleTitle, setBundleTitle] = useState('');
  const [sellMode, setSellMode] = useState<'fixed' | 'auction'>('fixed');
  const [sellPrice, setSellPrice] = useState(100);
  const [sellCurrencyId, setSellCurrencyId] = useState('');

  // Trade Request Builder State
  const [offerPickKind, setOfferPickKind] = useState<'card' | 'booster_pack' | 'box_set'>('card');
  const [offerCardEntryId, setOfferCardEntryId] = useState('');
  const [offerPackId, setOfferPackId] = useState('');
  const [offerBoxId, setOfferBoxId] = useState('');
  const [offerQty, setOfferQty] = useState(1);
  const [tradeOfferedItems, setTradeOfferedItems] = useState<MarketAssetSpec[]>([]);
  const [tradeOfferCurrencyId, setTradeOfferCurrencyId] = useState('');
  const [tradeOfferCurrencyAmt, setTradeOfferCurrencyAmt] = useState(0);

  const [seekPickKind, setSeekPickKind] = useState<'card' | 'booster_pack' | 'box_set'>('card');
  const [seekCardKey, setSeekCardKey] = useState('');
  const [seekVariationId, setSeekVariationId] = useState('');
  const [seekPackId, setSeekPackId] = useState('');
  const [seekBoxId, setSeekBoxId] = useState('');
  const [seekQty, setSeekQty] = useState(1);
  const [tradeRequestedItems, setTradeRequestedItems] = useState<MarketAssetSpec[]>([]);
  const [tradeSeekCurrencyId, setTradeSeekCurrencyId] = useState('');
  const [tradeSeekCurrencyAmt, setTradeSeekCurrencyAmt] = useState(0);
  const [tradeNote, setTradeNote] = useState('');

  useEffect(() => {
    if (activeWorld && (activeWorld.tcg.market?.listings.length ?? 0) === 0) {
      refreshMarketListings(8, true);
    }
  }, [activeWorld?.id]);

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  if (!activeWorld) return null;
  const { settings, studio, tcg } = activeWorld;
  const activeProfile = getActiveProfile(activeWorld);
  const market = tcg.market ?? { listings: [], tradeRequests: [], activityLog: [] };
  const tradeRequests = market.tradeRequests ?? [];
  const marketCfg = settings.marketConfig ?? {
    cooldownEnabled: true,
    refreshCooldownSeconds: 30,
    advanceCooldownSeconds: 15,
  };

  const refreshRemainingSec = marketCfg.cooldownEnabled
    ? Math.max(
        0,
        marketCfg.refreshCooldownSeconds -
          Math.floor((nowMs - (market.lastRefreshAt ?? 0)) / 1000)
      )
    : 0;
  const advanceRemainingSec = marketCfg.cooldownEnabled
    ? Math.max(
        0,
        marketCfg.advanceCooldownSeconds -
          Math.floor((nowMs - (market.lastAdvanceAt ?? 0)) / 1000)
      )
    : 0;

  const currencyIdDefault = sellCurrencyId || settings.currencies[0]?.id || 'cur_gold';
  const offerCurIdDefault = tradeOfferCurrencyId || settings.currencies[0]?.id || 'cur_gold';
  const seekCurIdDefault = tradeSeekCurrencyId || settings.currencies[0]?.id || 'cur_gold';
  const curDef = (cid?: string) => settings.currencies.find((c) => c.id === cid) ?? settings.currencies[0];
  const curName = (cid?: string) => settings.currencies.find((c) => c.id === cid)?.name ?? 'Coins';

  const haggleListing = haggleTargetId
    ? market.listings.find((l) => l.id === haggleTargetId)
    : undefined;

  const openDealModal = (
    title: string,
    options?: {
      subtitle?: string;
      isError?: boolean;
      currencySummary?: Array<{ label: string; currencyId: string; amount: number; sign: '+' | '-' }>;
      details?: string[];
    }
  ) => {
    setDealModal({
      title,
      subtitle: options?.subtitle,
      isError: options?.isError,
      currencySummary: options?.currencySummary,
      details: options?.details,
    });
  };

  const notify = (text: string, isError = false) =>
    openDealModal(isError ? 'Market Notice' : 'Market Update', {
      subtitle: text,
      isError,
    });

  const resolveListingDisplay = (l: MarketListing) => {
    if (l.itemType === 'bundle') {
      const totalItems = (l.bundleItems ?? []).reduce((sum, x) => sum + x.quantity, 0);
      return {
        title: l.bundleTitle || `Collector's Bundle (${totalItems} items)`,
        sub: `${totalItems} Bundled Items`,
        accent: '#f59e0b',
      };
    }
    if (l.itemType === 'booster_pack') {
      const p = tcg.boosterPacks.find((x) => x.id === l.packId);
      return {
        title: p?.name ?? 'Booster Pack',
        sub: `${p?.cardsPerPack ?? 5} Cards Pack${l.quantity > 1 ? ` • Qty ×${l.quantity}` : ''}`,
        image: p?.wrapperImage,
        accent: p?.accentColor ?? '#38bdf8',
      };
    }
    if (l.itemType === 'box_set') {
      const b = tcg.boxSets.find((x) => x.id === l.boxId);
      return {
        title: b?.name ?? 'Collector Box Set',
        sub: `Sealed Box Set${l.quantity > 1 ? ` • Qty ×${l.quantity}` : ''}`,
        image: b?.boxImage,
        accent: b?.accentColor ?? '#f59e0b',
      };
    }
    const entity =
      l.cardKind === 'character'
        ? studio.cards.find((c) => c.id === l.entityId)
        : l.cardKind === 'pet'
          ? studio.pets.find((p) => p.id === l.entityId)
          : l.cardKind === 'instant'
            ? (studio.instants ?? []).find((i) => i.id === l.entityId)
            : studio.equipment.find((e) => e.id === l.entityId);
    const varDef = settings.variations.find((v) => v.id === l.variationId);
    const gradeTag = l.grade ? ` • ★ ${l.grade.shortLabel} ${l.grade.gradeNumber}` : '';
    return {
      title: entity?.name ?? 'Card',
      sub: `${varDef?.name ?? 'Standard'}${l.promoLabel ? ` • ${l.promoLabel}` : ''}${gradeTag}${l.quantity > 1 ? ` • Qty ×${l.quantity}` : ''}`,
      entity,
      accent: l.grade?.color ?? varDef?.color ?? '#38bdf8',
    };
  };

  const filteredListings = market.listings.filter(
    (l) => filterType === 'all' || l.itemType === filterType
  );

  // Selected inventory item helpers
  const selectedSellCard = tcg.collection.find((e) => e.id === sellCardEntryId) ?? tcg.collection[0];
  const selectedSellPackId = sellPackId || tcg.boosterPacks[0]?.id || '';
  const selectedSellBoxId = sellBoxId || tcg.boxSets[0]?.id || '';

  const maxOwnedSingleQty = (() => {
    if (sellType === 'card') return Math.max(1, selectedSellCard?.quantity ?? 1);
    if (sellType === 'booster_pack') return Math.max(1, activeProfile.packInventory[selectedSellPackId] ?? 1);
    return Math.max(1, activeProfile.boxInventory[selectedSellBoxId] ?? 1);
  })();
  const clampedSellQty = Math.max(1, Math.min(maxOwnedSingleQty, sellQty));

  const getSuggestedSellEstimate = () => {
    if (sellLotKind === 'bundle') {
      return Math.max(10, estimateAssetListValue(bundleItems, activeWorld));
    }
    if (sellType === 'card' && selectedSellCard) {
      return (
        estimateCardValue(
          selectedSellCard.cardKind,
          selectedSellCard.entityId,
          selectedSellCard.variationId,
          activeWorld,
          selectedSellCard.promoStatBoosts,
          selectedSellCard.grade
        ) * clampedSellQty
      );
    }
    if (sellType === 'booster_pack' && selectedSellPackId) {
      const p = tcg.boosterPacks.find((x) => x.id === selectedSellPackId);
      return (p ? estimatePackValue(p, activeWorld) : 80) * clampedSellQty;
    }
    if (sellType === 'box_set' && selectedSellBoxId) {
      const b = tcg.boxSets.find((x) => x.id === selectedSellBoxId);
      return (b ? estimateBoxSetValue(b, activeWorld) : 250) * clampedSellQty;
    }
    return 100;
  };

  const addCurrentSellItemToBundle = () => {
    const qty = clampedSellQty;
    let spec: MarketAssetSpec | null = null;
    if (sellType === 'card' && selectedSellCard) {
      spec = {
        itemType: 'card',
        cardKind: selectedSellCard.cardKind,
        entityId: selectedSellCard.entityId,
        variationId: selectedSellCard.variationId,
        setId: selectedSellCard.setId,
        promoStatBoosts: selectedSellCard.promoStatBoosts,
        promoLabel: selectedSellCard.promoLabel,
        grade: selectedSellCard.grade,
        quantity: qty,
      };
    } else if (sellType === 'booster_pack' && selectedSellPackId) {
      spec = { itemType: 'booster_pack', packId: selectedSellPackId, quantity: qty };
    } else if (sellType === 'box_set' && selectedSellBoxId) {
      spec = { itemType: 'box_set', boxId: selectedSellBoxId, quantity: qty };
    }
    if (!spec) {
      notify('Select a valid item from your inventory first.', true);
      return;
    }
    setBundleItems((prev) => [...prev, spec!]);
  };

  const handleCreateListing = () => {
    const est = getSuggestedSellEstimate();
    if (sellLotKind === 'bundle') {
      if (bundleItems.length === 0) {
        notify('Add at least one card, pack, or box to your bundle lot.', true);
        return;
      }
      const res = createPlayerMarketListing({
        itemType: 'bundle',
        bundleTitle: bundleTitle.trim() || `${activeProfile.name}'s Bundle Lot (${bundleItems.reduce((s, x) => s + x.quantity, 0)} items)`,
        bundleItems,
        quantity: 1,
        listingMode: sellMode,
        currencyId: currencyIdDefault,
        estimatedValue: est,
        askingPrice: Math.max(1, sellPrice),
        buyoutPrice: sellMode === 'auction' ? Math.round(sellPrice * 1.55) : sellPrice,
        currentBid: sellMode === 'auction' ? Math.max(1, sellPrice) : 0,
        roundsRemaining: sellMode === 'auction' ? 3 : 0,
      });
      if (res.ok) {
        setBundleItems([]);
        setBundleTitle('');
      }
      notify(res.ok ? 'Listed your Bundle Lot on the Auction House!' : res.error ?? 'Failed.', !res.ok);
      return;
    }

    if (sellType === 'card') {
      if (!selectedSellCard) {
        notify('You have no cards in your collection to list.', true);
        return;
      }
      const perUnitEst = Math.max(1, Math.round(est / clampedSellQty));
      const perUnitAsking = Math.max(1, Math.round(sellPrice / clampedSellQty));
      const res = createPlayerMarketListing({
        itemType: 'card',
        cardKind: selectedSellCard.cardKind,
        entityId: selectedSellCard.entityId,
        variationId: selectedSellCard.variationId,
        setId: selectedSellCard.setId,
        promoStatBoosts: selectedSellCard.promoStatBoosts,
        promoLabel: selectedSellCard.promoLabel,
        grade: selectedSellCard.grade,
        quantity: clampedSellQty,
        listingMode: sellMode,
        currencyId: currencyIdDefault,
        estimatedValue: perUnitEst,
        askingPrice: perUnitAsking,
        buyoutPrice: sellMode === 'auction' ? Math.round(perUnitAsking * 1.6) : perUnitAsking,
        currentBid: sellMode === 'auction' ? Math.max(1, sellPrice) : 0,
        roundsRemaining: sellMode === 'auction' ? 3 : 0,
      });
      notify(res.ok ? `Listed ${clampedSellQty}× card on the Auction House!` : res.error ?? 'Failed.', !res.ok);
    } else if (sellType === 'booster_pack') {
      if (!selectedSellPackId) return;
      const perUnitEst = Math.max(1, Math.round(est / clampedSellQty));
      const perUnitAsking = Math.max(1, Math.round(sellPrice / clampedSellQty));
      const res = createPlayerMarketListing({
        itemType: 'booster_pack',
        packId: selectedSellPackId,
        quantity: clampedSellQty,
        listingMode: sellMode,
        currencyId: currencyIdDefault,
        estimatedValue: perUnitEst,
        askingPrice: perUnitAsking,
        buyoutPrice: sellMode === 'auction' ? Math.round(perUnitAsking * 1.5) : perUnitAsking,
        currentBid: sellMode === 'auction' ? Math.max(1, sellPrice) : 0,
        roundsRemaining: sellMode === 'auction' ? 3 : 0,
      });
      notify(res.ok ? `Listed ${clampedSellQty}× Booster Pack on the market!` : res.error ?? 'Failed.', !res.ok);
    } else {
      if (!selectedSellBoxId) return;
      const perUnitEst = Math.max(1, Math.round(est / clampedSellQty));
      const perUnitAsking = Math.max(1, Math.round(sellPrice / clampedSellQty));
      const res = createPlayerMarketListing({
        itemType: 'box_set',
        boxId: selectedSellBoxId,
        quantity: clampedSellQty,
        listingMode: sellMode,
        currencyId: currencyIdDefault,
        estimatedValue: perUnitEst,
        askingPrice: perUnitAsking,
        buyoutPrice: sellMode === 'auction' ? Math.round(perUnitAsking * 1.5) : perUnitAsking,
        currentBid: sellMode === 'auction' ? Math.max(1, sellPrice) : 0,
        roundsRemaining: sellMode === 'auction' ? 3 : 0,
      });
      notify(res.ok ? `Listed ${clampedSellQty}× Box Set on the market!` : res.error ?? 'Failed.', !res.ok);
    }
  };

  // All Studio cards selectable in Trade Request Seek dropdown
  const studioSeekCards: Array<{ key: string; cardKind: CardKind; entityId: string; label: string }> = [
    ...studio.cards.map((c) => ({ key: `character:${c.id}`, cardKind: 'character' as const, entityId: c.id, label: `Character: ${c.name}` })),
    ...studio.pets.filter((p) => p.usableAsTcgCard).map((p) => ({ key: `pet:${p.id}`, cardKind: 'pet' as const, entityId: p.id, label: `Companion: ${p.name}` })),
    ...studio.equipment.filter((e) => e.usableAsTcgCard).map((e) => ({ key: `equipment:${e.id}`, cardKind: 'equipment' as const, entityId: e.id, label: `Equip: ${e.name}` })),
    ...(studio.instants ?? []).map((i) => ({ key: `instant:${i.id}`, cardKind: 'instant' as const, entityId: i.id, label: `Instant: ${i.name}` })),
  ];
  const selectedSeekCard = studioSeekCards.find((x) => x.key === seekCardKey) ?? studioSeekCards[0];
  const selectedSeekVar = seekVariationId || settings.variations[0]?.id || 'var_std';
  const selectedOfferCard = tcg.collection.find((e) => e.id === offerCardEntryId) ?? tcg.collection[0];
  const selectedOfferPackId = offerPackId || tcg.boosterPacks[0]?.id || '';
  const selectedOfferBoxId = offerBoxId || tcg.boxSets[0]?.id || '';
  const selectedSeekPackId = seekPackId || tcg.boosterPacks[0]?.id || '';
  const selectedSeekBoxId = seekBoxId || tcg.boxSets[0]?.id || '';

  const addTradeOfferSpec = () => {
    const qty = Math.max(1, offerQty);
    let spec: MarketAssetSpec | null = null;
    if (offerPickKind === 'card' && selectedOfferCard) {
      spec = {
        itemType: 'card',
        cardKind: selectedOfferCard.cardKind,
        entityId: selectedOfferCard.entityId,
        variationId: selectedOfferCard.variationId,
        setId: selectedOfferCard.setId,
        promoStatBoosts: selectedOfferCard.promoStatBoosts,
        promoLabel: selectedOfferCard.promoLabel,
        grade: selectedOfferCard.grade,
        quantity: Math.min(qty, selectedOfferCard.quantity),
      };
    } else if (offerPickKind === 'booster_pack' && selectedOfferPackId) {
      spec = { itemType: 'booster_pack', packId: selectedOfferPackId, quantity: qty };
    } else if (offerPickKind === 'box_set' && selectedOfferBoxId) {
      spec = { itemType: 'box_set', boxId: selectedOfferBoxId, quantity: qty };
    }
    if (!spec) {
      notify('No owned item selected to offer.', true);
      return;
    }
    setTradeOfferedItems((prev) => [...prev, spec!]);
  };

  const addTradeSeekSpec = () => {
    const qty = Math.max(1, seekQty);
    let spec: MarketAssetSpec | null = null;
    if (seekPickKind === 'card' && selectedSeekCard) {
      spec = {
        itemType: 'card',
        cardKind: selectedSeekCard.cardKind,
        entityId: selectedSeekCard.entityId,
        variationId: selectedSeekVar,
        quantity: qty,
      };
    } else if (seekPickKind === 'booster_pack' && selectedSeekPackId) {
      spec = { itemType: 'booster_pack', packId: selectedSeekPackId, quantity: qty };
    } else if (seekPickKind === 'box_set' && selectedSeekBoxId) {
      spec = { itemType: 'box_set', boxId: selectedSeekBoxId, quantity: qty };
    }
    if (!spec) {
      notify('Select a target card, pack, or box set to request.', true);
      return;
    }
    setTradeRequestedItems((prev) => [...prev, spec!]);
  };

  const handleSubmitTradeRequest = () => {
    const res = createPlayerTradeRequest({
      offeredItems: tradeOfferedItems,
      offeredCurrencyId: tradeOfferCurrencyAmt > 0 ? offerCurIdDefault : undefined,
      offeredCurrencyAmount: tradeOfferCurrencyAmt > 0 ? tradeOfferCurrencyAmt : undefined,
      requestedItems: tradeRequestedItems,
      requestedCurrencyId: tradeSeekCurrencyAmt > 0 ? seekCurIdDefault : undefined,
      requestedCurrencyAmount: tradeSeekCurrencyAmt > 0 ? tradeSeekCurrencyAmt : undefined,
      note: tradeNote.trim() || undefined,
      roundsRemaining: 4,
    });
    if (res.ok) {
      setTradeOfferedItems([]);
      setTradeRequestedItems([]);
      setTradeOfferCurrencyAmt(0);
      setTradeSeekCurrencyAmt(0);
      setTradeNote('');
      notify('Trade request posted! NPC merchants or other profiles can fulfill it.');
    } else {
      notify(res.error ?? 'Could not post trade request.', true);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-100 flex items-center gap-2">
            <Gavel size={20} className="text-amber-400" /> Market
            <InfoTooltip text="Buy, bid, haggle, trade requests, or auction multi-card bundles with NPCs and player profiles." />
          </h2>
          <p className="text-xs text-slate-400">
            Buy, bid, haggle, trade requests, and auction bundles.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={advanceRemainingSec > 0}
            title="Advance auction rounds, resolve bids, and refresh NPC trade activity"
            onClick={() => {
              const res = advanceAuctionRound();
              if (!res.ok) {
                openDealModal('Auction Cooldown', {
                  subtitle: `Advance Round cooling down (${res.remainingSec ?? advanceRemainingSec}s left).`,
                  isError: true,
                });
                return;
              }
              const revEntries = Object.entries(res.revenueByCurrency ?? {})
                .filter(([, amt]) => amt > 0)
                .map(([cid, amt]) => ({
                  label: 'Earned from Player Sales',
                  currencyId: cid,
                  amount: amt,
                  sign: '+' as const,
                }));
              openDealModal('Auction & Trade Round Completed', {
                subtitle:
                  revEntries.length > 0
                    ? `Sales settled & ${res.events.length} market event(s) resolved!`
                    : res.events.length > 0
                      ? `${res.events.length} market event(s) resolved this round.`
                      : 'Bids, player listings, and NPC trade offers were evaluated.',
                currencySummary: revEntries,
                details: res.events,
              });
            }}
            className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-800 disabled:text-slate-500 disabled:cursor-not-allowed text-xs font-extrabold text-white inline-flex items-center gap-1.5"
          >
            <Clock size={13} />{' '}
            {advanceRemainingSec > 0 ? `Advance (${advanceRemainingSec}s)` : 'Advance Round'}
          </button>
          <button
            type="button"
            disabled={refreshRemainingSec > 0}
            title="Generate fresh NPC market listings and trade offers (cooldown configurable in Settings -> Economy)"
            onClick={() => {
              const res = refreshMarketListings(8, false);
              if (!res.ok) {
                notify(`Market Refresh cooling down (${res.remainingSec ?? refreshRemainingSec}s left).`, true);
                return;
              }
              notify('New NPC merchants arrived with fresh listings & trade requests!');
            }}
            className="px-3.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-45 disabled:cursor-not-allowed border border-slate-700 text-xs font-semibold text-slate-200 inline-flex items-center gap-1.5"
          >
            <RefreshCw size={13} />{' '}
            {refreshRemainingSec > 0 ? `Refresh (${refreshRemainingSec}s)` : 'Refresh'}
          </button>
        </div>
      </div>

      {/* Top banner replaced by informative Deal & Transaction Summary Modal */}

      {/* Sub-navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap bg-[#131826] p-1 rounded-xl border border-slate-800 text-xs">
          {[
            { id: 'browse' as const, label: `Browse (${market.listings.length})`, icon: ShoppingBag },
            { id: 'trade' as const, label: `Trades (${tradeRequests.length})`, icon: ArrowLeftRight },
            { id: 'sell' as const, label: 'Sell & Auction', icon: Tag },
            { id: 'log' as const, label: `Activity (${market.activityLog.length})`, icon: ScrollText },
          ].map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSubTab(tab.id)}
                className={`px-3.5 py-1.5 rounded-lg font-semibold inline-flex items-center gap-1.5 ${
                  subTab === tab.id ? 'bg-amber-500 text-slate-950' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Icon size={13} /> {tab.label}
              </button>
            );
          })}
        </div>

        {subTab === 'browse' && (
          <div className="flex flex-wrap gap-1.5 text-xs">
            {(['all', 'card', 'bundle', 'booster_pack', 'box_set'] as const).map((tp) => (
              <button
                key={tp}
                type="button"
                onClick={() => setFilterType(tp)}
                className={`px-2.5 py-1 rounded-lg border font-semibold ${
                  filterType === tp
                    ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                    : 'bg-slate-950 border-slate-800 text-slate-400'
                }`}
              >
                {tp === 'all'
                  ? 'All'
                  : tp === 'card'
                    ? 'Cards'
                    : tp === 'bundle'
                      ? 'Bundles'
                      : tp === 'booster_pack'
                        ? 'Booster Packs'
                        : 'Box Sets'}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* BROWSE & HAGGLE */}
      {subTab === 'browse' && (
        <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-5 pt-1">
          {filteredListings.map((listing) => {
            const disp = resolveListingDisplay(listing);
            const cLabel = curName(listing.currencyId);
            const totalAsking = listing.askingPrice * listing.quantity;
            const bidMin = listing.currentBid + 5;
            const bidVal = bidDrafts[listing.id] ?? bidMin;
            const isPlayerSeller = listing.sellerType === 'player';

            return (
              <div
                key={listing.id}
                className="rounded-2xl bg-[#131826] border border-slate-800 p-4 flex flex-col justify-between gap-3.5 shadow-xl"
              >
                <div className="flex items-start justify-between gap-2 border-b border-slate-800/80 pb-2.5">
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-slate-100 truncate">{disp.title}</div>
                    <div className="text-[11px] text-slate-400">{disp.sub}</div>
                  </div>
                  <div className="flex flex-col items-end gap-1 shrink-0">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        isPlayerSeller
                          ? 'bg-sky-500/20 border border-sky-400/50 text-sky-200'
                          : 'bg-purple-500/20 border border-purple-400/40 text-purple-200'
                      }`}
                    >
                      {listing.sellerName}
                      {listing.npcProfile && ` (${NPC_PERSONALITY_LABELS[listing.npcProfile.personality]})`}
                    </span>
                    <span className="text-[10px] text-slate-400 inline-flex items-center gap-1">
                      Est. Val: <CurrencyIcon currency={curDef(listing.currencyId)} size={10} />{' '}
                      <strong className="text-emerald-300">{listing.estimatedValue * listing.quantity}</strong> {cLabel}
                    </span>
                  </div>
                </div>

                {/* Visual Preview */}
                <div className="flex justify-center py-1">
                  {listing.itemType === 'bundle' ? (
                    <div className="w-full rounded-xl bg-slate-950/90 border border-amber-500/30 p-3 space-y-2">
                      <div className="flex items-center justify-between text-[11px] font-bold text-amber-300">
                        <span className="inline-flex items-center gap-1.5">
                          <Layers size={13} /> BUNDLE LOT CONTENTS
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-[10px]">
                          {(listing.bundleItems ?? []).reduce((s, x) => s + x.quantity, 0)} Items
                        </span>
                      </div>
                      <div className="space-y-1 max-h-36 overflow-y-auto pr-1">
                        {(listing.bundleItems ?? []).map((spec, idx) => (
                          <div
                            key={idx}
                            className="px-2 py-1 rounded bg-slate-900 border border-slate-800 text-[11px] text-slate-200 truncate"
                            title={formatAssetSpecLabel(spec, activeWorld)}
                          >
                            {formatAssetSpecLabel(spec, activeWorld)}
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : listing.itemType === 'card' && disp.entity ? (
                    <div className="relative">
                      {listing.grade ? (
                        <GradedCardSlab
                          world={activeWorld}
                          kind={listing.cardKind!}
                          entity={disp.entity}
                          grade={listing.grade}
                          variationId={listing.variationId}
                          setIdOverride={listing.setId}
                          promoStatBoosts={listing.promoStatBoosts}
                          promoLabel={listing.promoLabel}
                          size="sm"
                        />
                      ) : (
                        <CardRenderer
                          world={activeWorld}
                          kind={listing.cardKind!}
                          entity={disp.entity}
                          variationId={listing.variationId}
                          setIdOverride={listing.setId}
                          promoStatBoosts={listing.promoStatBoosts}
                          promoLabel={listing.promoLabel}
                          quantityBadge={listing.quantity > 1 ? listing.quantity : undefined}
                          size="sm"
                        />
                      )}
                    </div>
                  ) : (
                    <div
                      className="w-44 h-44 rounded-xl overflow-hidden border-2 relative bg-slate-950"
                      style={{ borderColor: disp.accent }}
                    >
                      <ArtworkDisplay
                        image={disp.image}
                        name={disp.title}
                        accentColor={disp.accent}
                        fallbackIcon={{ kind: 'lucide', value: listing.itemType === 'box_set' ? 'Box' : 'Package' }}
                      />
                      {listing.quantity > 1 && (
                        <div className="absolute top-2 right-2 px-2 py-0.5 rounded-full bg-amber-500 text-slate-950 text-[11px] font-extrabold shadow">
                          x{listing.quantity}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {listing.npcProfile && (
                  <div className="text-[11px] italic text-slate-400 bg-slate-950/60 border border-slate-800 rounded-lg px-2.5 py-1.5">
                    &ldquo;{listing.haggleHistory?.[listing.haggleHistory.length - 1]?.message ?? listing.npcProfile.quote}&rdquo;
                  </div>
                )}

                {/* Action Footer */}
                <div className="space-y-2 border-t border-slate-800/80 pt-2.5 text-xs">
                  {listing.listingMode === 'fixed' ? (
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <div className="text-[10px] text-slate-400">Asking Price</div>
                        <div className="text-base font-black text-amber-300 inline-flex items-center gap-1.5">
                          <CurrencyIcon currency={curDef(listing.currencyId)} size={14} />
                          {totalAsking} {cLabel}
                        </div>
                      </div>
                      {isPlayerSeller ? (
                        <button
                          type="button"
                          onClick={() => {
                            cancelPlayerMarketListing(listing.id);
                            notify('Listing cancelled and returned to inventory.');
                          }}
                          className="px-3 py-1.5 rounded-lg bg-rose-950/70 hover:bg-rose-900 border border-rose-500/40 text-xs font-semibold text-rose-200"
                        >
                          Cancel Listing
                        </button>
                      ) : (
                        <div className="flex gap-1.5">
                          {!listing.haggleLocked && (
                            <button
                              type="button"
                              onClick={() => {
                                setHaggleTargetId(listing.id);
                                setHaggleOffer(Math.max(5, Math.round(listing.askingPrice * 0.85)));
                              }}
                              className="px-3 py-1.5 rounded-lg bg-purple-600/30 hover:bg-purple-600/50 border border-purple-400/50 text-purple-100 font-bold inline-flex items-center gap-1"
                            >
                              <Handshake size={13} /> Haggle
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              const res = buyMarketListing(listing.id);
                              if (res.ok) {
                                openDealModal('Purchase Completed', {
                                  subtitle: `Bought ${listing.quantity}× ${disp.title} from ${listing.sellerName}.`,
                                  currencySummary: [
                                    { label: 'Paid', currencyId: listing.currencyId, amount: totalAsking, sign: '-' },
                                  ],
                                  details: [`Added ${listing.quantity}× ${disp.title} to your inventory.`],
                                });
                              } else {
                                openDealModal('Purchase Failed', {
                                  subtitle: res.error ?? 'Could not purchase listing.',
                                  isError: true,
                                });
                              }
                            }}
                            className="px-3.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold"
                          >
                            Buy Now
                          </button>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <div>
                          <div className="text-[10px] text-slate-400">
                            Current Bid ({listing.highestBidderName ?? 'Opening'})
                          </div>
                          <div className="text-sm font-black text-emerald-300 inline-flex items-center gap-1.5">
                            <CurrencyIcon currency={curDef(listing.currencyId)} size={13} />
                            {listing.currentBid} {cLabel}
                          </div>
                        </div>
                        <span className="px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-[10px] font-bold text-amber-300">
                          {listing.roundsRemaining} Round(s) Left
                        </span>
                      </div>

                      {isPlayerSeller ? (
                        <button
                          type="button"
                          onClick={() => cancelPlayerMarketListing(listing.id)}
                          className="w-full py-1.5 rounded-lg bg-rose-950/70 border border-rose-500/40 text-rose-200 font-semibold"
                        >
                          Cancel Auction
                        </button>
                      ) : (
                        <div className="flex gap-1.5">
                          <input
                            type="number"
                            min={bidMin}
                            value={bidVal}
                            onChange={(e) =>
                              setBidDrafts((prev) => ({
                                ...prev,
                                [listing.id]: Number(e.target.value) || bidMin,
                              }))
                            }
                            className="w-20 px-2 py-1 rounded bg-slate-950 border border-slate-700 font-bold"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              const res = placeMarketBid(listing.id, bidVal);
                              notify(
                                res.ok ? `Bid placed (${bidVal} ${cLabel})! Advance Round to resolve.` : res.error ?? 'Bid failed.',
                                !res.ok
                              );
                            }}
                            className="flex-1 px-2.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-bold"
                          >
                            Bid
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const buyoutTotal = (listing.buyoutPrice ?? listing.askingPrice) * listing.quantity;
                              const res = buyMarketListing(listing.id);
                              if (res.ok) {
                                openDealModal('Auction Buyout Completed', {
                                  subtitle: `Won ${listing.quantity}× ${disp.title} via instant buyout!`,
                                  currencySummary: [
                                    { label: 'Buyout Paid', currencyId: listing.currencyId, amount: buyoutTotal, sign: '-' },
                                  ],
                                  details: [`Seller: ${listing.sellerName}`],
                                });
                              } else {
                                openDealModal('Buyout Failed', { subtitle: res.error ?? 'Failed.', isError: true });
                              }
                            }}
                            className="px-2.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold"
                          >
                            Buyout ({(listing.buyoutPrice ?? listing.askingPrice) * listing.quantity})
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* TRADE BOARD */}
      {subTab === 'trade' && (
        <div className="grid lg:grid-cols-12 gap-5 items-start">
          {/* Open Trade Requests */}
          <div className="lg:col-span-7 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-100 flex items-center gap-2">
                <ArrowLeftRight size={16} className="text-sky-400" /> Open Caravan &amp; Player Trade Requests ({tradeRequests.length})
              </h3>
              <span className="text-[11px] text-slate-400">Advance Round to let NPCs fill your fair offers!</span>
            </div>

            {tradeRequests.length === 0 ? (
              <div className="rounded-2xl bg-[#131826] border border-dashed border-slate-700 p-8 text-center text-xs text-slate-400">
                No active trade requests. Refresh the market or post your own trade request on the right!
              </div>
            ) : (
              <div className="space-y-3">
                {tradeRequests.map((tr) => {
                  const isMine = tr.posterType === 'player' && tr.posterId === activeProfile.id;
                  const offerEst =
                    estimateAssetListValue(tr.offeredItems, activeWorld) + (tr.offeredCurrencyAmount ?? 0);
                  const seekEst =
                    estimateAssetListValue(tr.requestedItems, activeWorld) + (tr.requestedCurrencyAmount ?? 0);
                  return (
                    <div
                      key={tr.id}
                      className="rounded-2xl bg-[#131826] border border-slate-800 p-4 space-y-3 text-xs shadow-lg"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2">
                        <div className="flex items-center gap-2">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              tr.posterType === 'player'
                                ? 'bg-sky-500/20 border border-sky-400/50 text-sky-200'
                                : 'bg-purple-500/20 border border-purple-400/40 text-purple-200'
                            }`}
                          >
                            {tr.posterName}
                            {tr.npcProfile && ` (${NPC_PERSONALITY_LABELS[tr.npcProfile.personality]})`}
                          </span>
                          <span className="text-[10px] text-slate-500">{tr.roundsRemaining} rounds left</span>
                        </div>
                        {isMine ? (
                          <button
                            type="button"
                            onClick={() => {
                              cancelPlayerTradeRequest(tr.id);
                              notify('Trade request cancelled and escrowed items refunded.');
                            }}
                            className="px-3 py-1 rounded-lg bg-rose-950/70 hover:bg-rose-900 border border-rose-500/40 text-rose-200 font-semibold"
                          >
                            Cancel &amp; Refund
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              const res = fulfillTradeRequest(tr.id);
                              if (res.ok) {
                                const curSummary: Array<{ label: string; currencyId: string; amount: number; sign: '+' | '-' }> = [];
                                if (tr.offeredCurrencyAmount && tr.offeredCurrencyAmount > 0 && tr.offeredCurrencyId) {
                                  curSummary.push({
                                    label: 'Currency Received',
                                    currencyId: tr.offeredCurrencyId,
                                    amount: tr.offeredCurrencyAmount,
                                    sign: '+',
                                  });
                                }
                                if (tr.requestedCurrencyAmount && tr.requestedCurrencyAmount > 0 && tr.requestedCurrencyId) {
                                  curSummary.push({
                                    label: 'Currency Paid',
                                    currencyId: tr.requestedCurrencyId,
                                    amount: tr.requestedCurrencyAmount,
                                    sign: '-',
                                  });
                                }
                                openDealModal('Trade Deal Completed!', {
                                  subtitle: `Exchanged assets with ${tr.posterName}.`,
                                  currencySummary: curSummary,
                                  details: [
                                    ...tr.offeredItems.map((it) => `Received: ${formatAssetSpecLabel(it, activeWorld)}`),
                                    ...tr.requestedItems.map((it) => `Gave: ${formatAssetSpecLabel(it, activeWorld)}`),
                                  ],
                                });
                              } else {
                                openDealModal('Trade Failed', {
                                  subtitle: res.error ?? 'Could not complete trade.',
                                  isError: true,
                                });
                              }
                            }}
                            className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold inline-flex items-center gap-1"
                          >
                            <Handshake size={13} /> Accept &amp; Trade
                          </button>
                        )}
                      </div>

                      <div className="grid sm:grid-cols-2 gap-3">
                        <div className="rounded-xl bg-slate-950/80 border border-emerald-500/25 p-2.5 space-y-1.5">
                          <div className="text-[10px] font-bold uppercase text-emerald-300 flex justify-between">
                            <span>{tr.posterType === 'player' ? 'Offering' : 'You Receive'}</span>
                            <span>Est. {offerEst}</span>
                          </div>
                          {tr.offeredItems.map((it, idx) => (
                            <div key={idx} className="px-2 py-1 rounded bg-slate-900 border border-slate-800 text-slate-200">
                              {formatAssetSpecLabel(it, activeWorld)}
                            </div>
                          ))}
                          {tr.offeredCurrencyAmount && tr.offeredCurrencyAmount > 0 && (
                            <div className="px-2 py-1 rounded bg-amber-500/15 border border-amber-500/30 text-amber-200 font-bold inline-flex items-center gap-1">
                              <CurrencyIcon currency={curDef(tr.offeredCurrencyId)} size={11} />
                              +{tr.offeredCurrencyAmount} {curName(tr.offeredCurrencyId)}
                            </div>
                          )}
                        </div>

                        <div className="rounded-xl bg-slate-950/80 border border-sky-500/25 p-2.5 space-y-1.5">
                          <div className="text-[10px] font-bold uppercase text-sky-300 flex justify-between">
                            <span>{tr.posterType === 'player' ? 'Seeking' : 'You Give'}</span>
                            <span>Est. {seekEst}</span>
                          </div>
                          {tr.requestedItems.map((it, idx) => (
                            <div key={idx} className="px-2 py-1 rounded bg-slate-900 border border-slate-800 text-slate-200">
                              {formatAssetSpecLabel(it, activeWorld)}
                            </div>
                          ))}
                          {tr.requestedCurrencyAmount && tr.requestedCurrencyAmount > 0 && (
                            <div className="px-2 py-1 rounded bg-amber-500/15 border border-amber-500/30 text-amber-200 font-bold inline-flex items-center gap-1">
                              <CurrencyIcon currency={curDef(tr.requestedCurrencyId)} size={11} />
                              +{tr.requestedCurrencyAmount} {curName(tr.requestedCurrencyId)}
                            </div>
                          )}
                        </div>
                      </div>

                      {tr.note && <div className="text-[11px] italic text-slate-400">&ldquo;{tr.note}&rdquo;</div>}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Submit Trade Request Form */}
          <div className="lg:col-span-5 rounded-2xl bg-[#131826] border border-slate-800 p-4 space-y-4 text-xs">
            <h3 className="text-sm font-bold text-amber-300 flex items-center gap-1.5">
              <Sparkles size={15} /> Submit a Trade Request
            </h3>

            {/* You Offer */}
            <div className="rounded-xl bg-slate-950/70 border border-slate-800 p-3 space-y-2.5">
              <div className="font-bold text-emerald-300">1. What You Offer (Escrowed)</div>
              <div className="flex gap-1.5">
                {(['card', 'booster_pack', 'box_set'] as const).map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setOfferPickKind(k)}
                    className={`flex-1 py-1 rounded border text-[11px] font-semibold ${
                      offerPickKind === k ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200' : 'bg-slate-900 border-slate-800 text-slate-400'
                    }`}
                  >
                    {k === 'card' ? 'Owned Card' : k === 'booster_pack' ? 'Pack' : 'Box Set'}
                  </button>
                ))}
              </div>
              <div className="flex gap-2">
                {offerPickKind === 'card' && (
                  <select
                    value={selectedOfferCard?.id ?? ''}
                    onChange={(e) => setOfferCardEntryId(e.target.value)}
                    className="flex-1 px-2.5 py-1.5 rounded bg-slate-900 border border-slate-700"
                  >
                    {tcg.collection.map((entry) => (
                      <option key={entry.id} value={entry.id}>
                        {formatCardEntryDisplayName(entry, activeWorld)} (x{entry.quantity} owned)
                      </option>
                    ))}
                  </select>
                )}
                {offerPickKind === 'booster_pack' && (
                  <select
                    value={selectedOfferPackId}
                    onChange={(e) => setOfferPackId(e.target.value)}
                    className="flex-1 px-2.5 py-1.5 rounded bg-slate-900 border border-slate-700"
                  >
                    {tcg.boosterPacks.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({activeProfile.packInventory[p.id] ?? 0} unopened)
                      </option>
                    ))}
                  </select>
                )}
                {offerPickKind === 'box_set' && (
                  <select
                    value={selectedOfferBoxId}
                    onChange={(e) => setOfferBoxId(e.target.value)}
                    className="flex-1 px-2.5 py-1.5 rounded bg-slate-900 border border-slate-700"
                  >
                    {tcg.boxSets.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name} ({activeProfile.boxInventory[b.id] ?? 0} unopened)
                      </option>
                    ))}
                  </select>
                )}
                <input
                  type="number"
                  min={1}
                  value={offerQty}
                  onChange={(e) => setOfferQty(Math.max(1, Number(e.target.value) || 1))}
                  className="w-14 px-2 py-1.5 rounded bg-slate-900 border border-slate-700 text-center font-bold"
                />
                <button
                  type="button"
                  onClick={addTradeOfferSpec}
                  className="px-2.5 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-bold inline-flex items-center gap-1"
                >
                  <Plus size={12} /> Add
                </button>
              </div>
              {tradeOfferedItems.length > 0 && (
                <div className="space-y-1">
                  {tradeOfferedItems.map((it, idx) => (
                    <div key={idx} className="flex items-center justify-between px-2 py-1 rounded bg-slate-900 border border-slate-800">
                      <span>{formatAssetSpecLabel(it, activeWorld)}</span>
                      <button
                        type="button"
                        onClick={() => setTradeOfferedItems((p) => p.filter((_, i) => i !== idx))}
                        className="text-rose-400"
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
              <div className="grid grid-cols-2 gap-2 pt-1">
                <div className="flex items-center gap-1.5">
                  <CurrencyIcon currency={curDef(offerCurIdDefault)} size={13} className="shrink-0" />
                  <select
                    value={offerCurIdDefault}
                    onChange={(e) => setTradeOfferCurrencyId(e.target.value)}
                    className="w-full px-2 py-1 rounded bg-slate-900 border border-slate-700"
                  >
                    {settings.currencies.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </div>
                <input
                  type="number"
                  min={0}
                  placeholder="+Currency Offer"
                  value={tradeOfferCurrencyAmt}
                  onChange={(e) => setTradeOfferCurrencyAmt(Math.max(0, Number(e.target.value) || 0))}
                  className="px-2 py-1 rounded bg-slate-900 border border-slate-700 font-bold"
                />
              </div>
            </div>

            {/* You Seek */}
            <div className="rounded-xl bg-slate-950/70 border border-slate-800 p-3 space-y-2.5">
              <div className="font-bold text-sky-300">2. What You Request</div>
              <div className="flex gap-1.5">
                {(['card', 'booster_pack', 'box_set'] as const).map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setSeekPickKind(k)}
                    className={`flex-1 py-1 rounded border text-[11px] font-semibold ${
                      seekPickKind === k ? 'bg-sky-500/20 border-sky-400 text-sky-200' : 'bg-slate-900 border-slate-800 text-slate-400'
                    }`}
                  >
                    {k === 'card' ? 'Any Card' : k === 'booster_pack' ? 'Pack' : 'Box Set'}
                  </button>
                ))}
              </div>
              {seekPickKind === 'card' && (
                <div className="grid grid-cols-12 gap-1.5">
                  <select
                    value={selectedSeekCard?.key ?? ''}
                    onChange={(e) => setSeekCardKey(e.target.value)}
                    className="col-span-6 px-2 py-1.5 rounded bg-slate-900 border border-slate-700"
                  >
                    {studioSeekCards.map((c) => (
                      <option key={c.key} value={c.key}>{c.label}</option>
                    ))}
                  </select>
                  <select
                    value={selectedSeekVar}
                    onChange={(e) => setSeekVariationId(e.target.value)}
                    className="col-span-3 px-2 py-1.5 rounded bg-slate-900 border border-slate-700"
                  >
                    {settings.variations.map((v) => (
                      <option key={v.id} value={v.id}>{v.name}</option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min={1}
                    value={seekQty}
                    onChange={(e) => setSeekQty(Math.max(1, Number(e.target.value) || 1))}
                    className="col-span-1 px-1 py-1.5 rounded bg-slate-900 border border-slate-700 text-center font-bold"
                  />
                  <button
                    type="button"
                    onClick={addTradeSeekSpec}
                    className="col-span-2 py-1.5 rounded bg-sky-600 hover:bg-sky-500 text-white font-bold"
                  >
                    Add
                  </button>
                </div>
              )}
              {seekPickKind !== 'card' && (
                <div className="flex gap-2">
                  <select
                    value={seekPickKind === 'booster_pack' ? selectedSeekPackId : selectedSeekBoxId}
                    onChange={(e) =>
                      seekPickKind === 'booster_pack' ? setSeekPackId(e.target.value) : setSeekBoxId(e.target.value)
                    }
                    className="flex-1 px-2.5 py-1.5 rounded bg-slate-900 border border-slate-700"
                  >
                    {seekPickKind === 'booster_pack'
                      ? tcg.boosterPacks.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)
                      : tcg.boxSets.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                  </select>
                  <input
                    type="number"
                    min={1}
                    value={seekQty}
                    onChange={(e) => setSeekQty(Math.max(1, Number(e.target.value) || 1))}
                    className="w-14 px-2 py-1.5 rounded bg-slate-900 border border-slate-700 text-center font-bold"
                  />
                  <button
                    type="button"
                    onClick={addTradeSeekSpec}
                    className="px-2.5 py-1.5 rounded bg-sky-600 hover:bg-sky-500 text-white font-bold inline-flex items-center gap-1"
                  >
                    <Plus size={12} /> Add
                  </button>
                </div>
              )}
              {tradeRequestedItems.length > 0 && (
                <div className="space-y-1">
                  {tradeRequestedItems.map((it, idx) => (
                    <div key={idx} className="flex items-center justify-between px-2 py-1 rounded bg-slate-900 border border-slate-800">
                      <span>{formatAssetSpecLabel(it, activeWorld)}</span>
                      <button
                        type="button"
                        onClick={() => setTradeRequestedItems((p) => p.filter((_, i) => i !== idx))}
                        className="text-rose-400"
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
              <div className="grid grid-cols-2 gap-2 pt-1">
                <div className="flex items-center gap-1.5">
                  <CurrencyIcon currency={curDef(seekCurIdDefault)} size={13} className="shrink-0" />
                  <select
                    value={seekCurIdDefault}
                    onChange={(e) => setTradeSeekCurrencyId(e.target.value)}
                    className="w-full px-2 py-1 rounded bg-slate-900 border border-slate-700"
                  >
                    {settings.currencies.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </div>
                <input
                  type="number"
                  min={0}
                  placeholder="+Currency Seek"
                  value={tradeSeekCurrencyAmt}
                  onChange={(e) => setTradeSeekCurrencyAmt(Math.max(0, Number(e.target.value) || 0))}
                  className="px-2 py-1 rounded bg-slate-900 border border-slate-700 font-bold"
                />
              </div>
            </div>

            <input
              type="text"
              placeholder="Optional trade note (e.g. Looking for alternate art!)"
              value={tradeNote}
              onChange={(e) => setTradeNote(e.target.value)}
              className="w-full px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700"
            />

            <button
              type="button"
              onClick={handleSubmitTradeRequest}
              className="w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold"
            >
              Post Trade Request
            </button>
          </div>
        </div>
      )}

      {/* SELL / AUCTION MY ITEMS */}
      {subTab === 'sell' && (
        <div className="max-w-3xl rounded-2xl bg-[#131826] border border-slate-800 p-5 space-y-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-base font-bold text-slate-100 flex items-center gap-2">
              <Sparkles size={16} className="text-amber-400" /> List Your Cards, Bundles, Packs, or Box Sets
            </h3>
            <div className="flex bg-slate-950 p-1 rounded-lg border border-slate-800">
              <button
                type="button"
                onClick={() => setSellLotKind('single')}
                className={`px-3 py-1 rounded font-bold ${
                  sellLotKind === 'single' ? 'bg-amber-500 text-slate-950' : 'text-slate-400'
                }`}
              >
                Single / Multi-Copy
              </button>
              <button
                type="button"
                onClick={() => setSellLotKind('bundle')}
                className={`px-3 py-1 rounded font-bold inline-flex items-center gap-1 ${
                  sellLotKind === 'bundle' ? 'bg-amber-500 text-slate-950' : 'text-slate-400'
                }`}
              >
                <Layers size={12} /> Multi-Card Bundle Lot
              </button>
            </div>
          </div>

          <div className="grid sm:grid-cols-3 gap-2">
            {[
              { id: 'card' as const, label: `Owned Cards (${tcg.collection.length})`, icon: Tag },
              { id: 'booster_pack' as const, label: 'Booster Packs', icon: Package },
              { id: 'box_set' as const, label: 'Collector Box Sets', icon: Box },
            ].map((opt) => {
              const Icon = opt.icon;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setSellType(opt.id)}
                  className={`p-2.5 rounded-xl border font-bold inline-flex items-center justify-center gap-1.5 ${
                    sellType === opt.id
                      ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                      : 'bg-slate-950 border-slate-800 text-slate-400'
                  }`}
                >
                  <Icon size={14} /> {opt.label}
                </button>
              );
            })}
          </div>

          <div className="grid sm:grid-cols-12 gap-3 items-end">
            <div className="sm:col-span-7">
              <label className="text-slate-400 block mb-1">Choose Item from {activeProfile.name}&apos;s Inventory</label>
              {sellType === 'card' && (
                <select
                  value={selectedSellCard?.id ?? ''}
                  onChange={(e) => setSellCardEntryId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700"
                >
                  {tcg.collection.map((entry) => (
                    <option key={entry.id} value={entry.id}>
                      {formatCardEntryDisplayName(entry, activeWorld)} (x{entry.quantity} owned)
                    </option>
                  ))}
                </select>
              )}
              {sellType === 'booster_pack' && (
                <select
                  value={selectedSellPackId}
                  onChange={(e) => setSellPackId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700"
                >
                  {tcg.boosterPacks.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({activeProfile.packInventory[p.id] ?? 0} unopened)
                    </option>
                  ))}
                </select>
              )}
              {sellType === 'box_set' && (
                <select
                  value={selectedSellBoxId}
                  onChange={(e) => setSellBoxId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700"
                >
                  {tcg.boxSets.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name} ({activeProfile.boxInventory[b.id] ?? 0} unopened)
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div className="sm:col-span-2">
              <label className="text-slate-400 block mb-1">Qty (Max {maxOwnedSingleQty})</label>
              <input
                type="number"
                min={1}
                max={maxOwnedSingleQty}
                value={clampedSellQty}
                onChange={(e) => setSellQty(Math.max(1, Number(e.target.value) || 1))}
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 font-bold"
              />
            </div>

            {sellLotKind === 'bundle' ? (
              <div className="sm:col-span-3">
                <button
                  type="button"
                  onClick={addCurrentSellItemToBundle}
                  className="w-full py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-extrabold inline-flex items-center justify-center gap-1"
                >
                  <Plus size={14} /> Add to Bundle
                </button>
              </div>
            ) : (
              <div className="sm:col-span-3">
                <label className="text-slate-400 block mb-1">Sale Format</label>
                <select
                  value={sellMode}
                  onChange={(e) => setSellMode(e.target.value as 'fixed' | 'auction')}
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700"
                >
                  <option value="fixed">Fixed Price Sale</option>
                  <option value="auction">3-Round Timed Auction</option>
                </select>
              </div>
            )}
          </div>

          {sellLotKind === 'bundle' && (
            <div className="rounded-xl bg-slate-950/70 border border-amber-500/30 p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold text-amber-300">
                  Staged Bundle Lot ({bundleItems.reduce((s, x) => s + x.quantity, 0)} items)
                </span>
                <select
                  value={sellMode}
                  onChange={(e) => setSellMode(e.target.value as 'fixed' | 'auction')}
                  className="px-2.5 py-1 rounded bg-slate-900 border border-slate-700"
                >
                  <option value="fixed">Fixed Price Bundle</option>
                  <option value="auction">3-Round Timed Auction</option>
                </select>
              </div>

              <input
                type="text"
                placeholder="Optional Bundle Title (e.g. Starter Vanguard Pack Lot)"
                value={bundleTitle}
                onChange={(e) => setBundleTitle(e.target.value)}
                className="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700"
              />

              {bundleItems.length === 0 ? (
                <div className="text-slate-500 text-center py-3">
                  Select owned cards (Standard or Variants), packs, or boxes above and click &ldquo;Add to Bundle&rdquo;.
                </div>
              ) : (
                <div className="space-y-1.5 max-h-40 overflow-y-auto">
                  {bundleItems.map((it, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800"
                    >
                      <span className="text-slate-200 font-medium">{formatAssetSpecLabel(it, activeWorld)}</span>
                      <button
                        type="button"
                        onClick={() => setBundleItems((prev) => prev.filter((_, i) => i !== idx))}
                        className="text-rose-400 hover:text-rose-300"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="grid sm:grid-cols-3 gap-3 items-end">
            <div>
              <label className="text-slate-400 flex items-center gap-1 mb-1">
                <CurrencyIcon currency={curDef(currencyIdDefault)} size={12} /> Currency
              </label>
              <select
                value={currencyIdDefault}
                onChange={(e) => setSellCurrencyId(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700"
              >
                {settings.currencies.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-slate-400 block mb-1">
                {sellMode === 'auction' ? 'Starting Total Bid' : 'Total Asking Price'} (Est: {getSuggestedSellEstimate()})
              </label>
              <input
                type="number"
                min={1}
                value={sellPrice}
                onChange={(e) => setSellPrice(Math.max(1, Number(e.target.value) || 1))}
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 font-bold"
              />
            </div>
            <button
              type="button"
              onClick={() => setSellPrice(getSuggestedSellEstimate())}
              className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-300 font-semibold"
            >
              Use Est. Market Price ({getSuggestedSellEstimate()})
            </button>
          </div>

          <button
            type="button"
            onClick={handleCreateListing}
            className="w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-xs"
          >
            {sellLotKind === 'bundle' ? 'Post Bundle Lot to Auction House' : 'Post Listing to Auction House'}
          </button>
        </div>
      )}

      {/* MARKET ACTIVITY LOG */}
      {subTab === 'log' && (
        <div className="rounded-2xl bg-[#131826] border border-slate-800 p-5 space-y-2 max-h-[60vh] overflow-y-auto text-xs">
          {market.activityLog.length === 0 ? (
            <div className="text-slate-500 py-8 text-center">No trades or auction rounds logged yet.</div>
          ) : (
            market.activityLog.map((entry) => (
              <div key={entry.id} className="p-2.5 rounded-lg bg-slate-950/70 border border-slate-800 flex justify-between gap-2">
                <span className="text-slate-200">{entry.text}</span>
                <span className="text-[10px] text-slate-500 shrink-0">
                  {new Date(entry.createdAt).toLocaleTimeString()}
                </span>
              </div>
            ))
          )}
        </div>
      )}

      {/* INTERACTIVE HAGGLE MODAL */}
      {haggleListing && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="w-full max-w-md rounded-2xl bg-[#131826] border border-purple-500/40 p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
              <div>
                <h3 className="text-base font-bold text-purple-200 flex items-center gap-2">
                  <Handshake size={16} /> Haggling with {haggleListing.sellerName}
                </h3>
                <p className="text-[11px] text-slate-400">
                  Personality:{' '}
                  {NPC_PERSONALITY_LABELS[haggleListing.npcProfile?.personality ?? 'fair']} • Patience:{' '}
                  {haggleListing.npcProfile?.patience ?? 0}/{haggleListing.npcProfile?.maxPatience ?? 3}
                </p>
              </div>
              <button type="button" onClick={() => setHaggleTargetId(null)} className="p-1 text-slate-400">
                <X size={15} />
              </button>
            </div>

            <div className="flex justify-between text-xs px-3 py-2 rounded-lg bg-slate-950 border border-slate-800">
              <span className="inline-flex items-center gap-1">
                Asking / Unit: <CurrencyIcon currency={curDef(haggleListing.currencyId)} size={11} />
                <strong className="text-amber-300">{haggleListing.askingPrice}</strong>
              </span>
              <span className="inline-flex items-center gap-1">
                Est. Value: <CurrencyIcon currency={curDef(haggleListing.currencyId)} size={11} />
                <strong className="text-emerald-300">{haggleListing.estimatedValue}</strong>
              </span>
            </div>

            <div className="space-y-1.5 max-h-40 overflow-y-auto text-xs">
              {(haggleListing.haggleHistory ?? []).map((h, i) => (
                <div
                  key={i}
                  className={`p-2 rounded-lg ${
                    h.from === 'player'
                      ? 'bg-sky-950/50 border border-sky-500/30 text-sky-200 ml-6'
                      : 'bg-slate-900 border border-slate-800 text-slate-200 mr-6'
                  }`}
                >
                  <strong>{h.from === 'player' ? activeProfile.name : haggleListing.sellerName}:</strong> {h.message}
                </div>
              ))}
            </div>

            {!haggleListing.haggleLocked ? (
              <div className="flex gap-2">
                <input
                  type="number"
                  min={1}
                  value={haggleOffer}
                  onChange={(e) => setHaggleOffer(Math.max(1, Number(e.target.value) || 1))}
                  className="w-28 px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-sm font-bold"
                />
                <button
                  type="button"
                  onClick={() => {
                    const totalPaid = haggleOffer * haggleListing.quantity;
                    const res = submitHaggleOffer(haggleListing.id, haggleOffer);
                    if (res.accepted) {
                      setHaggleTargetId(null);
                      const savings = Math.max(0, haggleListing.askingPrice * haggleListing.quantity - totalPaid);
                      openDealModal('Haggle Deal Struck!', {
                        subtitle: res.message,
                        currencySummary: [
                          { label: 'Final Agreed Price', currencyId: haggleListing.currencyId, amount: totalPaid, sign: '-' },
                        ],
                        details:
                          savings > 0
                            ? [`You saved ${savings} ${curName(haggleListing.currencyId)} compared to asking price!`]
                            : undefined,
                      });
                    } else if (res.walkedAway) {
                      openDealModal('Merchant Walked Away', {
                        subtitle: res.message,
                        isError: true,
                      });
                    }
                  }}
                  className="flex-1 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-500 text-white text-xs font-extrabold"
                >
                  Send Offer
                </button>
              </div>
            ) : (
              <div className="text-xs text-rose-300 text-center py-1 font-semibold">
                Merchant refused further haggling on this item.
              </div>
            )}
          </div>
        </div>
      )}
      {/* DEAL & TRANSACTION INFO MODAL */}
      {dealModal && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div
            className={`w-full max-w-md rounded-2xl bg-[#131826] border p-5 space-y-4 shadow-2xl ${
              dealModal.isError ? 'border-rose-500/50' : 'border-emerald-500/45'
            }`}
          >
            <div className="flex items-start justify-between gap-2 border-b border-slate-800 pb-3">
              <div>
                <h3
                  className={`text-base font-extrabold ${
                    dealModal.isError ? 'text-rose-200' : 'text-emerald-200'
                  }`}
                >
                  {dealModal.title}
                </h3>
                {dealModal.subtitle && (
                  <p className="text-xs text-slate-300 mt-1">{dealModal.subtitle}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setDealModal(null)}
                className="p-1 text-slate-400 hover:text-white"
              >
                <X size={16} />
              </button>
            </div>

            {dealModal.currencySummary && dealModal.currencySummary.length > 0 && (
              <div className="space-y-1.5">
                {dealModal.currencySummary.map((line, i) => {
                  const c = curDef(line.currencyId);
                  return (
                    <div
                      key={i}
                      className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs"
                    >
                      <span className="text-slate-300 font-semibold">{line.label}</span>
                      <span
                        className={`font-black inline-flex items-center gap-1.5 ${
                          line.sign === '+' ? 'text-emerald-300' : 'text-amber-300'
                        }`}
                      >
                        <CurrencyIcon currency={c} size={13} />
                        {line.sign}
                        {line.amount} {c?.name ?? 'Coins'}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}

            {dealModal.details && dealModal.details.length > 0 && (
              <div className="rounded-xl bg-slate-950/75 border border-slate-800 p-3 space-y-1.5 max-h-48 overflow-y-auto text-xs">
                {dealModal.details.map((d, i) => (
                  <div key={i} className="text-slate-200">
                    • {d}
                  </div>
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={() => setDealModal(null)}
              className="w-full py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
