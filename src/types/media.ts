export interface ImageDisplayConfig {
  fit: 'cover' | 'contain';
  /** Focal X offset in percentage (0..100, default 50) */
  posX: number;
  /** Focal Y offset in percentage (0..100, default 50) */
  posY: number;
  /** Zoom multiplier (1.0 .. 2.5, default 1) */
  zoom: number;
  /** Rotation in degrees (-180 .. 180, default 0) */
  rotation?: number;
}

export const DEFAULT_IMAGE_DISPLAY: ImageDisplayConfig = {
  fit: 'cover',
  posX: 50,
  posY: 50,
  zoom: 1,
  rotation: 0,
};

/**
 * Universal image reference used across cards, pets, equipment, booster packs,
 * world bosses, factions, and character overrides.
 */
export interface ImageRef {
  kind: 'blob' | 'url';
  /** Asset ID in IndexedDB (`assets` table) when kind === 'blob', or HTTP(S)/data URL when kind === 'url'. */
  value: string;
  /** Optional user-tuned framing/zoom/fit settings */
  display?: ImageDisplayConfig;
}

/**
 * Universal icon reference used across statuses, elements, custom resources,
 * classes, races, traits, equipment slots, pet categories, boss tiers, factions, and trophies.
 */
export interface IconRef {
  kind: 'lucide' | 'blob' | 'url';
  /** Lucide icon name, IndexedDB asset ID, or direct image URL. */
  value: string;
  /** Optional framing settings when kind is 'blob' or 'url' */
  display?: ImageDisplayConfig;
}
