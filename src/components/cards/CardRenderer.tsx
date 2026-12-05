import React from 'react';
import { Sparkles } from 'lucide-react';
import { DEFAULT_CARD_APPEARANCE } from '../../data/defaultWorld';
import type {
  AbilityDef,
  CharacterCard,
  EquipmentDef,
  IconDisplayMode,
  IconRef,
  InstantDef,
  PetDef,
  StatDef,
  StatDisplayStyle,
  StatOverlayShape,
  WorldBossDef,
  WorldData,
} from '../../types';
import { useImageUrl } from '../../db/imageStore';
import { useImageBrightness } from '../../utils/imageBrightness';
import { TaxonomyBadge } from '../common/TaxonomyBadge';
import { ArtworkDisplay, IconDisplay } from '../media/MediaDisplay';
import { Card3DWrapper } from './Card3DWrapper';
import { CardBackRenderer } from './CardBackRenderer';
import { CardTitleCard } from './CardTitleCard';

type CardSize = 'sm' | 'md' | 'lg' | 'fill';

interface CardRendererProps {
  world: WorldData;
  kind: 'character' | 'pet' | 'equipment' | 'instant' | 'boss';
  entity: CharacterCard | PetDef | EquipmentDef | InstantDef | WorldBossDef;
  variationId?: string;
  setIdOverride?: string;
  promoStatBoosts?: Record<string, number>;
  promoLabel?: string;
  size?: CardSize;
  quantityBadge?: number;
  selected?: boolean;
  disable3D?: boolean;
  useExactStats?: boolean;
  showTitleCard?: boolean;
  /** Bypass global Settings cardScale multiplier (used for miniature 3D box thumbnails & compact inlays) */
  ignoreGlobalScale?: boolean;
  onClick?: () => void;
  className?: string;
}

export const CARD_BASE_DIMENSIONS: Record<
  CardSize,
  { widthPx: number; minHeightPx: number; artHeightPx: number; fontPx: number }
> = {
  sm: { widthPx: 176, minHeightPx: 250, artHeightPx: 96, fontPx: 11 },
  md: { widthPx: 224, minHeightPx: 320, artHeightPx: 128, fontPx: 12 },
  lg: { widthPx: 288, minHeightPx: 410, artHeightPx: 176, fontPx: 14 },
  fill: { widthPx: 176, minHeightPx: 270, artHeightPx: 112, fontPx: 11 },
};

export function clampCardScale(raw?: number): number {
  if (typeof raw !== 'number' || Number.isNaN(raw)) return 1;
  return Math.min(1.4, Math.max(0.7, Math.round(raw * 100) / 100));
}

const WRAPPER_WIDTH_CLASSES: Record<CardSize, string> = {
  sm: 'w-44',
  md: 'w-56',
  lg: 'w-72',
  fill: 'w-full h-full',
};

const SIZE_CLASSES: Record<CardSize, string> = {
  sm: 'w-44 min-h-[250px] text-[11px]',
  md: 'w-56 min-h-[320px] text-xs',
  lg: 'w-72 min-h-[410px] text-sm',
  fill: 'w-full h-full min-h-[270px] text-[11px]',
};

const ART_HEIGHT_CLASSES: Record<CardSize, string> = {
  sm: 'h-24',
  md: 'h-32',
  lg: 'h-44',
  fill: 'h-28',
};

const OVERLAY_SHAPE_CLASSES: Record<StatOverlayShape, string> = {
  capsule: 'rounded-full',
  box: 'rounded-none',
  rounded_box: 'rounded-md',
};

const BOTTOM_STAT_STYLE_CLASSES: Record<StatDisplayStyle, string> = {
  box: 'rounded-none border-2 px-1 py-0.5',
  rounded_box: 'rounded-lg border px-1 py-0.5',
  bubble: 'rounded-full border px-2 py-1 shadow-inner',
  pill: 'rounded-full border px-2 py-0.5 flex items-center justify-center gap-1',
  diamond: 'rounded-md border-2 px-1 py-0.5 bg-gradient-to-br from-slate-900 to-slate-950',
  minimal: 'border-transparent bg-transparent px-1 py-0.5',
};

const DEFAULT_KIND_LUCIDE: Record<CardRendererProps['kind'], string> = {
  character: 'Swords',
  pet: 'PawPrint',
  equipment: 'Shield',
  instant: 'Zap',
  boss: 'Skull',
};

