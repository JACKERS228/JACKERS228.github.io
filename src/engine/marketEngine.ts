import type {
  BoosterPackDef,
  BoxSetDef,
  CardGradeRecord,
  CardKind,
  CharacterCard,
  EquipmentDef,
  InstantDef,
  MarketAssetSpec,
  MarketListing,
  MarketNpcPersonality,
  MarketNpcProfile,
  MarketTradeRequest,
  PetDef,
  WorldData,
} from '../types';
import { makeId } from '../utils/id';
import { getGradingConfig, rollCardGrade } from './gradingEngine';

const NPC_SELLERS: Array<{
  name: string;
  personality: MarketNpcPersonality;
  priceBias: number;
  maxPatience: number;
  quote: string;
}> = [
  {
    name: 'Merchant Rowan',
    personality: 'fair',
    priceBias: 1.0,
    maxPatience: 4,
    quote: 'Fair prices for discerning collectors. Make me a sensible offer!',
  },
  {
    name: 'Gilded Vane',
    personality: 'greedy',
    priceBias: 1.32,
    maxPatience: 3,
    quote: 'Quality costs gold, traveler. Do not insult me with pocket lint!',
  },
  {
    name: 'Swift-Hand Mira',
    personality: 'impatient',
    priceBias: 0.92,
    maxPatience: 2,
    quote: 'Quick deal or no deal — I have three caravans waiting.',
  },
  {
    name: 'Archivist Thalos',
    personality: 'collector',
    priceBias: 1.18,
    maxPatience: 5,
    quote: 'Rare prints deserve patience and reverence.',
  },
  {
    name: 'Broker Jinx',
    personality: 'bargain_hunter',
    priceBias: 0.96,
    maxPatience: 4,
    quote: 'Everything moves at the right margin. Let us haggle!',
  },
  {
    name: 'Lord Aurelius',
    personality: 'whale',
    priceBias: 1.24,
    maxPatience: 4,
    quote: 'Only the finest variants belong in my vault.',
  },
];

export const NPC_PERSONALITY_LABELS: Record<MarketNpcPersonality, string> = {
  fair: 'Fair Dealer',
  greedy: 'Greedy Magnate',
  impatient: 'Impatient Trader',
  collector: 'Lore Collector',
  bargain_hunter: 'Bargain Hunter',
  whale: 'High Roller',
};

export function estimateCardValue(
  cardKind: CardKind,
  entityId: string,
  variationId: string,
  world: WorldData,
  promoStatBoosts?: Record<string, number>,
  grade?: CardGradeRecord
): number {
  const { studio, settings } = world;
  const entity: CharacterCard | PetDef | EquipmentDef | InstantDef | undefined =
    cardKind === 'character'
      ? studio.cards.find((c) => c.id === entityId)
      : cardKind === 'pet'
        ? studio.pets.find((p) => p.id === entityId)
        : cardKind === 'instant'
          ? (studio.instants ?? []).find((ins) => ins.id === entityId)
          : studio.equipment.find((e) => e.id === entityId);

  if (!entity) return 25;

  const rarityIdx = settings.rarities.findIndex((r) => r.id === entity.rarityId);
  const rarityDef = rarityIdx >= 0 ? settings.rarities[rarityIdx] : undefined;
  const rarityTier = rarityIdx >= 0 ? rarityIdx + 1 : 1;
  const rarityMult = rarityDef?.statMultiplier ?? 1;

  const statsMap =
    cardKind === 'character'
      ? (entity as CharacterCard).stats
      : cardKind === 'pet'
        ? (entity as PetDef).tcgStats
        : cardKind === 'instant'
          ? {}
          : (entity as EquipmentDef).statBonuses;

  const statTotal = Object.values(statsMap).reduce((s, v) => s + Math.max(0, v), 0);
  const abilityCount = entity.abilities.length;
  const evoStage = cardKind === 'character' ? (entity as CharacterCard).evolutionStage ?? 1 : 1;
  const instantBonus =
    cardKind === 'instant'
      ? ((entity as InstantDef).instantMode === 'trap' ? 18 : 14) + abilityCount * 8
      : 0;

  let base =
    20 * Math.pow(1.45, Math.max(0, rarityTier - 1)) * rarityMult +
    statTotal * 0.9 +
    abilityCount * 14 +
    (evoStage - 1) * 22 +
    instantBonus;

  const variation = settings.variations.find((v) => v.id === variationId);
  if (variation && variation.id !== settings.variations[0]?.id) {
    const frameMult =
      variation.frameTreatment === 'gold' || variation.frameTreatment === 'celestial_halo'
        ? 1.75
        : variation.frameTreatment === 'full-art' || variation.frameTreatment === 'crystal_prism'
          ? 1.45
          : 1.25;
    base *= frameMult * (1 + Math.max(0, variation.statBonusPct) / 100);
  }

  if (promoStatBoosts) {
    const boostSum = Object.values(promoStatBoosts).reduce((s, v) => s + Math.max(0, v), 0);
    base += boostSum * 6 + 35;
  }

  if (grade && grade.valueMultiplier > 0) {
    base *= grade.valueMultiplier;
  }

  return Math.max(15, Math.round(base));
}

