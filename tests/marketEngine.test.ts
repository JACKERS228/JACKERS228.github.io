import { describe, expect, it } from 'vitest';
import { createSampleUniverse } from '../src/data/sampleUniverse';
import {
  estimateAssetListValue,
  estimateBoxSetValue,
  estimateCardValue,
  estimatePackValue,
  evaluateHaggleOffer,
  formatCardEntryDisplayName,
  generateNpcMarketListings,
  generateNpcTradeRequests,
  simulateNpcAuctionRound,
  simulateNpcTradeFills,
} from '../src/engine/marketEngine';
import { applyBuyBoxSet, applyOpenBoxSet } from '../src/engine/profileEconomy';
import type { MarketListing, MarketTradeRequest } from '../src/types';

describe('marketEngine & box sets', () => {
  it('estimates values scaling cleanly across variations, promo boosts, packs, and box sets', () => {
    const world = createSampleUniverse();
    const kaelen = world.studio.cards[0];
    const baseVal = estimateCardValue('character', kaelen.id, 'var_std', world);
    const foilVal = estimateCardValue('character', kaelen.id, 'var_foil', world);
    const promoBoostedVal = estimateCardValue('character', kaelen.id, 'var_foil', world, {
      stat_atk: 15,
      stat_hp: 25,
    });

    expect(baseVal).toBeGreaterThan(0);
    expect(foilVal).toBeGreaterThanOrEqual(baseVal);
    expect(promoBoostedVal).toBeGreaterThan(foilVal);

    const pack = world.tcg.boosterPacks[0];
    expect(estimatePackValue(pack, world)).toBeGreaterThan(0);

    const box = world.tcg.boxSets[0];
    expect(box).toBeDefined();
    expect(estimateBoxSetValue(box, world)).toBeGreaterThan(estimatePackValue(pack, world));
  });

  it('buys and opens a Collector Box Set granting its featured promo with boosts and included packs', () => {
    const world = createSampleUniverse();
    const box = world.tcg.boxSets[0];
    const firstPrice = box.prices[0];
    const currencyId = firstPrice?.currencyId ?? 'cur_gold';
    const price = firstPrice?.amount ?? 100;

    // Ensure profile has enough currency
    world.profiles[0].currencies[currencyId] = price + 500;
    const colBefore = world.profiles[0].collection.length;
    const packCountBefore = world.profiles[0].packInventory[box.includedPacks[0].packId] ?? 0;
    const boxCountBefore = world.profiles[0].boxInventory[box.id] ?? 0;

    const buyRes = applyBuyBoxSet(world, box.id, currencyId, 1);
    expect(buyRes.ok).toBe(true);
    expect(buyRes.world.profiles[0].currencies[currencyId]).toBe(500);
    expect(buyRes.world.profiles[0].boxInventory[box.id]).toBe(boxCountBefore + 1);

    const openRes = applyOpenBoxSet(buyRes.world, box.id);
    expect(openRes.ok).toBe(true);
    expect(openRes.world.profiles[0].boxInventory[box.id]).toBe(boxCountBefore);
    expect(openRes.promoAdded).toBeDefined();
    expect(openRes.promoAdded?.promoLabel).toBe(box.featuredPromo?.badgeLabel);
    expect(openRes.packsAdded.length).toBeGreaterThan(0);

    // Promo entry added to collection cleanly + packs credited
    expect(openRes.world.profiles[0].collection.length).toBeGreaterThanOrEqual(colBefore + 1);
    expect(openRes.world.profiles[0].packInventory[box.includedPacks[0].packId]).toBe(
      packCountBefore + box.includedPacks[0].quantity
    );
  });

  it('generates NPC listings and evaluates accept, counter, and insult walk-away during haggling', () => {
    const world = createSampleUniverse();
    const listings = generateNpcMarketListings(world, 6, () => 0.25);
    expect(listings.length).toBe(6);

    const baseListing: MarketListing = {
      id: 'mkt_test_1',
      sellerType: 'npc',
      sellerId: 'npc_1',
      sellerName: 'Merchant Rowan',
      npcProfile: {
        name: 'Merchant Rowan',
        personality: 'fair',
        patience: 3,
        maxPatience: 3,
        priceBias: 1.0,
        quote: 'Fair deal!',
      },
      itemType: 'card',
      cardKind: 'character',
      entityId: world.studio.cards[0].id,
      variationId: 'var_std',
      quantity: 1,
      listingMode: 'fixed',
      currencyId: 'cur_gold',
      estimatedValue: 100,
      askingPrice: 110,
      currentBid: 0,
      roundsRemaining: 0,
      createdAt: 1,
    };

    // Extreme lowball triggers walk-away
    const insultRes = evaluateHaggleOffer(baseListing, 20, () => 0.5);
    expect(insultRes.walkedAway).toBe(true);
    expect(insultRes.accepted).toBe(false);
    expect(insultRes.updatedListing.haggleLocked).toBe(true);

    // Moderate offer gets countered downward with patience reduced
    const counterRes = evaluateHaggleOffer(baseListing, 80, () => 0.8);
    expect(counterRes.countered).toBe(true);
    expect(counterRes.finalPrice).toBeLessThan(110);
    expect(counterRes.finalPrice).toBeGreaterThanOrEqual(80);
    expect(counterRes.updatedListing.npcProfile?.patience).toBe(2);

    // Acceptable offer near asking succeeds
    const acceptRes = evaluateHaggleOffer(baseListing, 105, () => 0.2);
    expect(acceptRes.accepted).toBe(true);
    expect(acceptRes.finalPrice).toBe(105);
  });

  it('resolves player fixed sales and NPC auction bidding across rounds', () => {
    const world = createSampleUniverse();
    const listings: MarketListing[] = [
      {
        id: 'mkt_player_fixed',
        sellerType: 'player',
        sellerId: world.profiles[0].id,
        sellerName: world.profiles[0].name,
        itemType: 'booster_pack',
        packId: world.tcg.boosterPacks[0].id,
        quantity: 2,
        listingMode: 'fixed',
        currencyId: 'cur_gold',
        estimatedValue: 100,
        askingPrice: 80,
        currentBid: 0,
        roundsRemaining: 0,
        createdAt: 1,
      },
      {
        id: 'mkt_npc_auction',
        sellerType: 'npc',
        sellerId: 'npc_1',
        sellerName: 'Lord Aurelius',
        itemType: 'card',
        cardKind: 'character',
        entityId: world.studio.cards[0].id,
        variationId: 'var_std',
        quantity: 1,
        listingMode: 'auction',
        currencyId: 'cur_gold',
        estimatedValue: 100,
        askingPrice: 90,
        currentBid: 105,
        highestBidderType: 'player',
        highestBidderName: world.profiles[0].name,
        roundsRemaining: 1,
        createdAt: 2,
      },
    ];

    // With rng returning 0.1, fair/npc buyer buys fixed listing at 80*2=160 and NPC auction ends with player winning
    const res = simulateNpcAuctionRound(listings, world, () => 0.9);
    // At 0.9 rng, fixed sale skips (rng >= 0.65) and NPC won't outbid (rng >= 0.55), so player wins auction!
    expect(res.wonByPlayer.length).toBe(1);
    expect(res.wonByPlayer[0].id).toBe('mkt_npc_auction');

    // Now test player fixed sale closing cleanly at rng = 0.1
    const fixedOnlyRes = simulateNpcAuctionRound([listings[0]], world, () => 0.1);
    expect(fixedOnlyRes.playerRevenueByCurrency.cur_gold).toBe(160);
    expect(fixedOnlyRes.nextListings.length).toBe(0);
  });

  it('differentiates card variants vs standard, generates NPC multi-card bundles, and evaluates trade requests', () => {
    const world = createSampleUniverse();
    const card = world.studio.cards[0];

    const stdLabel = formatCardEntryDisplayName(
      { cardKind: 'character', entityId: card.id, variationId: 'var_std' },
      world
    );
    const foilLabel = formatCardEntryDisplayName(
      { cardKind: 'character', entityId: card.id, variationId: 'var_foil', promoLabel: 'BOX PROMO' },
      world
    );
    expect(stdLabel).toContain('[Standard]');
    expect(foilLabel).toContain('[Foil]');
    expect(foilLabel).toContain('BOX PROMO');
    expect(stdLabel).not.toBe(foilLabel);

    // Force rng sequence to hit NPC bundle generation (>0.72 rollType)
    let step = 0;
    const bundleRolls = [0.1, 0.85, 0.5, 0.2, 0.1, 0.3, 0.4, 0.5];
    const listings = generateNpcMarketListings(world, 3, () => bundleRolls[step++ % bundleRolls.length]);
    const bundle = listings.find((l) => l.itemType === 'bundle');
    expect(bundle).toBeDefined();
    expect((bundle?.bundleItems?.length ?? 0)).toBeGreaterThanOrEqual(1);
    expect(bundle?.estimatedValue).toBe(estimateAssetListValue(bundle!.bundleItems!, world));

    // Trade requests generation & NPC fill simulation
    const npcTrades = generateNpcTradeRequests(world, 3, () => 0.3);
    expect(npcTrades.length).toBe(3);

    const fairTrade: MarketTradeRequest = {
      id: 'trd_fair',
      posterType: 'player',
      posterId: world.profiles[0].id,
      posterName: world.profiles[0].name,
      offeredItems: [
        { itemType: 'card', cardKind: 'character', entityId: world.studio.cards[1].id, variationId: 'var_foil', quantity: 2 },
      ],
      requestedItems: [
        { itemType: 'card', cardKind: 'character', entityId: world.studio.cards[0].id, variationId: 'var_std', quantity: 1 },
      ],
      roundsRemaining: 3,
      createdAt: 1,
    };
    const unfairTrade: MarketTradeRequest = {
      ...fairTrade,
      id: 'trd_unfair',
      offeredItems: [],
      offeredCurrencyId: 'cur_gold',
      offeredCurrencyAmount: 1,
      requestedItems: [
        { itemType: 'box_set', boxId: world.tcg.boxSets[0].id, quantity: 1 },
      ],
    };

    const fillRes = simulateNpcTradeFills([fairTrade, unfairTrade], world, () => 0.1);
    expect(fillRes.fulfilledPlayerTrades.some((x) => x.trade.id === 'trd_fair')).toBe(true);
    expect(fillRes.fulfilledPlayerTrades.some((x) => x.trade.id === 'trd_unfair')).toBe(false);
    expect(fillRes.remainingTrades.some((t) => t.id === 'trd_unfair')).toBe(true);
  });

  it('returns unsold player auction listings to returnedToPlayer when rounds expire without NPC bids', () => {
    const world = createSampleUniverse();
    const unsoldAuction: MarketListing = {
      id: 'mkt_unsold_player',
      sellerType: 'player',
      sellerId: world.profiles[0].id,
      sellerName: world.profiles[0].name,
      itemType: 'card',
      cardKind: 'character',
      entityId: world.studio.cards[0].id,
      variationId: 'var_std',
      quantity: 2,
      listingMode: 'auction',
      currencyId: 'cur_gold',
      estimatedValue: 100,
      askingPrice: 99999,
      currentBid: 0,
      roundsRemaining: 1,
      createdAt: 1,
    };

    const res = simulateNpcAuctionRound([unsoldAuction], world, () => 0.99);
    expect(res.nextListings).toHaveLength(0);
    expect(res.returnedToPlayer).toHaveLength(1);
    expect(res.returnedToPlayer[0].id).toBe('mkt_unsold_player');
    expect(res.returnedToPlayer[0].quantity).toBe(2);
  });
});
