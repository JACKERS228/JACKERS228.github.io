import type { AbilityDef } from './entities';
import type { IconRef, ImageRef } from './media';

export interface FeatureToggles {
  rarities: boolean;
  variations: boolean;
  evolutions: boolean;
  stats: boolean;
  elements: boolean;
  elementAdvantage: boolean;
  classes: boolean;
  races: boolean;
  personalityTraits: boolean;
  abilities: boolean;
  statuses: boolean;
  pets: boolean;
  equipment: boolean;
  sets: boolean;
  currencies: boolean;
  sandboxFreeMode: boolean;
  characterAge: boolean;
  ecosystemLevels: boolean;
  ecosystemLineages: boolean;
  ecosystemPermadeath: boolean;
  ecosystemFactions: boolean;
  battlers2D: boolean;
  abilityVisualEffects: boolean;
  card3DTilt: boolean;
  objects3D: boolean;
}

export interface MarketConfig {
  cooldownEnabled: boolean;
  refreshCooldownSeconds: number;
  advanceCooldownSeconds: number;
}

export interface LevelingConfig {
  maxLevel: number;
  baseXpToNext: number;
  xpGrowthMultiplier: number;
  /** Percentage boost per level above 1 (e.g. 10 = +10% per level) */
  statGrowthPctPerLevel: number;
  /** Optional flat bonus per level above 1 per statId */
  flatGrowthPerLevel: Record<string, number>;
  xpPerWin: number;
  xpPerLoss: number;
  xpPerBossSlain: number;
}

export interface CardSetDef {
  id: string;
  name: string;
  code: string;
  description: string;
  color: string;
  iconColor?: string;
  labelColor?: string;
  icon?: IconRef;
  iconDisplayMode?: IconDisplayMode;
  bannerImage?: ImageRef;
  releaseOrder: number;
  cardBack?: CardBackConfig;
}

export interface CurrencyDef {
  id: string;
  name: string;
  shortLabel: string;
  color: string;
  iconColor?: string;
  labelColor?: string;
  icon: IconRef;
  iconDisplayMode?: IconDisplayMode;
  startingAmount: number;
}

export interface ChampionSlotCost {
  currencyId: string;
  amount: number;
}

export interface ChampionConfig {
  slot2Cost: ChampionSlotCost;
  slot3Cost: ChampionSlotCost;
}

export type IconDisplayMode = 'both' | 'icon_only' | 'label_only';

export type FoilStyle =
  | 'none'
  | 'shimmer'
  | 'holo'
  | 'prismatic'
  | 'gold'
  | 'nebula'
  | 'ember'
  | 'frost'
  | 'void'
  | 'stained_glass'
  | 'chromatic_pulse';

export interface RarityDef {
  id: string;
  name: string;
  color: string;
  iconColor?: string;
  labelColor?: string;
  foilStyle: FoilStyle;
  defaultWeight: number;
  statMultiplier: number;
  icon?: IconRef;
  iconDisplayMode?: IconDisplayMode;
  replaceTextWithIcon?: boolean;
  order: number;
}

export type StatBattleRole = 'health' | 'attack' | 'defense' | 'speed' | 'custom';
export type StatPlacement = 'bottom' | 'top_header' | 'image_pane' | 'side_left_top' | 'side_right_top';
export type StatOverlayShape = 'capsule' | 'box' | 'rounded_box';
export type StatDisplayStyle = 'box' | 'rounded_box' | 'bubble' | 'pill' | 'diamond' | 'minimal';
export type CardBackPattern = 'ornate' | 'geometric' | 'starfield' | 'minimal' | 'none';

export interface CardTypeIconConfig {
  visible: boolean;
  icon?: IconRef;
}

export interface CardBackConfig {
  image?: ImageRef;
  backgroundColor: string;
  accentColor: string;
  pattern: CardBackPattern;
  centerIcon?: IconRef;
  label?: string;
}

export interface CardAppearanceConfig {
  statBottomStyle: StatDisplayStyle;
  universalCardBackOverride: boolean;
  universalCardBack: CardBackConfig;
  cardTypeIcons: {
    character: CardTypeIconConfig;
    pet: CardTypeIconConfig;
    equipment: CardTypeIconConfig;
    boss: CardTypeIconConfig;
  };
}

export interface StatDef {
  id: string;
  name: string;
  shortLabel: string;
  color: string;
  iconColor?: string;
  labelColor?: string;
  min: number;
  max: number;
  defaultValue: number;
  battleRole: StatBattleRole;
  icon?: IconRef;
  iconDisplayMode?: IconDisplayMode;
  replaceTextWithIcon?: boolean;
  cardPlacement?: StatPlacement;
  overlayShape?: StatOverlayShape;
}

export type FrameTreatment =
  | 'standard'
  | 'foil'
  | 'full-art'
  | 'dark'
  | 'gold'
  | 'neon_cyber'
  | 'ancient_relic'
  | 'celestial_halo'
  | 'shadow_rift'
  | 'crystal_prism';

export interface VariationDef {
  id: string;
  name: string;
  badgeText: string;
  frameTreatment: FrameTreatment;
  isFullArt?: boolean;
  pullChance: number;
  statBonusPct: number;
  color: string;
  iconColor?: string;
  labelColor?: string;
  icon?: IconRef;
  iconDisplayMode?: IconDisplayMode;
  replaceTextWithIcon?: boolean;
}