export function estimatePackValue(pack: BoosterPackDef, world: WorldData): number {
  const configuredPrice = pack.prices?.[0]?.amount ?? 0;
  const avgRarityMult =
    world.settings.rarities.reduce((s, r) => s + r.statMultiplier, 0) /
    Math.max(1, world.settings.rarities.length);
  const heuristic = Math.round(pack.cardsPerPack * 24 * avgRarityMult + pack.slotRules.length * 18);
  if (configuredPrice > 0) {
    return Math.round((configuredPrice * 0.6 + heuristic * 0.4));
  }
  return Math.max(40, heuristic);
}

export function estimateBoxSetValue(box: BoxSetDef, world: WorldData): number {
  let total = 30;
  if (box.featuredPromo) {
    total += estimateCardValue(
      box.featuredPromo.cardKind,
      box.featuredPromo.entityId,
      box.featuredPromo.variationId,
      world,
      box.featuredPromo.statBoosts
    );
  }
  for (const inc of box.includedPacks) {
    const pack = world.tcg.boosterPacks.find((p) => p.id === inc.packId);
    if (pack) total += estimatePackValue(pack, world) * inc.quantity;
  }
  const configuredPrice = box.prices?.[0]?.amount ?? 0;
  if (configuredPrice > 0) {
    return Math.max(total, Math.round((configuredPrice + total) / 2));
  }
  return Math.max(80, total);
}

/**
 * Formats a card entry unambiguously with entity name, variation name ([Standard], [Foil], etc.),
 * optional Set code, and optional promo badge label.
 */
export function formatCardEntryDisplayName(
  entry: {
    cardKind: CardKind;
    entityId: string;
    variationId?: string;
    setId?: string;
    promoLabel?: string;
    grade?: CardGradeRecord;
  },
  world: WorldData
): string {
  const { studio, settings } = world;
  const entity =
    entry.cardKind === 'character'
      ? studio.cards.find((c) => c.id === entry.entityId)
      : entry.cardKind === 'pet'
        ? studio.pets.find((p) => p.id === entry.entityId)
        : entry.cardKind === 'instant'
          ? (studio.instants ?? []).find((ins) => ins.id === entry.entityId)
          : studio.equipment.find((e) => e.id === entry.entityId);
  const baseName = entity?.name ?? entry.entityId;
  const varDef = settings.variations.find((v) => v.id === entry.variationId) ?? settings.variations[0];
  const varName = varDef?.name ?? 'Standard';
  const setDef = entry.setId ? settings.sets.find((s) => s.id === entry.setId) : undefined;
  const setSuffix = setDef ? ` (${setDef.code}${setDef.year ? ` ${setDef.year}` : ''})` : '';
  const promoSuffix = entry.promoLabel ? ` • ${entry.promoLabel}` : '';
  const gradeSuffix = entry.grade ? ` ★ ${entry.grade.shortLabel} ${entry.grade.gradeNumber}` : '';
  return `${baseName} [${varName}]${setSuffix}${promoSuffix}${gradeSuffix}`;
}

