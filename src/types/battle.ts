import type { IconRef, ImageRef } from './media';
import type { AbilityDef, AbilityVisualEffect, Battler2DConfig, InstantMode, InstantTrapTrigger } from './entities';
import type { CardKind } from './tcg';
import type { IconDisplayMode } from './world';

export type BoardMode = 'lane_tcg' | 'active_bench' | 'party_rpg';
export type BlockingMode = 'player_only' | 'no_cards_only' | 'designated';
export type WinCondition =
  | 'player_hp_zero'
  | 'ko_count'
  | 'eliminate_all_units'
  | 'resource_threshold';

export type ResourceResetMode = 'refill_to_max' | 'add_carryover' | 'reset_to_start';

export interface CustomResourceDef {
  id: string;
  name: string;
  color: string;
  iconColor?: string;
  labelColor?: string;
  icon: IconRef;
  iconDisplayMode?: IconDisplayMode;
  startingAmount: number;
  gainPerTurn: number;
  maxCap: number;
  scalingMaxPerTurn: number;
  resetMode: ResourceResetMode;
}

export type ResourceRewardTrigger =
  | 'on_ko'
  | 'on_direct_attack'
  | 'on_card_play'
  | 'on_turn_start';

export interface ResourceRewardHook {
  id: string;
  trigger: ResourceRewardTrigger;
  resourceId: string;
  amount: number;
}

export interface BattleVictoryRewards {
  currencies: Array<{ currencyId: string; amount: number }>;
  boosterPacks: Array<{ packId: string; quantity: number; chancePct: number }>;
  boxSets?: Array<{ boxId: string; quantity: number; chancePct: number }>;
  cards?: Array<{ cardKind: CardKind; entityId: string; variationId: string; quantity: number; chancePct: number }>;
}

export interface BattleRuleset {
  id: string;
  name: string;
  description: string;
  boardMode: BoardMode;
  winCondition: WinCondition;
  targetKoCount: number;
  targetResourceId?: string;
  targetResourceAmount?: number;
  startingPlayerHp: number;
  resources: CustomResourceDef[];
  resourceRewards: ResourceRewardHook[];
  deckMinSize: number;
  deckMaxSize: number;
  maxCopiesPerCard: number;
  startingHandSize: number;
  drawPerTurn: number;
  maxHandSize: number;
  maxBoardUnits: number;
  partyStartingSize?: number;
  summoningSickness: boolean;
  allowDirectPlayerAttack: boolean;
  useElementalAdvantage: boolean;
  allowEvolutionInBattle: boolean;
  allowPetCards: boolean;
  allowEquipmentCards: boolean;
  allowInstantCards?: boolean;
  /** Toggleable blocking mechanic across all TCG ruleset types */
  blockingEnabled?: boolean;
  /** 'player_only' (default), 'no_cards_only', or 'designated' */
  blockingMode?: BlockingMode;
  /** Whether excess damage beyond a blocker's HP overflows to the defending player (default true) */
  blockingOverflowToPlayer?: boolean;
  victoryRewards?: BattleVictoryRewards;
}

export interface ActiveStatusInstance {
  id: string;
  statusId: string;
  remainingTurns: number;
  stacks: number;
  shieldRemaining?: number;
}

export interface AttachedEquipmentRuntime {
  instanceId: string;
  equipmentDefId: string;
  name: string;
  slotId: string;
  image?: ImageRef;
  statBonuses: Record<string, number>;
  abilities: AbilityDef[];
}

export interface BattleCardInstance {
  instanceId: string;
  cardKind: CardKind;
  entityId: string;
  variationId: string;
  setId?: string;
  name: string;
  image?: ImageRef;
  tokenIcon?: IconRef;
  tokenColor?: string;
  battler2D?: Battler2DConfig;
  rarityId: string;
  elementId?: string;
  classId?: string;
  raceId?: string;
  traitIds: string[];
  playCosts: Record<string, number>;
  stats: Record<string, number>;
  abilities: AbilityDef[];
  evolvesFromId?: string;
  evolutionStage?: number;
  slotId?: string;
  instantMode?: InstantMode;
  trapDelayTurns?: number;
  trapTrigger?: InstantTrapTrigger;
  discardOrder?: number;
  discardedTurn?: number;
}