export const CardRenderer: React.FC<CardRendererProps> = ({
  world,
  kind,
  entity,
  variationId,
  setIdOverride,
  promoStatBoosts,
  promoLabel,
  size = 'md',
  quantityBadge,
  selected = false,
  disable3D = false,
  useExactStats = false,
  showTitleCard = true,
  ignoreGlobalScale = false,
  onClick,
  className = '',
}) => {
  const { settings } = world;
  const t = settings.featureToggles;

  // Resolve Rarity / Boss Tier
  let accentColor = '#38bdf8';
  let rarityLabel = '';
  let rarityIcon: IconRef | undefined;
  let rarityIconColor: string | undefined;
  let rarityLabelColor: string | undefined;
  let rarityIconDisplayMode: IconDisplayMode | undefined;
  let rarityReplaceIcon = false;
  let foilClass = '';

  if (kind === 'boss') {
    const boss = entity as WorldBossDef;
    const tier = settings.bossTiers.find((b) => b.id === boss.tierId);
    if (tier) {
      accentColor = tier.color;
      rarityLabel = tier.badgeText || tier.name;
      rarityIcon = tier.icon;
      rarityIconColor = tier.iconColor;
      rarityLabelColor = tier.labelColor;
      rarityIconDisplayMode = tier.iconDisplayMode;
      rarityReplaceIcon = Boolean(tier.replaceTextWithIcon);
      foilClass = 'foil-prismatic';
    }
  } else if (t.rarities) {
    const rarId = (entity as CharacterCard | PetDef | EquipmentDef).rarityId;
    const rar = settings.rarities.find((r) => r.id === rarId);
    if (rar) {
      accentColor = rar.color;
      rarityLabel = rar.name;
      rarityIcon = rar.icon;
      rarityIconColor = rar.iconColor;
      rarityLabelColor = rar.labelColor;
      rarityIconDisplayMode = rar.iconDisplayMode;
      rarityReplaceIcon = Boolean(rar.replaceTextWithIcon);
      if (rar.foilStyle !== 'none') foilClass = `foil-${rar.foilStyle}`;
    }
  }

  // Resolve Variation override
  const variation = t.variations && variationId
    ? settings.variations.find((v) => v.id === variationId)
    : undefined;

  let frameClass = '';
  if (variation) {
    if (variation.frameTreatment === 'foil') foilClass = 'foil-holo';
    else if (variation.frameTreatment === 'gold') foilClass = 'foil-gold';
    else if (variation.frameTreatment === 'full-art') foilClass = 'foil-prismatic';
    else if (variation.frameTreatment === 'neon_cyber') {
      foilClass = 'foil-chromatic_pulse';
      frameClass = 'frame-neon_cyber';
    } else if (variation.frameTreatment === 'ancient_relic') {
      foilClass = 'foil-ember';
      frameClass = 'frame-ancient_relic';
    } else if (variation.frameTreatment === 'celestial_halo') {
      foilClass = 'foil-gold';
      frameClass = 'frame-celestial_halo';
    } else if (variation.frameTreatment === 'shadow_rift') {
      foilClass = 'foil-void';
      frameClass = 'frame-shadow_rift';
    } else if (variation.frameTreatment === 'crystal_prism') {
      foilClass = 'foil-frost';
      frameClass = 'frame-crystal_prism';
    }
  }

  // Resolve Image & Full-Art Brightness Contrast
  let displayImage = entity.image;
  if (kind === 'character' && variation) {
    const char = entity as CharacterCard;
    if (char.variationArtOverrides[variation.id]) {
      displayImage = char.variationArtOverrides[variation.id];
    }
  }
  const isFullArt = Boolean(variation && (variation.isFullArt ?? variation.frameTreatment === 'full-art'));
  const resolvedImgUrl = useImageUrl(isFullArt ? displayImage : undefined);
  const fullArtBrightness = useImageBrightness(isFullArt ? resolvedImgUrl : null);
  const fullArtScrimClass =
    fullArtBrightness === 'light'
      ? 'bg-gradient-to-b from-slate-950/75 via-slate-950/45 to-slate-950/92'
      : fullArtBrightness === 'dark'
        ? 'bg-gradient-to-b from-black/35 via-transparent to-black/75'
        : 'bg-gradient-to-b from-slate-950/55 via-slate-950/20 to-slate-950/88';

  // Resolve Element, Class, Race, Traits
  const charOrBoss = kind === 'character' || kind === 'boss' ? (entity as CharacterCard | WorldBossDef) : undefined;
  const element = t.elements && charOrBoss?.elementId
    ? settings.elements.find((e) => e.id === charOrBoss.elementId)
    : undefined;
  const cls = t.classes && charOrBoss?.classId
    ? settings.classes.find((c) => c.id === charOrBoss.classId)
    : undefined;
  const race = t.races && charOrBoss?.raceId
    ? settings.races.find((r) => r.id === charOrBoss.raceId)
    : undefined;
  const traits = t.personalityTraits && charOrBoss
    ? charOrBoss.traitIds
        .map((id) => settings.traits.find((tr) => tr.id === id))
        .filter((x): x is NonNullable<typeof x> => Boolean(x))
    : [];

  // Resolve Stats
  let statsMap: Record<string, number> = {};
  if (kind === 'character' || kind === 'boss') {
    statsMap = (entity as CharacterCard | WorldBossDef).stats;
  } else if (kind === 'pet') {
    statsMap = (entity as PetDef).tcgStats;
  } else if (kind === 'instant') {
    statsMap = {};
  } else {
    statsMap = (entity as EquipmentDef).statBonuses;
  }

  // Apply variation stat bonus, trait modifiers & box promo stat boosts (unless displaying live combat stats)
  statsMap = { ...statsMap };
  if (!useExactStats && variation && variation.statBonusPct !== 0 && kind !== 'equipment') {
    const mult = 1 + variation.statBonusPct / 100;
    for (const [k, v] of Object.entries(statsMap)) {
      statsMap[k] = Math.max(1, Math.round(v * mult));
    }
  }
  if (!useExactStats && kind === 'character' && t.personalityTraits) {
    for (const tr of traits) {
      if (!tr.statModifiers) continue;
      for (const [sid, delta] of Object.entries(tr.statModifiers)) {
        if (!settings.stats.some((s) => s.id === sid)) continue;
        statsMap[sid] = Math.max(0, (statsMap[sid] ?? 0) + delta);
      }
    }
  }
  if (!useExactStats && promoStatBoosts) {
    for (const [sid, delta] of Object.entries(promoStatBoosts)) {
      statsMap[sid] = Math.max(0, (statsMap[sid] ?? 0) + delta);
    }
  }

  // Resolve primary play costs (from first active ruleset or non-zero keys)
  const playCosts =
    kind !== 'boss' ? (entity as CharacterCard | PetDef | EquipmentDef).playCosts : {};
  const allRulesetResources = world.tcg.rulesets.flatMap((r) => r.resources);
  const visibleCosts = Object.entries(playCosts)
    .filter(([, amt]) => amt > 0)
    .slice(0, 2)
    .map(([resId, amt]) => {
      const resDef = allRulesetResources.find((r) => r.id === resId);
      return {
        id: resId,
        amt,
        name: resDef?.name ?? resId,
        color: resDef?.color ?? '#38bdf8',
        iconColor: resDef?.iconColor,
        labelColor: resDef?.labelColor,
        icon: resDef?.icon,
        iconDisplayMode: resDef?.iconDisplayMode,
      };
    });

  // Collect Card abilities + Class abilities + Race abilities (displayed on all character cards in all cases)
  const ownAbilities = entity.abilities.map((ab) => ({
    ab,
    sourceBadgeName: undefined as string | undefined,
    sourceBadgeColor: undefined as string | undefined,
  }));
  const seenAbIds = new Set(entity.abilities.map((a) => a.id));
  const classAbilities =
    kind === 'character' && cls?.abilities && cls.abilities.length > 0
      ? cls.abilities
          .filter((cab) => !seenAbIds.has(cab.id))
          .map((ab) => {
            seenAbIds.add(ab.id);
            return {
              ab,
              sourceBadgeName: cls.name,
              sourceBadgeColor: cls.labelColor ?? cls.color,
            };
          })
      : [];
  const raceAbilities =
    kind === 'character' && race?.abilities && race.abilities.length > 0
      ? race.abilities
          .filter((rab) => !seenAbIds.has(rab.id))
          .map((ab) => {
            seenAbIds.add(ab.id);
            return {
              ab,
              sourceBadgeName: race.name,
              sourceBadgeColor: race.labelColor ?? race.color,
            };
          })
      : [];
  const combinedAbilities = [...ownAbilities, ...classAbilities, ...raceAbilities];

  const appearance = settings.cardAppearance ?? DEFAULT_CARD_APPEARANCE;
  const cardScale = ignoreGlobalScale ? 1 : clampCardScale(appearance.cardScale);
  const baseDim = CARD_BASE_DIMENSIONS[size];
  const scaledWidthPx = Math.round(baseDim.widthPx * cardScale);
  const scaledMinHeightPx = Math.round(baseDim.minHeightPx * cardScale);
  const scaledArtHeightPx = Math.round(baseDim.artHeightPx * cardScale);
  const scaledFontPx = Number((baseDim.fontPx * cardScale).toFixed(2));
  const fallbackTypeCfg =
    DEFAULT_CARD_APPEARANCE.cardTypeIcons[kind] ?? { visible: true, icon: { kind: 'lucide' as const, value: DEFAULT_KIND_LUCIDE[kind] } };
  const worldTypeCfg = appearance.cardTypeIcons?.[kind] ?? fallbackTypeCfg;
  const showTypeIcon = entity.showTypeIcon ?? worldTypeCfg.visible;
  const effectiveTypeIcon: IconRef | undefined = entity.typeIconOverride ?? worldTypeCfg.icon;
  const statBottomStyle: StatDisplayStyle = appearance.statBottomStyle ?? 'rounded_box';

  const effectiveSetId =
    kind !== 'boss'
      ? setIdOverride || (entity as CharacterCard | PetDef | EquipmentDef | InstantDef).setId
      : undefined;

  const showStatsOnCard = t.stats && kind !== 'instant';
  const topStats = showStatsOnCard ? settings.stats.filter((s) => s.cardPlacement === 'top_header') : [];
  const imageStats = showStatsOnCard ? settings.stats.filter((s) => s.cardPlacement === 'image_pane') : [];
  const leftSideStats = showStatsOnCard ? settings.stats.filter((s) => s.cardPlacement === 'side_left_top') : [];
  const rightSideStats = showStatsOnCard ? settings.stats.filter((s) => s.cardPlacement === 'side_right_top') : [];
  const hasSideStats = leftSideStats.length > 0 || rightSideStats.length > 0;
  const bottomStats = showStatsOnCard
    ? settings.stats.filter((s) => !s.cardPlacement || s.cardPlacement === 'bottom')
    : [];

  const getStatDisplayVal = (stat: StatDef) => {
    const val = statsMap[stat.id] ?? (kind === 'equipment' ? 0 : stat.defaultValue);
    const prefix = kind === 'equipment' && val > 0 ? '+' : '';
    return `${prefix}${val}`;
  };

  const eqSlot =
    kind === 'equipment'
      ? settings.equipmentSlots.find((s) => s.id === (entity as EquipmentDef).slotId)
      : undefined;
  const petCategory =
    kind === 'pet'
      ? settings.petCategories.find((c) => c.id === (entity as PetDef).categoryId)
      : undefined;

  const isEvolved = t.evolutions && kind === 'character' && (entity as CharacterCard).evolutionStage > 1;

  const renderAbilityItem = (
    ab: AbilityDef,
    sourceClassName?: string,
    sourceClassColor?: string
  ) => {
    const styleKind = ab.displayStyle ?? 'short_box';
    const textCol = ab.textColor || '#fde68a';
    const boxTint = ab.accentColor || (sourceClassColor ? sourceClassColor : undefined);
    const iconEl = ab.icon ? (
      <IconDisplay icon={ab.icon} size={11} color={textCol} />
    ) : (
      <Sparkles size={9} color={textCol} className="shrink-0 inline" />
    );
    const classBadge = sourceClassName ? (
      <span
        className="px-1 py-0 rounded text-[8px] font-bold uppercase tracking-tight border mr-1"
        style={{
          color: sourceClassColor || '#38bdf8',
          borderColor: `${sourceClassColor || '#38bdf8'}55`,
          backgroundColor: `${sourceClassColor || '#38bdf8'}1f`,
        }}
      >
        {sourceClassName}
      </span>
    ) : null;

    if (styleKind === 'minimal') {
      return (
        <div key={ab.id} className="leading-snug px-0.5 py-0.5 text-[10px]">
          {classBadge}
          <span className="font-bold inline-flex items-center gap-1 mr-1" style={{ color: textCol }}>
            {iconEl} {ab.name}:
          </span>
          <span className="text-slate-200">{ab.description}</span>
        </div>
      );
    }

    if (styleKind === 'pill') {
      return (
        <div
          key={ab.id}
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-bold border mr-1"
          style={{
            backgroundColor: boxTint ? `${boxTint}33` : 'rgba(15,23,42,0.85)',
            borderColor: boxTint || `${textCol}55`,
            color: textCol,
          }}
          title={ab.description}
        >
          {iconEl}
          {sourceClassName && <span className="opacity-80">[{sourceClassName}]</span>}
          <span className="truncate max-w-[140px]">{ab.name}</span>
        </div>
      );
    }

    if (styleKind === 'banner') {
      return (
        <div
          key={ab.id}
          className="-mx-0.5 px-2 py-1 border-l-2 rounded-r bg-slate-950/85 space-y-0.5"
          style={{
            borderLeftColor: boxTint || textCol,
            backgroundColor: boxTint ? `${boxTint}22` : undefined,
          }}
        >
          <div className="font-bold text-[10px] flex items-center gap-1 flex-wrap" style={{ color: textCol }}>
            {iconEl} {ab.name} {classBadge}
          </div>
          <div className="text-slate-200 text-[9px] leading-snug line-clamp-2">{ab.description}</div>
        </div>
      );
    }

    const isFull = styleKind === 'full_box';
    return (
      <div
        key={ab.id}
        className={`rounded border px-2 py-1 space-y-0.5 ${isFull ? 'py-1.5' : ''}`}
        style={{
          backgroundColor: boxTint ? `${boxTint}26` : 'rgba(15,23,42,0.85)',
          borderColor: boxTint || '#1e293b',
        }}
      >
        <div className="leading-snug">
          {classBadge}
          <span className="font-semibold inline-flex items-center gap-1 mr-1" style={{ color: textCol }}>
            {iconEl} {ab.name}:
          </span>
          <span className={`text-slate-200 text-[10px] ${isFull ? '' : 'line-clamp-2'}`}>
            {ab.description}
          </span>
        </div>
      </div>
    );
  };

  const cardElement = (
    <Card3DWrapper
      enabled={Boolean(t.card3DTilt) && !disable3D}
      backFace={<CardBackRenderer world={world} setId={effectiveSetId} size="fill" />}
      className={size === 'fill' ? 'w-full h-full flex-1 min-h-0' : ''}
    >
      <div
        onClick={onClick}
        role={onClick ? 'button' : undefined}
        tabIndex={onClick ? 0 : undefined}
        data-card-scale={String(cardScale)}
        onKeyDown={(e) => {
          if (onClick && (e.key === 'Enter' || e.key === ' ')) {
            e.preventDefault();
            onClick();
          }
        }}
        className={`relative rounded-xl bg-[#141a29] flex flex-col justify-between select-none ${
          t.card3DTilt && !disable3D ? '' : 'card-tilt'
        } shadow-lg overflow-visible ${
          SIZE_CLASSES[size]
        } ${frameClass} ${isEvolved ? 'evo-aura' : ''} ${onClick ? 'cursor-pointer' : ''} ${
          selected ? 'ring-2 ring-amber-400 shadow-amber-500/25' : ''
        } ${className}`}
        style={{
          width: size !== 'fill' && cardScale !== 1 ? `${scaledWidthPx}px` : undefined,
          minHeight: cardScale !== 1 ? `${scaledMinHeightPx}px` : undefined,
          fontSize: cardScale !== 1 ? `${scaledFontPx}px` : undefined,
          border: `2px solid ${accentColor}`,
          boxShadow: selected
            ? `0 0 24px ${accentColor}55`
            : `0 6px 20px -4px rgba(0,0,0,0.65), inset 0 0 18px ${accentColor}15`,
        }}
      >
        {isFullArt && (
          <div className="absolute inset-0 rounded-[10px] overflow-hidden z-0">
            <ArtworkDisplay
              image={displayImage}
              name={entity.name}
              accentColor={accentColor}
              fallbackIcon={element?.icon}
            />
            <div className={`absolute inset-0 pointer-events-none ${fullArtScrimClass}`} />
          </div>
        )}
        {foilClass && <div className={`card-foil-layer ${foilClass}`} />}
        {/* Top Header */}
        <div
          className={`px-2.5 pt-2 pb-1.5 flex items-start justify-between gap-1.5 rounded-t-lg z-10 ${
            isFullArt
              ? 'bg-gradient-to-b from-black/80 via-black/45 to-transparent drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]'
              : 'bg-gradient-to-b from-slate-900/90 to-transparent'
          }`}
        >
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1">
            {showTypeIcon && (
              <span data-card-type-icon="true" className="shrink-0 inline-flex items-center">
                <IconDisplay
                  icon={effectiveTypeIcon}
                  fallbackLucide={DEFAULT_KIND_LUCIDE[kind]}
                  size={11}
                  className="text-slate-400"
                />
              </span>
            )}
            <span className="font-bold text-slate-100 truncate leading-tight">{entity.name}</span>
          </div>
          {(kind === 'character' || kind === 'boss') && (entity as CharacterCard | WorldBossDef).subtitle && (
            <div className="text-[10px] text-slate-400 truncate">
              {(entity as CharacterCard | WorldBossDef).subtitle}
            </div>
          )}
          {kind === 'instant' && (() => {
            const inst = entity as InstantDef;
            return (
              <div className="flex items-center gap-1 flex-wrap mt-0.5">
                <span
                  className={`px-1.5 py-0.2 rounded text-[8.5px] font-bold uppercase tracking-wide border ${
                    inst.instantMode === 'trap'
                      ? 'bg-purple-500/20 border-purple-400/40 text-purple-200'
                      : 'bg-sky-500/20 border-sky-400/40 text-sky-200'
                  }`}
                >
                  {inst.instantMode === 'trap'
                    ? inst.trapTrigger === 'turn_delay'
                      ? `Hidden Trap (${inst.trapDelayTurns ?? 2}t)`
                      : 'Hidden Trap'
                    : 'Immediate Instant'}
                </span>
                {inst.subtitle && (
                  <span className="text-[9.5px] text-slate-400 leading-tight">{inst.subtitle}</span>
                )}
              </div>
            );
          })()}
          {kind === 'equipment' && (
            <div className="text-[10px] truncate" style={{ color: eqSlot?.labelColor ?? eqSlot?.color ?? '#fcd34d' }}>
              <TaxonomyBadge
                icon={eqSlot?.icon}
                label={eqSlot?.name ?? 'Equipment'}
                iconDisplayMode={eqSlot?.iconDisplayMode}
                replaceTextWithIcon={eqSlot?.replaceTextWithIcon}
                color={eqSlot?.color ?? '#fcd34d'}
                iconColor={eqSlot?.iconColor ?? eqSlot?.color ?? '#fcd34d'}
                labelColor={eqSlot?.labelColor ?? eqSlot?.color ?? '#fcd34d'}
                iconSize={10}
              />
            </div>
          )}
          {kind === 'pet' && (
            <div className="text-[10px] truncate" style={{ color: petCategory?.labelColor ?? petCategory?.color ?? '#6ee7b7' }}>
              <TaxonomyBadge
                icon={petCategory?.icon}
                label={petCategory?.name ?? 'Companion'}
                iconDisplayMode={petCategory?.iconDisplayMode}
                replaceTextWithIcon={petCategory?.replaceTextWithIcon}
                color={petCategory?.color ?? '#6ee7b7'}
                iconColor={petCategory?.iconColor ?? petCategory?.color ?? '#6ee7b7'}
                labelColor={petCategory?.labelColor ?? petCategory?.color ?? '#6ee7b7'}
                iconSize={10}
              />
            </div>
          )}
        </div>

        {/* Element, Top-Header Stats & Cost Badges */}
        <div className="flex items-center gap-1 shrink-0 flex-wrap justify-end">
          {topStats.map((st) => (
            <span
              key={st.id}
              data-top-stat={st.id}
              title={`${st.name}: ${getStatDisplayVal(st)}`}
              className={`px-1.5 py-0.5 text-[9px] font-bold border border-white/20 bg-slate-950/85 text-slate-100 inline-flex items-center gap-1 ${
                OVERLAY_SHAPE_CLASSES[st.overlayShape ?? 'capsule']
              }`}
              style={{ borderColor: `${st.color}66` }}
            >
              <TaxonomyBadge
                icon={st.icon}
                label={st.shortLabel}
                iconDisplayMode={st.iconDisplayMode}
                replaceTextWithIcon={st.replaceTextWithIcon}
                color={st.color}
                iconColor={st.iconColor}
                labelColor={st.labelColor}
                iconSize={9}
              />
              <span style={{ color: st.labelColor ?? '#f1f5f9' }}>{getStatDisplayVal(st)}</span>
            </span>
          ))}
          {element && (() => {
            const elMode = element.iconDisplayMode ?? 'icon_only';
            if (elMode === 'icon_only') {
              return (
                <span
                  data-element-badge="true"
                  data-icon-display-mode="icon_only"
                  title={element.name}
                  className="w-5 h-5 rounded-full flex items-center justify-center border border-white/20"
                  style={{ backgroundColor: `${element.color}30` }}
                >
                  <IconDisplay icon={element.icon} size={11} color={element.iconColor ?? element.color} />
                </span>
              );
            }
            return (
              <span
                data-element-badge="true"
                data-icon-display-mode={elMode}
                title={element.name}
                className="px-1.5 py-0.5 rounded-full text-[9px] font-bold inline-flex items-center gap-1 border border-white/20"
                style={{ backgroundColor: `${element.color}30`, color: element.labelColor ?? element.color }}
              >
                <TaxonomyBadge
                  icon={element.icon}
                  label={element.name}
                  iconDisplayMode={elMode}
                  color={element.color}
                  iconColor={element.iconColor}
                  labelColor={element.labelColor}
                  iconSize={10}
                />
              </span>
            );
          })()}
          {visibleCosts.map((c) => {
            const costMode = c.iconDisplayMode ?? 'icon_only';
            return (
              <span
                key={c.id}
                title={`${c.amt} ${c.name}`}
                className="px-1.5 py-0.5 rounded-full text-[10px] font-bold border border-white/20 text-white inline-flex items-center gap-1"
                style={{ backgroundColor: `${c.color}40` }}
              >
                {c.icon && costMode !== 'label_only' && (
                  <IconDisplay icon={c.icon} size={9} color={c.iconColor ?? c.color} />
                )}
                <span style={{ color: c.labelColor ?? '#ffffff' }}>{c.amt}</span>
                {costMode === 'label_only' && (
                  <span className="text-[8px]" style={{ color: c.labelColor ?? '#ffffff' }}>{c.name}</span>
                )}
              </span>
            );
          })}
        </div>
      </div>

      {/* Middle Row: Optional Left/Right Top Side Stats + Artwork + Body */}
      <div className={`px-2 flex-1 flex gap-1.5 z-10 min-h-0 ${bottomStats.length > 0 && t.stats ? '' : 'pb-1.5'}`}>
        {leftSideStats.length > 0 && (
          <div
            data-side-stat-rail="left"
            className={`${size === 'lg' ? 'w-11' : 'w-9'} shrink-0 flex flex-col gap-1 pt-0.5 justify-start`}
          >
            {leftSideStats.map((st) => (
              <div
                key={st.id}
                data-side-stat={st.id}
                title={`${st.name}: ${getStatDisplayVal(st)}`}
                className={`px-1 py-1 text-center border bg-slate-950/85 text-slate-100 flex flex-col items-center justify-center shadow-sm ${
                  OVERLAY_SHAPE_CLASSES[st.overlayShape ?? 'rounded_box']
                }`}
                style={{ borderColor: `${st.color}77` }}
              >
                <div className="text-[8px] font-bold uppercase flex items-center justify-center" style={{ color: st.labelColor ?? st.color }}>
                  <TaxonomyBadge
                    icon={st.icon}
                    label={st.shortLabel}
                    iconDisplayMode={st.iconDisplayMode}
                    replaceTextWithIcon={st.replaceTextWithIcon}
                    color={st.color}
                    iconColor={st.iconColor}
                    labelColor={st.labelColor}
                    iconSize={9}
                  />
                </div>
                <div className="text-[10px] font-extrabold leading-tight" style={{ color: st.labelColor ?? '#f1f5f9' }}>
                  {getStatDisplayVal(st)}
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="flex-1 min-w-0 flex flex-col justify-between gap-1.5">
          {/* Artwork Frame (Inset for standard frames, spacer for Full Art) */}
          <div
            className={`rounded-lg overflow-hidden relative z-10 ${
              isFullArt
                ? `${ART_HEIGHT_CLASSES[size]} border border-transparent bg-transparent`
                : `border border-white/10 bg-slate-950 ${ART_HEIGHT_CLASSES[size]}`
            }`}
            style={cardScale !== 1 ? { height: `${scaledArtHeightPx}px` } : undefined}
          >
        {!isFullArt && (
          <ArtworkDisplay
            image={displayImage}
            name={entity.name}
            accentColor={accentColor}
            fallbackIcon={element?.icon}
          />
        )}

        {/* Image-Pane Overlay Stats */}
        {imageStats.length > 0 && (
          <div className="absolute bottom-7 left-1.5 right-1.5 flex flex-wrap gap-1 pointer-events-none">
            {imageStats.map((st) => (
              <span
                key={st.id}
                data-image-stat={st.id}
                title={`${st.name}: ${getStatDisplayVal(st)}`}
                className={`px-1.5 py-0.5 text-[9px] font-bold border border-white/25 bg-black/75 backdrop-blur-md text-white inline-flex items-center gap-1 shadow ${
                  OVERLAY_SHAPE_CLASSES[st.overlayShape ?? 'capsule']
                }`}
                style={{ borderColor: `${st.color}88` }}
              >
                <TaxonomyBadge
                  icon={st.icon}
                  label={st.shortLabel}
                  iconDisplayMode={st.iconDisplayMode}
                  replaceTextWithIcon={st.replaceTextWithIcon}
                  color={st.color}
                  iconColor={st.iconColor}
                  labelColor={st.labelColor}
                  iconSize={9}
                />
                <span style={{ color: st.labelColor ?? '#ffffff' }}>{getStatDisplayVal(st)}</span>
              </span>
            ))}
          </div>
        )}

        {/* Rarity & Variation Pills */}
        <div className="absolute bottom-1 left-1 right-1 flex items-center justify-between gap-1 pointer-events-none">
          {rarityLabel && (
            <span
              className="px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wide backdrop-blur-md border border-white/15 text-white"
              style={{ backgroundColor: `${accentColor}99` }}
            >
              <TaxonomyBadge
                icon={rarityIcon}
                label={rarityLabel}
                iconDisplayMode={rarityIconDisplayMode}
                replaceTextWithIcon={rarityReplaceIcon}
                color="#ffffff"
                iconColor={rarityIconColor ?? '#ffffff'}
                labelColor={rarityLabelColor ?? '#ffffff'}
                iconSize={9}
              />
            </span>
          )}
          {variation && variation.id !== settings.variations[0]?.id && (
            <span
              className="px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wide backdrop-blur-md border border-white/20 text-white"
              style={{ backgroundColor: `${variation.color}bb` }}
            >
              <TaxonomyBadge
                icon={variation.icon}
                label={variation.badgeText}
                iconDisplayMode={variation.iconDisplayMode}
                replaceTextWithIcon={variation.replaceTextWithIcon}
                color="#ffffff"
                iconColor={variation.iconColor ?? '#ffffff'}
                labelColor={variation.labelColor ?? '#ffffff'}
                iconSize={9}
              />
            </span>
          )}
        </div>

        {/* Evolution Stage, Promo & Set Badges */}
        <div className="absolute top-1 left-1 flex flex-col gap-0.5 pointer-events-none">
          {t.evolutions && kind === 'character' && (entity as CharacterCard).evolutionStage > 1 && (
            <div className="px-1.5 py-0.5 rounded bg-amber-500/90 text-slate-950 text-[9px] font-extrabold">
              STG {(entity as CharacterCard).evolutionStage}
            </div>
          )}
          {promoLabel && (
            <div className="px-1.5 py-0.5 rounded bg-emerald-400/90 text-slate-950 text-[8px] font-black uppercase tracking-wide">
              {promoLabel}
            </div>
          )}
        </div>
        {t.sets && kind !== 'boss' && (() => {
          const effSetId = setIdOverride || (entity as CharacterCard | PetDef | EquipmentDef | InstantDef).setId;
          if (!effSetId) return null;
          const setDef = settings.sets.find((s) => s.id === effSetId);
          if (!setDef) return null;
          const labelWithYear = setDef.year ? `${setDef.code} • ${setDef.year}` : setDef.code;
          return (
            <div
              data-set-year={setDef.year ? String(setDef.year) : undefined}
              className="absolute top-1 right-1 px-1.5 py-0.5 rounded text-[9px] font-extrabold tracking-wider border border-white/20 backdrop-blur-md text-white"
              style={{ backgroundColor: `${setDef.color}aa` }}
              title={setDef.year ? `${setDef.name} (${setDef.year})` : setDef.name}
            >
              <TaxonomyBadge
                icon={setDef.icon}
                label={labelWithYear}
                iconDisplayMode={setDef.iconDisplayMode}
                color="#ffffff"
                iconColor={setDef.iconColor ?? '#ffffff'}
                labelColor={setDef.labelColor ?? '#ffffff'}
                iconSize={9}
              />
            </div>
          );
        })()}
      </div>

      {/* Body: Class/Race/Traits + Abilities */}
      <div className="px-0.5 py-1 flex-1 flex flex-col justify-between gap-1.5 min-w-0 z-10">
        {(cls || race || traits.length > 0) && (
          <div className="flex flex-wrap gap-1">
            {cls && (
              <span
                className="px-1.5 py-0.5 rounded text-[9px] font-medium border border-white/10"
                style={{ backgroundColor: `${cls.color}22`, color: cls.labelColor ?? cls.color }}
              >
                <TaxonomyBadge
                  icon={cls.icon}
                  label={cls.name}
                  iconDisplayMode={cls.iconDisplayMode}
                  replaceTextWithIcon={cls.replaceTextWithIcon}
                  color={cls.color}
                  iconColor={cls.iconColor}
                  labelColor={cls.labelColor}
                  iconSize={9}
                />
              </span>
            )}
            {race && (
              <span
                className="px-1.5 py-0.5 rounded text-[9px] font-medium border border-white/10"
                style={{ backgroundColor: `${race.color}22`, color: race.labelColor ?? race.color }}
              >
                <TaxonomyBadge
                  icon={race.icon}
                  label={race.name}
                  iconDisplayMode={race.iconDisplayMode}
                  replaceTextWithIcon={race.replaceTextWithIcon}
                  color={race.color}
                  iconColor={race.iconColor}
                  labelColor={race.labelColor}
                  iconSize={9}
                />
              </span>
            )}
            {traits.slice(0, size === 'sm' ? 1 : 2).map((tr) => (
              <span
                key={tr.id}
                className="px-1.5 py-0.5 rounded text-[9px] bg-slate-800/80 text-slate-300 border border-slate-700"
              >
                <TaxonomyBadge
                  icon={tr.icon}
                  label={tr.name}
                  iconDisplayMode={tr.iconDisplayMode}
                  replaceTextWithIcon={tr.replaceTextWithIcon}
                  color={tr.color}
                  iconColor={tr.iconColor}
                  labelColor={tr.labelColor}
                  iconSize={9}
                />
              </span>
            ))}
          </div>
        )}

        {/* Abilities Preview (Own + Class + Race Abilities in all cases) */}
        {(t.abilities || classAbilities.length > 0 || raceAbilities.length > 0) &&
          combinedAbilities.length > 0 && (
            <div className="space-y-1">
              {combinedAbilities.map((item) =>
                renderAbilityItem(item.ab, item.sourceBadgeName, item.sourceBadgeColor)
              )}
            </div>
          )}

        {/* Auto-Adjusting Flavor Text */}
        {entity.lore && entity.lore.trim().length > 0 && (() => {
          const loreLen = entity.lore.trim().length;
          const visibleAbCount = combinedAbilities.length;
          const hasChips = Boolean(cls || race || traits.length > 0);
          let sizeAndClamp = '';
          if (visibleAbCount === 0) {
            const fontCls =
              loreLen <= 65 && !hasChips && !hasSideStats
                ? 'text-[11px] leading-relaxed'
                : loreLen <= (hasSideStats ? 105 : 135)
                  ? 'text-[10px] leading-snug'
                  : 'text-[9.5px] leading-tight';
            const clampCls =
              size === 'lg'
                ? 'line-clamp-5'
                : size === 'sm'
                  ? 'line-clamp-3'
                  : 'line-clamp-4';
            sizeAndClamp = `${fontCls} ${clampCls}`;
          } else if (visibleAbCount === 1) {
            const fontCls =
              size === 'lg' && !hasSideStats
                ? 'text-[10px] leading-snug'
                : hasSideStats
                  ? 'text-[9px] leading-tight'
                  : 'text-[9.5px] leading-snug';
            const clampCls = size === 'lg' ? 'line-clamp-3' : 'line-clamp-2';
            sizeAndClamp = `${fontCls} ${clampCls} pt-1 border-t border-white/10`;
          } else {
            const fontCls = 'text-[9px] leading-tight';
            const clampCls = size === 'lg' ? 'line-clamp-2' : 'line-clamp-1';
            sizeAndClamp = `${fontCls} ${clampCls} pt-0.5 border-t border-white/10`;
          }
          return (
            <p
              data-card-lore="true"
              title={entity.lore}
              className={`italic ${sizeAndClamp} ${
                isFullArt
                  ? 'text-slate-100 drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]'
                  : 'text-slate-400'
              }`}
            >
              {entity.lore}
            </p>
          );
        })()}
        </div>
      </div>

      {rightSideStats.length > 0 && (
        <div
          data-side-stat-rail="right"
          className={`${size === 'lg' ? 'w-11' : 'w-9'} shrink-0 flex flex-col gap-1 pt-0.5 justify-start`}
        >
          {rightSideStats.map((st) => (
            <div
              key={st.id}
              data-side-stat={st.id}
              title={`${st.name}: ${getStatDisplayVal(st)}`}
              className={`px-1 py-1 text-center border bg-slate-950/85 text-slate-100 flex flex-col items-center justify-center shadow-sm ${
                OVERLAY_SHAPE_CLASSES[st.overlayShape ?? 'rounded_box']
              }`}
              style={{ borderColor: `${st.color}77` }}
            >
              <div className="text-[8px] font-bold uppercase flex items-center justify-center" style={{ color: st.labelColor ?? st.color }}>
                <TaxonomyBadge
                  icon={st.icon}
                  label={st.shortLabel}
                  iconDisplayMode={st.iconDisplayMode}
                  replaceTextWithIcon={st.replaceTextWithIcon}
                  color={st.color}
                  iconColor={st.iconColor}
                  labelColor={st.labelColor}
                  iconSize={9}
                />
              </div>
              <div className="text-[10px] font-extrabold leading-tight" style={{ color: st.labelColor ?? '#f1f5f9' }}>
                {getStatDisplayVal(st)}
              </div>
            </div>
          ))}
        </div>
      )}
      </div>

      {/* Bottom Stats Row */}
      {showStatsOnCard && bottomStats.length > 0 && (
        <div
          data-stats-layout={bottomStats.length < 4 ? 'centered' : 'grid'}
          className={`mx-2.5 mb-1.5 pt-1 border-t border-slate-800/80 z-10 ${
            bottomStats.length < 4
              ? 'flex flex-wrap justify-center gap-1.5'
              : 'grid grid-cols-4 gap-1'
          } ${size === 'fill' && bottomStats.length > 4 ? 'max-h-20 overflow-y-auto pr-0.5' : ''}`}
        >
          {bottomStats.map((stat) => {
            const displayVal = getStatDisplayVal(stat);
            const isPill = statBottomStyle === 'pill';
            const isMinimal = statBottomStyle === 'minimal';
            return (
              <div
                key={stat.id}
                data-stat-item={stat.id}
                data-stat-style={statBottomStyle}
                className={`text-center ${BOTTOM_STAT_STYLE_CLASSES[statBottomStyle]} ${
                  bottomStats.length < 4 ? 'min-w-[44px]' : ''
                } ${
                  isMinimal
                    ? ''
                    : isFullArt
                      ? 'bg-slate-950/85 backdrop-blur-sm border-white/20 shadow'
                      : 'bg-slate-900/90 border-slate-800'
                }`}
                style={statBottomStyle === 'diamond' ? { borderColor: `${stat.color}66` } : undefined}
                title={stat.name}
              >
                <div className="text-[8px] font-bold uppercase flex items-center justify-center" style={{ color: stat.labelColor ?? stat.color }}>
                  <TaxonomyBadge
                    icon={stat.icon}
                    label={stat.shortLabel}
                    iconDisplayMode={stat.iconDisplayMode}
                    replaceTextWithIcon={stat.replaceTextWithIcon}
                    color={stat.color}
                    iconColor={stat.iconColor}
                    labelColor={stat.labelColor}
                    iconSize={9}
                  />
                </div>
                <div
                  className={`${isPill ? 'text-[10px]' : 'text-[11px]'} font-bold`}
                  style={{ color: stat.labelColor ?? '#f1f5f9' }}
                >
                  {displayVal}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Quantity Badge (Collection / Deck) */}
      {quantityBadge !== undefined && (
        <div className="absolute -top-2.5 -right-2.5 px-2 py-0.5 rounded-full bg-amber-500 text-slate-950 font-extrabold text-[11px] shadow-md border border-amber-200 z-30 pointer-events-none">
          x{quantityBadge}
        </div>
      )}
      </div>
    </Card3DWrapper>
  );

  if (!showTitleCard) {
    return cardElement;
  }

  return (
    <div
      className={`overflow-visible flex flex-col items-stretch gap-1.5 ${
        size === 'fill' ? 'w-full h-full' : `inline-flex ${WRAPPER_WIDTH_CLASSES[size]}`
      }`}
      style={size !== 'fill' && cardScale !== 1 ? { width: `${scaledWidthPx}px` } : undefined}
    >
      {cardElement}
      <CardTitleCard
        name={entity.name}
        color={accentColor}
        rarityName={rarityLabel || undefined}
        size={size}
        scale={cardScale}
        className="w-full"
      />
    </div>
  );
};