export function formatAssetSpecLabel(spec: MarketAssetSpec, world: WorldData): string {
  const qty = Math.max(1, spec.quantity);
  if (spec.itemType === 'booster_pack') {
    const pName = world.tcg.boosterPacks.find((p) => p.id === spec.packId)?.name ?? 'Booster Pack';
    return `${qty}× ${pName}`;
  }
  if (spec.itemType === 'box_set') {
    const bName = world.tcg.boxSets.find((b) => b.id === spec.boxId)?.name ?? 'Collector Box Set';
    return `${qty}× ${bName}`;
  }
  if (spec.cardKind && spec.entityId) {
    return `${qty}× ${formatCardEntryDisplayName(
      {
        cardKind: spec.cardKind,
        entityId: spec.entityId,
        variationId: spec.variationId,
        setId: spec.setId,
        promoLabel: spec.promoLabel,
        grade: spec.grade,
      },
      world
    )}`;
  }
  return `${qty}× Unknown Item`;
}

export function estimateAssetValue(spec: MarketAssetSpec, world: WorldData): number {
  const qty = Math.max(1, spec.quantity);
  if (spec.itemType === 'booster_pack') {
    const p = world.tcg.boosterPacks.find((x) => x.id === spec.packId);
    return (p ? estimatePackValue(p, world) : 80) * qty;
  }
  if (spec.itemType === 'box_set') {
    const b = world.tcg.boxSets.find((x) => x.id === spec.boxId);
    return (b ? estimateBoxSetValue(b, world) : 240) * qty;
  }
  if (spec.cardKind && spec.entityId) {
    const varId = spec.variationId ?? world.settings.variations[0]?.id ?? 'var_std';
    return estimateCardValue(spec.cardKind, spec.entityId, varId, world, spec.promoStatBoosts, spec.grade) * qty;
  }
  return 25 * qty;
}

export function estimateAssetListValue(items: MarketAssetSpec[], world: WorldData): number {
  return items.reduce((sum, item) => sum + estimateAssetValue(item, world), 0);
}