export interface BattleUnit {
  instanceId: string;
  cardKind: 'character' | 'pet' | 'token';
  entityId: string;
  variationId: string;
  setId?: string;
  name: string;
  image?: ImageRef;
  tokenIcon?: IconRef;
  tokenColor?: string;
  battler2D?: Battler2DConfig;
  rarityId: string;
  elementId?: string;
  classId?: string;
  raceId?: string;
  traitIds: string[];
  currentHp: number;
  maxHp: number;
  stats: Record<string, number>;
  baseStats: Record<string, number>;
  abilities: AbilityDef[];
  abilityCooldowns: Record<string, number>;
  attachedEquipment: AttachedEquipmentRuntime[];
  statuses: ActiveStatusInstance[];
  summonedTurn: number;
  hasAttackedThisTurn: boolean;
  hasUsedAbilityThisTurn?: boolean;
  isActiveSlot: boolean;
  isDesignatedBlocker?: boolean;
  evolutionStage: number;
  selfDestroyed?: boolean;
}

export interface HiddenInstantRuntime {
  instanceId: string;
  card: BattleCardInstance;
  setTurn: number;
  turnsRemaining: number;
  trapTrigger: InstantTrapTrigger;
  ownerSide: 'player' | 'opponent';
}

export interface PlayerBattleState {
  side: 'player' | 'opponent';
  name: string;
  hp: number;
  maxHp: number;
  koCount: number;
  resources: Record<string, number>;
  resourceMax: Record<string, number>;
  deck: BattleCardInstance[];
  hand: BattleCardInstance[];
  board: BattleUnit[];
  graveyard: BattleCardInstance[];
  hiddenInstants?: HiddenInstantRuntime[];
}

export interface CombatLogEntry {
  id: string;
  turn: number;
  side: 'player' | 'opponent' | 'system';
  text: string;
  sourceCardName?: string;
  sourceCardKind?: CardKind | 'token';
  sourceEquipmentName?: string;
  hostCardName?: string;
  kind:
    | 'info'
    | 'damage'
    | 'heal'
    | 'status'
    | 'resource'
    | 'ko'
    | 'system'
    | 'turn'
    | 'summon'
    | 'ability'
    | 'equip'
    | 'evolve'
    | 'discard'
    | 'instant'
    | 'synergy'
    | 'block';
}

export interface BattleActionAnimEvent {
  id: string;
  kind: 'opponent_play' | 'player_play' | 'discard' | 'attack' | 'equip' | 'evolve' | 'revive' | 'instant' | 'synergy' | 'block';
  side: 'player' | 'opponent';
  unitId?: string;
  targetUnitId?: string;
  cardName: string;
  sourceCardName?: string;
  targetName?: string;
  damage?: number;
  createdAt: number;
}

export interface BattlePendingChoice {
  id: string;
  side: 'player' | 'opponent';
  kind: 'revive_from_graveyard' | 'search_deck_discard' | 'search_deck_play' | 'play_card_from_hand';
  sourceZone: 'graveyard' | 'deck' | 'hand';
  sourceOwner: 'player' | 'opponent';
  sourceCardName: string;
  sourceEquipmentName?: string;
  hostCardName?: string;
  abilityName: string;
  prompt: string;
  minSelect: number;
  maxSelect: number;
  reviveDestination?: 'board' | 'hand';
  forcePlaySide?: 'caster' | 'owner';
  playCardType?: CardKind | 'any';
  candidates: BattleCardInstance[];
}

export interface BattlePendingBlock {
  id: string;
  attackerSide: 'player' | 'opponent';
  defenderSide: 'player' | 'opponent';
  attackerUnitId: string;
  attackerName: string;
  attackDamage: number;
  target: string | 'player';
  eligibleBlockerIds: string[];
}

export interface BattleSynergyFxEvent {
  id: string;
  synergyId: string;
  synergyName: string;
  side: 'player' | 'opponent';
  color: string;
  secondaryColor?: string;
  label?: string;
  autoWin?: boolean;
  createdAt: number;
}

export interface BattleVisualFxEvent {
  id: string;
  abilityName: string;
  casterUnitId?: string;
  casterSide: 'player' | 'opponent';
  targetUnitId?: string;
  targetSide: 'player' | 'opponent';
  effect: AbilityVisualEffect;
  createdAt: number;
}

export interface MatchState {
  id: string;
  rulesetId: string;
  mode: 'ai' | 'hotseat';
  turn: number;
  activeSide: 'player' | 'opponent';
  winner: 'player' | 'opponent' | 'draw' | null;
  winReason?: string;
  player: PlayerBattleState;
  opponent: PlayerBattleState;
  log: CombatLogEntry[];
  recentFx?: BattleVisualFxEvent[];
  recentEvents?: BattleActionAnimEvent[];
  recentSynergyFx?: BattleSynergyFxEvent[];
  triggeredSynergyIds?: string[];
  pendingChoice?: BattlePendingChoice | null;
  pendingBlock?: BattlePendingBlock | null;
}
