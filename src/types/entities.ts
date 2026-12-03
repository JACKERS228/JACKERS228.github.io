import type { IconRef, ImageRef } from './media';

export type AbilityTrigger =
  | 'on_play'
  | 'on_attack'
  | 'on_damaged'
  | 'on_defeat'
  | 'turn_start'
  | 'turn_end'
  | 'activated'
  | 'passive'
  | 'on_evolve'
  | 'on_equip';

export type AbilityTarget =
  | 'self'
  | 'chosen_enemy'
  | 'random_enemy'
  | 'all_enemies'
  | 'enemy_player'
  | 'chosen_ally'
  | 'all_allies'
  | 'friendly_player'
  | 'equipped_host';

export type EffectType =
  | 'damage'
  | 'heal'
  | 'buff_stat'
  | 'debuff_stat'
  | 'gain_resource'
  | 'drain_resource'
  | 'draw_cards'
  | 'discard_cards'
  | 'apply_status'
  | 'summon_token'
  | 'destroy'
  | 'trigger_evolve'
  | 'revive_from_graveyard'
  | 'search_deck_discard'
  | 'search_deck_play';

export interface AbilityEffect {
  id: string;
  type: EffectType;
  target: AbilityTarget;
  amount: number;
  scaleByStatId?: string;
  scaleMultiplier?: number;
  statId?: string;
  resourceId?: string;
  statusId?: string;
  durationTurns?: number;
  deckSource?: 'self' | 'opponent';
  reviveDestination?: 'board' | 'hand';
  forcePlaySide?: 'caster' | 'owner';
  tokenName?: string;
  tokenHp?: number;
  tokenAtk?: number;
  tokenDef?: number;
  tokenStats?: Record<string, number>;
  tokenImage?: ImageRef;
  tokenIcon?: IconRef;
  tokenColor?: string;
  tokenAbilities?: AbilityDef[];
}

export type AbilityConditionKind =
  | 'always'
  | 'self_hp_below_pct'
  | 'has_element'
  | 'has_class'
  | 'has_race'
  | 'has_trait'
  | 'board_count_gte'
  | 'has_pet_or_equip'
  | 'resource_gte';

export interface AbilityCondition {
  kind: AbilityConditionKind;
  value: string | number;
  resourceId?: string;
}

export type AbilityVisualEffectKind = 'none' | 'particle' | 'animated_image';
export type AbilityParticleStyle = 'beam' | 'orb' | 'bolt';

export interface AbilityVisualEffect {
  kind: AbilityVisualEffectKind;
  particleStyle?: AbilityParticleStyle;
  color?: string;
  secondaryColor?: string;
  image?: ImageRef;
}

export type BattlerIdleAnimation = 'none' | 'bounce' | 'float' | 'sway';

export interface Battler2DConfig {
  image?: ImageRef;
  idleAnimation: BattlerIdleAnimation;
  scale?: number;
}

export type AbilityDisplayStyle = 'short_box' | 'full_box' | 'banner' | 'pill' | 'minimal';

export interface AbilityDef {
  id: string;
  name: string;
  description: string;
  manualDescription?: boolean;
  trigger: AbilityTrigger;
  resourceCosts: Record<string, number>;
  cooldownTurns: number;
  condition: AbilityCondition;
  effects: AbilityEffect[];
  visualEffect?: AbilityVisualEffect;
  icon?: IconRef;
  textColor?: string;
  accentColor?: string;
  displayStyle?: AbilityDisplayStyle;
}

export interface CharacterCard {
  id: string;
  name: string;
  subtitle: string;
  image?: ImageRef;
  battler2D?: Battler2DConfig;
  lore: string;
  rarityId: string;
  setId?: string;
  elementId?: string;
  classId?: string;
  raceId?: string;
  traitIds: string[];
  stats: Record<string, number>;
  playCosts: Record<string, number>;
  variationArtOverrides: Record<string, ImageRef>;
  evolvesFromId?: string;
  evolutionStage: number;
  evolutionRequirement?: string;
  abilities: AbilityDef[];
  showTypeIcon?: boolean;
  typeIconOverride?: IconRef;
  tags: string[];
  createdAt: number;
}

export interface PetDef {
  id: string;
  name: string;
  image?: ImageRef;
  battler2D?: Battler2DConfig;
  lore: string;
  rarityId: string;
  setId?: string;
  categoryId?: string;
  ecosystemStatBonuses: Record<string, number>;
  tcgStats: Record<string, number>;
  playCosts: Record<string, number>;
  abilities: AbilityDef[];
  showTypeIcon?: boolean;
  typeIconOverride?: IconRef;
  usableAsTcgCard: boolean;
  usableInEcosystem: boolean;
  tags: string[];
  createdAt: number;
}

export interface EquipmentDef {
  id: string;
  name: string;
  image?: ImageRef;
  lore: string;
  rarityId: string;
  setId?: string;
  slotId: string;
  statBonuses: Record<string, number>;
  playCosts: Record<string, number>;
  abilities: AbilityDef[];
  showTypeIcon?: boolean;
  typeIconOverride?: IconRef;
  usableAsTcgCard: boolean;
  usableInEcosystem: boolean;
  tags: string[];
  createdAt: number;
}

export interface StudioState {
  cards: CharacterCard[];
  pets: PetDef[];
  equipment: EquipmentDef[];
}