export function generateNpcMarketListings(
  world: WorldData,
  count = 8,
  rng: () => number = Math.random
): MarketListing[] {
  const { studio, tcg, settings } = world;
  const currencyId = settings.currencies[0]?.id ?? 'cur_gold';
  const listings: MarketListing[] = [];
  const now = Date.now();

  const cardPool: Array<{ cardKind: CardKind; entityId: string; setId?: string }> = [
    ...studio.cards.map((c) => ({ cardKind: 'character' as const, entityId: c.id, setId: c.setId })),
    ...studio.pets
      .filter((p) => p.usableAsTcgCard)
      .map((p) => ({ cardKind: 'pet' as const, entityId: p.id, setId: p.setId })),
    ...studio.equipment
      .filter((e) => e.usableAsTcgCard)
      .map((e) => ({ cardKind: 'equipment' as const, entityId: e.id, setId: e.setId })),
    ...(settings.featureToggles.instants !== false
      ? (studio.instants ?? []).map((ins) => ({
          cardKind: 'instant' as const,
          entityId: ins.id,
          setId: ins.setId,
        }))
      : []),
  ];

  for (let i = 0; i < count; i++) {
    const sellerTpl = NPC_SELLERS[Math.floor(rng() * NPC_SELLERS.length)];
    const npcProfile: MarketNpcProfile = {
      name: sellerTpl.name,
      personality: sellerTpl.personality,
      patience: sellerTpl.maxPatience,
      maxPatience: sellerTpl.maxPatience,
      priceBias: sellerTpl.priceBias,
      quote: sellerTpl.quote,
    };

    const rollType = rng();
    const isAuction = rng() < 0.38;
    const listingMode: 'fixed' | 'auction' = isAuction ? 'auction' : 'fixed';

    // Generate NPC Multi-Card Value Bundles (~28% chance when at least 2 cards exist)
    if (rollType > 0.72 && cardPool.length >= 2) {
      const defaultVarId = settings.variations[0]?.id ?? 'var_std';
      const scoredLowPool = cardPool
        .map((c) => ({
          ...c,
          est: estimateCardValue(c.cardKind, c.entityId, defaultVarId, world),
        }))
        .sort((a, b) => a.est - b.est);
      const lowSlice = scoredLowPool.slice(0, Math.max(2, Math.ceil(scoredLowPool.length * 0.65)));
      const slotCount = 2 + Math.floor(rng() * 3); // 2 to 4 items bundled
      const bundleMap = new Map<string, MarketAssetSpec>();

      for (let sIdx = 0; sIdx < slotCount; sIdx++) {
        const pick = lowSlice[Math.floor(rng() * lowSlice.length)];
        const varId = defaultVarId;
        const key = `${pick.cardKind}:${pick.entityId}:${varId}:${pick.setId ?? ''}`;
        const existing = bundleMap.get(key);
        if (existing) {
          existing.quantity += 1;
        } else {
          bundleMap.set(key, {
            itemType: 'card',
            cardKind: pick.cardKind,
            entityId: pick.entityId,
            variationId: varId,
            setId: pick.setId,
            quantity: 1,
          });
        }
      }

      const bundleItems = Array.from(bundleMap.values());
      const totalCardsInBundle = bundleItems.reduce((sum, x) => sum + x.quantity, 0);
      const est = Math.max(20, estimateAssetListValue(bundleItems, world));
      const asking = Math.max(15, Math.round(est * sellerTpl.priceBias * (0.86 + rng() * 0.2)));

      listings.push({
        id: makeId('mkt'),
        sellerType: 'npc',
        sellerId: makeId('npc'),
        sellerName: npcProfile.name,
        npcProfile,
        itemType: 'bundle',
        bundleTitle: `${npcProfile.name.split(' ').pop()}'s Value Lot (${totalCardsInBundle} Cards)`,
        bundleItems,
        quantity: 1,
        listingMode,
        currencyId,
        estimatedValue: est,
        askingPrice: asking,
        buyoutPrice: listingMode === 'auction' ? Math.round(asking * 1.25) : asking,
        currentBid: listingMode === 'auction' ? Math.round(asking * 0.6) : 0,
        roundsRemaining: listingMode === 'auction' ? 3 : 0,
        haggleHistory: [{ from: 'npc', amount: asking, message: npcProfile.quote }],
        createdAt: now - i * 1000,
      });
    } else if (rollType > 0.56 && tcg.boxSets.length > 0) {
      const box = tcg.boxSets[Math.floor(rng() * tcg.boxSets.length)];
      const est = estimateBoxSetValue(box, world);
      const asking = Math.max(25, Math.round(est * sellerTpl.priceBias * (0.9 + rng() * 0.2)));
      listings.push({
        id: makeId('mkt'),
        sellerType: 'npc',
        sellerId: makeId('npc'),
        sellerName: npcProfile.name,
        npcProfile,
        itemType: 'box_set',
        boxId: box.id,
        quantity: 1,
        listingMode,
        currencyId,
        estimatedValue: est,
        askingPrice: asking,
        buyoutPrice: listingMode === 'auction' ? Math.round(asking * 1.25) : asking,
        currentBid: listingMode === 'auction' ? Math.round(asking * 0.65) : 0,
        roundsRemaining: listingMode === 'auction' ? 3 : 0,
        haggleHistory: [{ from: 'npc', amount: asking, message: npcProfile.quote }],
        createdAt: now - i * 1000,
      });
    } else if (rollType > 0.56 && tcg.boosterPacks.length > 0) {
      const pack = tcg.boosterPacks[Math.floor(rng() * tcg.boosterPacks.length)];
      const est = estimatePackValue(pack, world);
      const asking = Math.max(15, Math.round(est * sellerTpl.priceBias * (0.88 + rng() * 0.24)));
      listings.push({
        id: makeId('mkt'),
        sellerType: 'npc',
        sellerId: makeId('npc'),
        sellerName: npcProfile.name,
        npcProfile,
        itemType: 'booster_pack',
        packId: pack.id,
        quantity: 1,
        listingMode,
        currencyId,
        estimatedValue: est,
        askingPrice: asking,
        buyoutPrice: listingMode === 'auction' ? Math.round(asking * 1.25) : asking,
        currentBid: listingMode === 'auction' ? Math.round(asking * 0.6) : 0,
        roundsRemaining: listingMode === 'auction' ? 3 : 0,
        haggleHistory: [{ from: 'npc', amount: asking, message: npcProfile.quote }],
        createdAt: now - i * 1000,
      });
    } else if (cardPool.length > 0) {
      const pick = cardPool[Math.floor(rng() * cardPool.length)];
      const varPick =
        settings.variations.length > 1 && rng() < 0.35
          ? settings.variations[Math.floor(rng() * settings.variations.length)]
          : settings.variations[0];
      const varId = varPick?.id ?? 'var_std';
      // NPC graded cards are intentionally rare (~8% chance) to reflect grading costs & avoid flooding the market
      const gradingEnabled = getGradingConfig(world).enabled;
      const isRareGraded = gradingEnabled && rng() < 0.08;
      const npcGrade = isRareGraded
        ? rollCardGrade(
            { cardKind: pick.cardKind, entityId: pick.entityId, setId: pick.setId, firstObtainedAt: now },
            world,
            rng,
            now,
            { ignoreDeterioration: true }
          ).grade
        : undefined;
      const est = estimateCardValue(pick.cardKind, pick.entityId, varId, world, undefined, npcGrade);
      const asking = Math.max(10, Math.round(est * sellerTpl.priceBias * (0.88 + rng() * 0.24)));

      listings.push({
        id: makeId('mkt'),
        sellerType: 'npc',
        sellerId: makeId('npc'),
        sellerName: npcProfile.name,
        npcProfile,
        itemType: 'card',
        cardKind: pick.cardKind,
        entityId: pick.entityId,
        variationId: varId,
        setId: pick.setId,
        grade: npcGrade,
        quantity: 1,
        listingMode,
        currencyId,
        estimatedValue: est,
        askingPrice: asking,
        buyoutPrice: listingMode === 'auction' ? Math.round(asking * 1.25) : asking,
        currentBid: listingMode === 'auction' ? Math.round(asking * 0.6) : 0,
        roundsRemaining: listingMode === 'auction' ? 3 : 0,
        haggleHistory: [{ from: 'npc', amount: asking, message: npcProfile.quote }],
        createdAt: now - i * 1000,
      });
    }
  }

  return listings;
}

