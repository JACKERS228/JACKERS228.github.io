import type { IconRef, ImageRef } from './media';
import type { AbilityDef } from './entities';
import type { CardKind } from './tcg';

export interface EcosystemPetInstance {
  id: string;
  petDefId: string;
  nickname?: string;
  bondLevel: number;
  notes?: string;
}

export interface EcosystemEquipmentInstance {
  id: string;
  equipmentDefId: string;
  customName?: string;
  equippedSlotId?: string;
  inheritedFromCharacterId?: string;
}

export type CharacterStatusTag = 'alive' | 'fallen' | 'widowed' | 'retired' | 'custom';

export interface CharacterDeathInfo {
  eraLabel?: string;
  causeOfDeath: string;
  executionerName?: string;
  executionerCharacterId?: string;
}

export interface EcosystemRewardConfig {
  enabled: boolean;
  grantTo: 'winners_only' | 'all_survivors';
  statBoosts: Array<{ statId: string; amount: number; chancePct: number }>;
  equipmentRewards: Array<{ equipmentDefId: string; chancePct: number }>;
  petRewards: Array<{ petDefId: string; chancePct: number }>;
  currencyRewards: Array<{ currencyId: string; amount: number; chancePct: number }>;
  boosterPackRewards: Array<{ packId: string; quantity: number; chancePct: number }>;
  boxSetRewards?: Array<{ boxId: string; quantity: number; chancePct: number }>;
  cardRewards?: Array<{ cardKind: CardKind; entityId: string; variationId: string; quantity: number; chancePct: number }>;
}

export interface EcosystemCharacter {
  id: string;
  cardId: string;
  customNameOverride?: string;
  customImageOverride?: ImageRef;
  alive: boolean;
  level: number;
  xp: number;
  /** Permanent stat boosts earned from Ecosystem combat rewards */
  bonusStats?: Record<string, number>;
  age?: number;
  ageLabel?: string;
  statusTag: CharacterStatusTag;
  customStatusLabel?: string;
  bio: string;
  titles: string[];
  parentIds: string[];
  childIds: string[];
  spouseIds: string[];
  factionId?: string;
  ownedPets: EcosystemPetInstance[];
  ownedEquipment: EcosystemEquipmentInstance[];
  record: {
    wins: number;
    losses: number;
    tournamentsWon: number;
    bossesSlain: number;
  };
  deathInfo?: CharacterDeathInfo;
  createdAt: number;
}

export interface Relationship {
  id: string;
  charAId: string;
  charBId: string;
  typeId: string;
  customLabel?: string;
  notes?: string;
}

export interface FactionRoleDef {
  id: string;
  name: string;
  rankOrder: number;
  color: string;
  icon?: IconRef;
  description: string;
  statBonuses: Record<string, number>;
  abilities: AbilityDef[];
  privileges: string[];
}

export interface Faction {
  id: string;
  name: string;
  motto: string;
  lore: string;
  color: string;
  emblem?: IconRef;
  bannerImage?: ImageRef;
  leaderCharacterId?: string;
  memberCharacterIds: string[];
  roles?: FactionRoleDef[];
  memberRoles?: Record<string, string>;
  diplomacy: Record<string, 'allied' | 'neutral' | 'war'>;
  titles: string[];
}

export interface WorldBossDef {
  id: string;
  name: string;
  subtitle: string;
  lore: string;
  image?: ImageRef;
  tierId: string;
  elementId?: string;
  classId?: string;
  raceId?: string;
  traitIds: string[];
  stats: Record<string, number>;
  abilities: AbilityDef[];
  showTypeIcon?: boolean;
  typeIconOverride?: IconRef;
  slayerTitleReward?: string;
  permadeathEnabled: boolean;
  defeatedCount: number;
  rewards?: EcosystemRewardConfig;
  createdAt: number;
}

export interface TournamentMatch {
  id: string;
  roundIndex: number;
  participantAId?: string;
  participantBId?: string;
  winnerId?: string;
  loserId?: string;
  casualtyId?: string;
  log: string[];
}

export interface LeagueTeamDef {
  id: string;
  name: string;
  color: string;
  memberIds: string[];
}

export interface LeagueFixture {
  id: string;
  roundIndex: number;
  entryAId: string;
  entryBId: string;
  winnerEntryId?: string;
  isDraw?: boolean;
  casualtyIds?: string[];
}

export interface TournamentDef {
  id: string;
  name: string;
  description: string;
  trophyIcon?: IconRef;
  format: 'single_elimination' | 'round_robin' | 'league';
  championTitleReward?: string;
  permadeathEnabled: boolean;
  participantIds: string[];
  rounds: TournamentMatch[][];
  leagueEntryMode?: 'solo' | 'teams';
  leagueTeams?: LeagueTeamDef[];
  leagueFixtures?: LeagueFixture[];
  leaguePointsWin?: number;
  leaguePointsDraw?: number;
  leaguePointsLoss?: number;
  championId?: string;
  status: 'setup' | 'in_progress' | 'completed';
  rewards?: EcosystemRewardConfig;
  createdAt: number;
}

export interface FactionWarDef {
  id: string;
  name: string;
  description: string;
  sideAName: string;
  sideBName: string;
  sideAFactionIds: string[];
  sideBFactionIds: string[];
  sideACharacterIds: string[];
  sideBCharacterIds: string[];
  victoryTitleReward?: string;
  permadeathEnabled: boolean;
  status: 'setup' | 'in_progress' | 'completed';
  winnerSide?: 'A' | 'B' | 'draw';
  battleLog: string[];
  rewards?: EcosystemRewardConfig;
  createdAt: number;
}

export interface MemorialEntry {
  characterId: string;
  epitaph: string;
  candlesLit: number;
  resurrectedCount: number;
}

export type ChronicleCategory =
  | 'birth'
  | 'relationship'
  | 'marriage'
  | 'lineage'
  | 'pet'
  | 'equipment'
  | 'faction'
  | 'tournament'
  | 'boss'
  | 'war'
  | 'death'
  | 'resurrection'
  | 'custom';

export interface ChronicleEntry {
  id: string;
  eraLabel: string;
  category: ChronicleCategory;
  text: string;
  involvedCharacterIds: string[];
  createdAt: number;
}

export interface EcosystemState {
  currentEraLabel: string;
  characters: EcosystemCharacter[];
  relationships: Relationship[];
  factions: Faction[];
  worldBosses: WorldBossDef[];
  tournaments: TournamentDef[];
  wars: FactionWarDef[];
  memorials: MemorialEntry[];
  chronicle: ChronicleEntry[];
}
