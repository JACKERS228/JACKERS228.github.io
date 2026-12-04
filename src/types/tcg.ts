import type { ImageRef } from './media';
import type { BattleRuleset } from './battle';

export type CardKind = 'character' | 'pet' | 'equipment' | 'instant';

export interface CardGradeRecord {
  tierId: string;
  gradeNumber: number;
  label: string;
  shortLabel: string;
  color: string;
  valueMultiplier: number;
  gradedAt: number;
  certNumber: string;
  year?: number;
}

export interface PackSlotRule {
  id: string;
  label: string;
  count: number;
  allowedRarityIds: string[];
  forcedVariationId?: string;
  allowCharacters?: boolean;
  allowPets?: boolean;
  allowEquipment?: boolean;
  allowInstants?: boolean;
}

export type Object3DWrapPattern = 'solid' | 'stripes' | 'foil_grid' | 'metallic' | 'custom_image';

export interface Object3DWrapConfig {
  pattern: Object3DWrapPattern;
  secondaryColor?: string;
  sideImage?: ImageRef;
  sideDisplayMode?: 'title' | 'custom_image';
}

export interface BoosterPackDef {
  id: string;
  name: string;
  description: string;
  wrapperImage?: ImageRef;
  accentColor: string;
  wrap3D?: Object3DWrapConfig;
  cardsPerPack: number;
  poolMode: 'all' | 'tags' | 'explicit' | 'set';
  poolSetId?: string;
  /** Optional Set ID assigned to the pack itself — overrides pulled cards' Set unless left unset */
  assignedSetId?: string;
  /** Purchase prices in defined currencies */
  prices: Array<{ currencyId: string; amount: number }>;
  poolTags: string[];
  explicitCardIds: string[];
  includeStandalonePets: boolean;
  includeStandaloneEquipment: boolean;
  includeStandaloneInstants?: boolean;
  rarityWeights: Record<string, number>;
  slotRules: PackSlotRule[];
  rollVariations: boolean;
  variationChanceOverrides: Record<string, number>;
  createdAt: number;
}

export interface BoxSetFeaturedPromo {
  cardKind: CardKind;
  entityId: string;
  variationId: string;
  badgeLabel?: string;
  statBoosts: Record<string, number>;
}

export interface BoxSetDef {
  id: string;
  name: string;
  description: string;
  boxImage?: ImageRef;
  accentColor: string;
  wrap3D?: Object3DWrapConfig;
  prices: Array<{ currencyId: string; amount: number }>;
  featuredPromo?: BoxSetFeaturedPromo;
  includedPacks: Array<{ packId: string; quantity: number }>;
  createdAt: number;
}

export interface CollectionEntry {
  /** Composite key: `${cardKind}:${entityId}:${variationId}` (with optional `:${setId}` / promo suffix) */
  id: string;
  cardKind: CardKind;
  entityId: string;
  variationId: string;
  setId?: string;
  promoStatBoosts?: Record<string, number>;
  promoLabel?: string;
  grade?: CardGradeRecord;
  quantity: number;
  obtainedFromPacks: number;
  obtainedDirect: number;
  firstObtainedAt: number;
}

export interface DeckCardRef {
  cardKind: CardKind;
  entityId: string;
  variationId: string;
  promoStatBoosts?: Record<string, number>;
  promoLabel?: string;
  count: number;
}

export interface DeckDef {
  id: string;
  name: string;
  description: string;
  rulesetId?: string;
  coverImage?: ImageRef;
  boxColor?: string;
  wrap3D?: Object3DWrapConfig;
  cards: DeckCardRef[];
  createdAt: number;
}

export interface CollectionBinderDef {
  id: string;
  name: string;
  description: string;
  coverColor: string;
  spineColor: string;
  coverImage?: ImageRef;
  slotsPerPage: number;
  /** Ordered array of CollectionEntry IDs (or empty string '' for blank pockets) */
  entryIds: string[];
  createdAt: number;
}

export interface PackPullItem {
  cardKind: CardKind;
  entityId: string;
  variationId: string;
  rarityId: string;
  setId?: string;
  promoStatBoosts?: Record<string, number>;
  promoLabel?: string;
  slotLabel?: string;
}

export interface PackPullRecord {
  id: string;
  packId: string;
  packName: string;
  openedAt: number;
  pulls: PackPullItem[];
}

export type MarketItemType = 'card' | 'booster_pack' | 'box_set' | 'bundle';

export interface MarketAssetSpec {
  itemType: 'card' | 'booster_pack' | 'box_set';
  cardKind?: CardKind;
  entityId?: string;
  variationId?: string;
  setId?: string;
  promoStatBoosts?: Record<string, number>;
  promoLabel?: string;
  grade?: CardGradeRecord;
  packId?: string;
  boxId?: string;
  bundleTitle?: string;
  bundleItems?: MarketAssetSpec[];
  quantity: number;
}

export type MarketNpcPersonality =
  | 'fair'
  | 'greedy'
  | 'impatient'
  | 'collector'
  | 'bargain_hunter'
  | 'whale';

export interface MarketNpcProfile {
  name: string;
  personality: MarketNpcPersonality;
  patience: number;
  maxPatience: number;
  priceBias: number;
  quote: string;
}

export interface MarketListing {
  id: string;
  sellerType: 'npc' | 'player';
  sellerId: string;
  sellerName: string;
  npcProfile?: MarketNpcProfile;
  itemType: MarketItemType;
  cardKind?: CardKind;
  entityId?: string;
  variationId?: string;
  setId?: string;
  promoStatBoosts?: Record<string, number>;
  promoLabel?: string;
  grade?: CardGradeRecord;
  packId?: string;
  boxId?: string;
  bundleTitle?: string;
  bundleItems?: MarketAssetSpec[];
  quantity: number;
  listingMode: 'fixed' | 'auction';
  currencyId: string;
  estimatedValue: number;
  askingPrice: number;
  buyoutPrice?: number;
  currentBid: number;
  highestBidderType?: 'npc' | 'player';
  highestBidderName?: string;
  roundsRemaining: number;
  haggleHistory?: Array<{
    from: 'player' | 'npc';
    amount?: number;
    message: string;
  }>;
  haggleLocked?: boolean;
  createdAt: number;
}

export interface MarketTradeRequest {
  id: string;
  posterType: 'npc' | 'player';
  posterId: string;
  posterName: string;
  npcProfile?: MarketNpcProfile;
  offeredItems: MarketAssetSpec[];
  offeredCurrencyId?: string;
  offeredCurrencyAmount?: number;
  requestedItems: MarketAssetSpec[];
  requestedCurrencyId?: string;
  requestedCurrencyAmount?: number;
  note?: string;
  roundsRemaining: number;
  createdAt: number;
}

export interface MarketState {
  listings: MarketListing[];
  tradeRequests?: MarketTradeRequest[];
  lastRefreshAt?: number;
  lastAdvanceAt?: number;
  activityLog: Array<{
    id: string;
    text: string;
    createdAt: number;
  }>;
}

export interface TCGState {
  boosterPacks: BoosterPackDef[];
  boxSets: BoxSetDef[];
  collection: CollectionEntry[];
  binders: CollectionBinderDef[];
  decks: DeckDef[];
  rulesets: BattleRuleset[];
  pullHistory: PackPullRecord[];
  market?: MarketState;
}