export interface HaggleOutcome {
  accepted: boolean;
  countered: boolean;
  walkedAway: boolean;
  finalPrice: number;
  message: string;
  updatedListing: MarketListing;
}

export function evaluateHaggleOffer(
  listing: MarketListing,
  playerOffer: number,
  rng: () => number = Math.random
): HaggleOutcome {
  const npc = listing.npcProfile ?? {
    name: listing.sellerName,
    personality: 'fair' as MarketNpcPersonality,
    patience: 3,
    maxPatience: 3,
    priceBias: 1.0,
    quote: 'Let us talk numbers.',
  };

  const floorByPersonality: Record<MarketNpcPersonality, number> = {
    fair: 0.85,
    greedy: 0.94,
    impatient: 0.88,
    collector: 0.9,
    bargain_hunter: 0.78,
    whale: 0.92,
  };

  const minAcceptable = Math.max(5, Math.round(listing.estimatedValue * floorByPersonality[npc.personality]));
  const ratio = playerOffer / Math.max(1, listing.askingPrice);
  const nextHistory = [
    ...(listing.haggleHistory ?? []),
    { from: 'player' as const, amount: playerOffer, message: `Offered ${playerOffer}` },
  ];

  // Lowball insult threshold
  const insultRatio = npc.personality === 'impatient' ? 0.65 : npc.personality === 'greedy' ? 0.68 : 0.5;
  if (ratio < insultRatio || npc.patience <= 0) {
    const msg =
      npc.personality === 'impatient'
        ? 'You are wasting my time! Deal is off.'
        : 'That offer is insulting. Take your coin elsewhere!';
    return {
      accepted: false,
      countered: false,
      walkedAway: true,
      finalPrice: listing.askingPrice,
      message: msg,
      updatedListing: {
        ...listing,
        npcProfile: { ...npc, patience: 0 },
        haggleLocked: true,
        haggleHistory: [...nextHistory, { from: 'npc', message: msg }],
      },
    };
  }

  // Acceptance check
  if (playerOffer >= listing.askingPrice || (playerOffer >= minAcceptable && (ratio >= 0.88 || rng() < 0.45))) {
    const msg =
      npc.personality === 'bargain_hunter'
        ? `Sharp bargaining! ${playerOffer} works for me.`
        : `Deal! Sold for ${playerOffer}.`;
    return {
      accepted: true,
      countered: false,
      walkedAway: false,
      finalPrice: playerOffer,
      message: msg,
      updatedListing: {
        ...listing,
        askingPrice: playerOffer,
        npcProfile: npc,
        haggleHistory: [...nextHistory, { from: 'npc', amount: playerOffer, message: msg }],
      },
    };
  }

  const nextPatience = npc.patience - 1;
  if (nextPatience <= 0) {
    const msg = 'My patience has run out. Final price stands or walk away!';
    return {
      accepted: false,
      countered: false,
      walkedAway: true,
      finalPrice: listing.askingPrice,
      message: msg,
      updatedListing: {
        ...listing,
        npcProfile: { ...npc, patience: 0 },
        haggleLocked: true,
        haggleHistory: [...nextHistory, { from: 'npc', message: msg }],
      },
    };
  }

  // Meet somewhere between playerOffer and current askingPrice
  const concessionRate =
    npc.personality === 'bargain_hunter'
      ? 0.55
      : npc.personality === 'fair'
        ? 0.5
        : npc.personality === 'impatient'
          ? 0.45
          : 0.3;
  const counterPrice = Math.max(
    minAcceptable,
    Math.min(
      listing.askingPrice - 1,
      Math.round(listing.askingPrice - (listing.askingPrice - playerOffer) * concessionRate)
    )
  );
  const msg = `Meet me at ${counterPrice} and we have a deal.`;

  return {
    accepted: false,
    countered: true,
    walkedAway: false,
    finalPrice: counterPrice,
    message: msg,
    updatedListing: {
      ...listing,
      askingPrice: counterPrice,
      npcProfile: { ...npc, patience: nextPatience },
      haggleHistory: [...nextHistory, { from: 'npc', amount: counterPrice, message: msg }],
    },
  };
}

