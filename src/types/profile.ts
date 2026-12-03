import type { ImageRef } from './media';
import type {
  CollectionBinderDef,
  CollectionEntry,
  DeckDef,
  PackPullRecord,
} from './tcg';
import type { EcosystemState } from './ecosystem';

export interface PlayerProfile {
  id: string;
  name: string;
  avatarColor: string;
  avatarImage?: ImageRef;
  createdAt: number;
  currencies: Record<string, number>;
  /** Unopened booster pack counts keyed by BoosterPackDef.id */
  packInventory: Record<string, number>;
  /** Unopened collector box set counts keyed by BoxSetDef.id */
  boxInventory: Record<string, number>;
  collection: CollectionEntry[];
  binders: CollectionBinderDef[];
  decks: DeckDef[];
  pullHistory: PackPullRecord[];
  /** 1 unlocked by default, up to 3 max */
  unlockedChampionSlots: number;
  /** Up to unlockedChampionSlots living EcosystemCharacter IDs designated as this profile's Champions */
  championCharacterIds: string[];
  /** Each profile maintains its own independent Living Ecosystem simulation */
  ecosystem: EcosystemState;
}
