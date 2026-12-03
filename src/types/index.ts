export * from './media';
export * from './world';
export * from './entities';
export * from './tcg';
export * from './battle';
export * from './ecosystem';
export * from './profile';

import type { WorldSettings } from './world';
import type { StudioState } from './entities';
import type { TCGState } from './tcg';
import type { EcosystemState } from './ecosystem';
import type { PlayerProfile } from './profile';

export interface WorldData {
  id: string;
  name: string;
  description: string;
  createdAt: number;
  updatedAt: number;
  settings: WorldSettings;
  studio: StudioState;
  tcg: TCGState;
  ecosystem: EcosystemState;
  profiles: PlayerProfile[];
  activeProfileId: string;
}