export interface AuctionRoundResolution {
  nextListings: MarketListing[];
  playerRevenueByCurrency: Record<string, number>;
  wonByPlayer: MarketListing[];
  returnedToPlayer: MarketListing[];
  logLines: string[];
}

export function simulateNpcAuctionRound(
  listings: MarketListing[],
  _world: WorldData,
  rng: () => number = Math.random
): AuctionRoundResolution {
  const playerRevenueByCurrency: Record<string, number> = {};
  const wonByPlayer: MarketListing[] = [];
  const returnedToPlayer: MarketListing[] = [];
  const logLines: string[] = [];
  const nextListings: MarketListing[] = [];

  for (const item of listings) {
    const buyer = NPC_SELLERS[Math.floor(rng() * NPC_SELLERS.length)];

    // NPC response to Player Fixed-Price listing
    if (item.sellerType === 'player' && item.listingMode === 'fixed') {
      const maxWilling = Math.round(
        item.estimatedValue *
          (buyer.personality === 'whale'
            ? 1.35
            : buyer.personality === 'collector'
              ? 1.25
              : buyer.personality === 'fair'
                ? 1.08
                : 0.92)
      );
      if (item.askingPrice <= maxWilling && rng() < 0.65) {
        const totalSale = item.askingPrice * item.quantity;
        playerRevenueByCurrency[item.currencyId] =
          (playerRevenueByCurrency[item.currencyId] ?? 0) + totalSale;
        logLines.push(`${buyer.name} bought your listing for ${totalSale}!`);
        continue;
      }
      nextListings.push(item);
      continue;
    }

    if (item.listingMode !== 'auction') {
      nextListings.push(item);
      continue;
    }

    let updated = { ...item, roundsRemaining: Math.max(0, item.roundsRemaining - 1) };

    // Potential NPC competing bid
    const npcBidCap = Math.round(
      updated.estimatedValue *
        (buyer.personality === 'whale' ? 1.4 : buyer.personality === 'collector' ? 1.25 : 1.05)
    );
    const minNextBid = Math.max(updated.askingPrice, updated.currentBid + Math.max(5, Math.round(updated.estimatedValue * 0.08)));

    if (
      rng() < 0.55 &&
      minNextBid <= npcBidCap &&
      updated.highestBidderName !== buyer.name
    ) {
      updated = {
        ...updated,
        currentBid: minNextBid,
        highestBidderType: 'npc',
        highestBidderName: buyer.name,
      };
      logLines.push(`${buyer.name} bid ${minNextBid} on an auction listing.`);
    }

    if (updated.roundsRemaining <= 0) {
      if (updated.highestBidderType === 'player' && updated.sellerType === 'npc') {
        wonByPlayer.push(updated);
        logLines.push(`You won the auction from ${updated.sellerName} for ${updated.currentBid}!`);
      } else if (updated.sellerType === 'player' && updated.highestBidderType === 'npc' && updated.currentBid > 0) {
        const totalSale = updated.currentBid * updated.quantity;
        playerRevenueByCurrency[updated.currencyId] =
          (playerRevenueByCurrency[updated.currencyId] ?? 0) + totalSale;
        logLines.push(
          `${updated.highestBidderName ?? buyer.name} won your auction for ${totalSale}!`
        );
      } else if (updated.sellerType === 'player') {
        returnedToPlayer.push(updated);
        logLines.push(`Your unsold auction listing was returned to your inventory.`);
      } else {
        logLines.push(`Auction listing by ${updated.sellerName} closed unsold.`);
      }
      continue;
    }

    nextListings.push(updated);
  }

  return {
    nextListings,
    playerRevenueByCurrency,
    wonByPlayer,
    returnedToPlayer,
    logLines,
  };
}