export interface ElementDef {
  id: string;
  name: string;
  color: string;
  iconColor?: string;
  labelColor?: string;
  icon: IconRef;
  iconDisplayMode?: IconDisplayMode;
}

export interface ClassDef {
  id: string;
  name: string;
  color: string;
  iconColor?: string;
  labelColor?: string;
  description: string;
  icon?: IconRef;
  iconDisplayMode?: IconDisplayMode;
  replaceTextWithIcon?: boolean;
  /** Shared battle abilities granted to all cards of this class */
  abilities?: AbilityDef[];
}

export interface RaceDef {
  id: string;
  name: string;
  color: string;
  iconColor?: string;
  labelColor?: string;
  description: string;
  defaultLifespan?: number;
  icon?: IconRef;
  iconDisplayMode?: IconDisplayMode;
  replaceTextWithIcon?: boolean;
}

export type TraitCategory = 'social' | 'combat' | 'temperament' | 'ambition' | 'custom';

export interface TraitDef {
  id: string;
  name: string;
  color: string;
  iconColor?: string;
  labelColor?: string;
  category: TraitCategory;
  description: string;
  icon?: IconRef;
  iconDisplayMode?: IconDisplayMode;
  replaceTextWithIcon?: boolean;
  /** Positive bonuses or negative penalties applied to matching card/character stats */
  statModifiers?: Record<string, number>;
  /** Battle abilities granted by this personality trait */
  abilities?: AbilityDef[];
}

export type StatusBehavior =
  | { type: 'damage_over_time'; amount: number; isPercentMaxHp: boolean }
  | { type: 'heal_over_time'; amount: number; isPercentMaxHp: boolean }
  | { type: 'shield_absorb'; amount: number }
  | { type: 'prevent_action'; blocksAttack: boolean; blocksAbility: boolean }
  | { type: 'force_target' }
  | { type: 'untargetable' }
  | { type: 'lifesteal_pct'; percent: number }
  | { type: 'stat_modifier'; statId: string; amount: number; isPercent: boolean }
  | { type: 'damage_taken_mult'; multiplier: number }
  | { type: 'resource_per_turn'; resourceId: string; amount: number };

export type StatusPolarity = 'buff' | 'debuff' | 'neutral';

export interface StatusDef {
  id: string;
  name: string;
  description: string;
  color: string;
  iconColor?: string;
  labelColor?: string;
  icon: IconRef;
  iconDisplayMode?: IconDisplayMode;
  replaceTextWithIcon?: boolean;
  polarity: StatusPolarity;
  stackable: boolean;
  defaultDuration: number;
  behaviors: StatusBehavior[];
}

export interface PetCategoryDef {
  id: string;
  name: string;
  color: string;
  iconColor?: string;
  labelColor?: string;
  icon?: IconRef;
  iconDisplayMode?: IconDisplayMode;
  replaceTextWithIcon?: boolean;
}

export interface EquipmentSlotDef {
  id: string;
  name: string;
  maxEquipped: number;
  color?: string;
  iconColor?: string;
  labelColor?: string;
  icon?: IconRef;
  iconDisplayMode?: IconDisplayMode;
  replaceTextWithIcon?: boolean;
}

export interface BossTierDef {
  id: string;
  name: string;
  color: string;
  iconColor?: string;
  labelColor?: string;
  badgeText: string;
  icon?: IconRef;
  iconDisplayMode?: IconDisplayMode;
  replaceTextWithIcon?: boolean;
  order: number;
}

export interface RelationshipTypeDef {
  id: string;
  name: string;
  color: string;
  iconColor?: string;
  labelColor?: string;
  isRomantic?: boolean;
  isMarriage?: boolean;
  isHostile?: boolean;
  icon?: IconRef;
  iconDisplayMode?: IconDisplayMode;
  replaceTextWithIcon?: boolean;
}

export interface WorldSettings {
  featureToggles: FeatureToggles;
  rarities: RarityDef[];
  stats: StatDef[];
  variations: VariationDef[];
  elements: ElementDef[];
  /** attackerElementId -> defenderElementId -> damage multiplier (e.g. 1.5 or 0.75) */
  elementAdvantageMatrix: Record<string, Record<string, number>>;
  classes: ClassDef[];
  races: RaceDef[];
  traits: TraitDef[];
  statuses: StatusDef[];
  petCategories: PetCategoryDef[];
  equipmentSlots: EquipmentSlotDef[];
  bossTiers: BossTierDef[];
  relationshipTypes: RelationshipTypeDef[];
  sets: CardSetDef[];
  levelingConfig: LevelingConfig;
  currencies: CurrencyDef[];
  championConfig: ChampionConfig;
  marketConfig?: MarketConfig;
  presentation?: AppPresentationConfig;
  cardAppearance?: CardAppearanceConfig;
}

export type AppFontFamily =
  | 'inter'
  | 'serif'
  | 'mono'
  | 'cinzel'
  | 'rounded'
  | 'system';

export interface AppPresentationConfig {
  appName: string;
  appSubtitle: string;
  appIcon?: IconRef;
  windowBgColor: string;
  surfaceColor: string;
  headerColor: string;
  borderColor: string;
  primaryAccentColor: string;
  secondaryAccentColor: string;
  textColor: string;
  fontFamily: AppFontFamily;
  headingFontFamily: AppFontFamily;
}