function buildRandomNpcAsset(world: WorldData, rng: () => number): MarketAssetSpec | null {
  const { studio, tcg, settings } = world;
  const cardPool: Array<{ cardKind: CardKind; entityId: string; setId?: string }> = [
    ...studio.cards.map((c) => ({ cardKind: 'character' as const, entityId: c.id, setId: c.setId })),
    ...studio.pets
      .filter((p) => p.usableAsTcgCard)
      .map((p) => ({ cardKind: 'pet' as const, entityId: p.id, setId: p.setId })),
    ...studio.equipment
      .filter((e) => e.usableAsTcgCard)
      .map((e) => ({ cardKind: 'equipment' as const, entityId: e.id, setId: e.setId })),
    ...(settings.featureToggles.instants !== false
      ? (studio.instants ?? []).map((ins) => ({
          cardKind: 'instant' as const,
          entityId: ins.id,
          setId: ins.setId,
        }))
      : []),
  ];

  const roll = rng();
  if (roll > 0.84 && tcg.boxSets.length > 0) {
    const box = tcg.boxSets[Math.floor(rng() * tcg.boxSets.length)];
    return { itemType: 'box_set', boxId: box.id, quantity: 1 };
  }
  if (roll > 0.65 && tcg.boosterPacks.length > 0) {
    const pack = tcg.boosterPacks[Math.floor(rng() * tcg.boosterPacks.length)];
    return { itemType: 'booster_pack', packId: pack.id, quantity: 1 + (rng() < 0.3 ? 1 : 0) };
  }
  if (cardPool.length === 0) return null;
  const pick = cardPool[Math.floor(rng() * cardPool.length)];
  const varPick =
    settings.variations.length > 1 && rng() < 0.3
      ? settings.variations[Math.floor(rng() * settings.variations.length)]
      : settings.variations[0];
  return {
    itemType: 'card',
    cardKind: pick.cardKind,
    entityId: pick.entityId,
    variationId: varPick?.id ?? 'var_std',
    setId: pick.setId,
    quantity: 1 + (rng() < 0.25 ? 1 : 0),
  };
}

export function generateNpcTradeRequests(
  world: WorldData,
  count = 4,
  rng: () => number = Math.random
): MarketTradeRequest[] {
  const currencyId = world.settings.currencies[0]?.id ?? 'cur_gold';
  const requests: MarketTradeRequest[] = [];
  const now = Date.now();

  for (let i = 0; i < count; i++) {
    const offerA = buildRandomNpcAsset(world, rng);
    const reqA = buildRandomNpcAsset(world, rng);
    if (!offerA || !reqA) continue;

    // Ensure they aren't requesting literally the exact same single card & variation
    if (
      offerA.itemType === 'card' &&
      reqA.itemType === 'card' &&
      offerA.entityId === reqA.entityId &&
      offerA.variationId === reqA.variationId &&
      world.studio.cards.length > 1
    ) {
      const alt = world.studio.cards.find((c) => c.id !== offerA.entityId);
      if (alt) reqA.entityId = alt.id;
    }

    const traderTpl = NPC_SELLERS[Math.floor(rng() * NPC_SELLERS.length)];
    const offerVal = estimateAssetValue(offerA, world);
    const reqVal = estimateAssetValue(reqA, world);

    // Balance big value difference with optional currency sweetening
    let offeredCurrencyAmount = 0;
    let requestedCurrencyAmount = 0;
    const diff = reqVal - offerVal;
    if (diff > 25) {
      offeredCurrencyAmount = Math.round(diff * (0.85 + rng() * 0.2));
    } else if (diff < -25) {
      requestedCurrencyAmount = Math.round(Math.abs(diff) * (0.85 + rng() * 0.25));
    }

    requests.push({
      id: makeId('trd'),
      posterType: 'npc',
      posterId: makeId('npc'),
      posterName: traderTpl.name,
      npcProfile: {
        name: traderTpl.name,
        personality: traderTpl.personality,
        patience: traderTpl.maxPatience,
        maxPatience: traderTpl.maxPatience,
        priceBias: traderTpl.priceBias,
        quote: traderTpl.quote,
      },
      offeredItems: [offerA],
      offeredCurrencyId: offeredCurrencyAmount > 0 ? currencyId : undefined,
      offeredCurrencyAmount: offeredCurrencyAmount > 0 ? offeredCurrencyAmount : undefined,
      requestedItems: [reqA],
      requestedCurrencyId: requestedCurrencyAmount > 0 ? currencyId : undefined,
      requestedCurrencyAmount: requestedCurrencyAmount > 0 ? requestedCurrencyAmount : undefined,
      note: traderTpl.quote,
      roundsRemaining: 4,
      createdAt: now - i * 1000,
    });
  }

  return requests;
}

export interface TradeRoundResolution {
  remainingTrades: MarketTradeRequest[];
  fulfilledPlayerTrades: Array<{ trade: MarketTradeRequest; fillerName: string }>;
  logLines: string[];
}

export function simulateNpcTradeFills(
  tradeRequests: MarketTradeRequest[],
  world: WorldData,
  rng: () => number = Math.random
): TradeRoundResolution {
  const remainingTrades: MarketTradeRequest[] = [];
  const fulfilledPlayerTrades: Array<{ trade: MarketTradeRequest; fillerName: string }> = [];
  const logLines: string[] = [];

  for (const tr of tradeRequests) {
    if (tr.posterType === 'player') {
      const npc = NPC_SELLERS[Math.floor(rng() * NPC_SELLERS.length)];
      const offeredVal =
        estimateAssetListValue(tr.offeredItems, world) + (tr.offeredCurrencyAmount ?? 0);
      const requestedVal =
        estimateAssetListValue(tr.requestedItems, world) + (tr.requestedCurrencyAmount ?? 0);

      // An NPC inspects whether what the player offers meets or beats what the player asks for
      const generosity =
        npc.personality === 'whale'
          ? 0.8
          : npc.personality === 'collector'
            ? 0.85
            : npc.personality === 'fair'
              ? 0.95
              : 1.05;
      const fillThreshold = Math.max(10, Math.round(requestedVal * generosity));

      if (offeredVal >= fillThreshold && rng() < 0.7) {
        fulfilledPlayerTrades.push({ trade: tr, fillerName: npc.name });
        logLines.push(`${npc.name} fulfilled ${tr.posterName}'s trade request!`);
        continue;
      }

      const nextRounds = Math.max(0, tr.roundsRemaining - 1);
      if (nextRounds <= 0) {
        // Player trades stay open until cancelled or fulfilled, resetting cooldown ticks
        remainingTrades.push({ ...tr, roundsRemaining: 2 });
      } else {
        remainingTrades.push({ ...tr, roundsRemaining: nextRounds });
      }
      continue;
    }

    // NPC request age check
    const nextRounds = Math.max(0, tr.roundsRemaining - 1);
    if (nextRounds > 0) {
      remainingTrades.push({ ...tr, roundsRemaining: nextRounds });
    }
  }

  return {
    remainingTrades,
    fulfilledPlayerTrades,
    logLines,
  };
}
