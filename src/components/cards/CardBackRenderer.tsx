import React from 'react';
import { DEFAULT_CARD_BACK } from '../../data/defaultWorld';
import type { CardBackConfig, CardBackPattern, WorldData } from '../../types';
import { ArtworkDisplay, IconDisplay } from '../media/MediaDisplay';

export function resolveCardBack(world: WorldData, setId?: string): CardBackConfig {
  const appearance = world.settings.cardAppearance;
  if (appearance?.universalCardBackOverride) {
    return { ...DEFAULT_CARD_BACK, ...(appearance.universalCardBack ?? {}) };
  }
  if (setId) {
    const setDef = world.settings.sets.find((s) => s.id === setId);
    if (setDef?.cardBack) {
      return { ...DEFAULT_CARD_BACK, ...setDef.cardBack };
    }
  }
  return { ...DEFAULT_CARD_BACK, ...(appearance?.universalCardBack ?? {}) };
}

type CardBackSize = 'xs' | 'sm' | 'md' | 'lg' | 'fill';

const BACK_SIZE_CLASSES: Record<CardBackSize, string> = {
  xs: 'w-12 h-16 rounded-md',
  sm: 'w-44 min-h-[250px] rounded-xl',
  md: 'w-56 min-h-[320px] rounded-xl',
  lg: 'w-72 min-h-[410px] rounded-xl',
  fill: 'w-full h-full min-h-[250px] rounded-xl',
};

interface CardBackRendererProps {
  world: WorldData;
  setId?: string;
  backOverride?: CardBackConfig;
  size?: CardBackSize;
  borderColorOverride?: string;
  overlayContent?: React.ReactNode;
  onClick?: () => void;
  className?: string;
  style?: React.CSSProperties;
  title?: string;
}

const PATTERN_BACKGROUND = (pattern: CardBackPattern, accent: string): React.CSSProperties => {
  switch (pattern) {
    case 'geometric':
      return {
        backgroundImage: `linear-gradient(135deg, ${accent}22 25%, transparent 25%), linear-gradient(225deg, ${accent}22 25%, transparent 25%), linear-gradient(45deg, ${accent}22 25%, transparent 25%), linear-gradient(315deg, ${accent}22 25%, transparent 25%)`,
        backgroundPosition: '10px 0, 10px 0, 0 0, 0 0',
        backgroundSize: '20px 20px',
      };
    case 'starfield':
      return {
        backgroundImage: `radial-gradient(${accent}55 1.2px, transparent 1.2px), radial-gradient(${accent}33 1px, transparent 1px)`,
        backgroundSize: '18px 18px, 11px 11px',
        backgroundPosition: '0 0, 6px 6px',
      };
    case 'ornate':
      return {
        backgroundImage: `radial-gradient(circle at center, ${accent}28 0%, transparent 62%), repeating-linear-gradient(45deg, ${accent}14 0 2px, transparent 2px 10px)`,
      };
    case 'minimal':
      return {
        backgroundImage: `radial-gradient(circle at center, ${accent}18 0%, transparent 70%)`,
      };
    case 'none':
    default:
      return {};
  }
};

export const CardBackRenderer: React.FC<CardBackRendererProps> = ({
  world,
  setId,
  backOverride,
  size = 'sm',
  borderColorOverride,
  overlayContent,
  onClick,
  className = '',
  style,
  title,
}) => {
  const cfg = backOverride
    ? { ...DEFAULT_CARD_BACK, ...backOverride }
    : resolveCardBack(world, setId);
  const hasCustomImage = Boolean(cfg.image && (cfg.image.kind !== 'url' || cfg.image.value.trim().length > 0));
  const borderColor = borderColorOverride ?? cfg.accentColor ?? '#f59e0b';
  const isMini = size === 'xs';
  const iconSize = isMini ? 16 : size === 'lg' ? 46 : size === 'md' ? 36 : 28;

  return (
    <div
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      title={title ?? (cfg.label || 'Card Back')}
      onKeyDown={(e) => {
        if (onClick && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          onClick();
        }
      }}
      data-card-back="true"
      data-custom-card-back-image={hasCustomImage ? 'true' : undefined}
      className={`relative overflow-hidden flex flex-col items-center justify-center select-none shadow-lg ${
        hasCustomImage ? '' : 'border-2'
      } ${
        BACK_SIZE_CLASSES[size]
      } ${onClick ? 'cursor-pointer card-tilt' : ''} ${className}`}
      style={{
        backgroundColor: cfg.backgroundColor,
        ...(hasCustomImage ? {} : { borderColor, ...PATTERN_BACKGROUND(cfg.pattern, cfg.accentColor) }),
        ...style,
      }}
    >
      {hasCustomImage && cfg.image && (
        <div className="absolute inset-0">
          <ArtworkDisplay
            image={cfg.image}
            name={cfg.label || 'Card Back'}
            accentColor={cfg.accentColor}
          />
          {overlayContent && <div className="absolute inset-0 bg-black/25" />}
        </div>
      )}

      {/* Inner ornate frame */}
      {!isMini && !hasCustomImage && (
        <div
          data-card-back-frame="true"
          className="absolute inset-2 rounded-lg border pointer-events-none"
          style={{ borderColor: `${cfg.accentColor}55` }}
        />
      )}

      {/* Center Emblem + Label (when no full-overlay hides it and no custom back image overrides it) */}
      {!overlayContent && !hasCustomImage && (
        <div
          data-card-back-emblem="true"
          className="relative z-10 flex flex-col items-center justify-center gap-1.5 px-2 text-center"
        >
          <div
            className={`${isMini ? 'w-7 h-7' : 'w-14 h-14'} rounded-full flex items-center justify-center border shadow-inner`}
            style={{
              backgroundColor: `${cfg.accentColor}22`,
              borderColor: `${cfg.accentColor}66`,
            }}
          >
            <IconDisplay
              icon={cfg.centerIcon ?? { kind: 'lucide', value: 'Sparkles' }}
              size={iconSize}
              color={cfg.accentColor}
            />
          </div>
          {!isMini && cfg.label && (
            <span
              className="text-[10px] font-black uppercase tracking-widest px-2 py-0.5 rounded bg-black/50 backdrop-blur-sm border border-white/10"
              style={{ color: cfg.accentColor }}
            >
              {cfg.label}
            </span>
          )}
        </div>
      )}

      {overlayContent && (
        <div className="relative z-10 w-full h-full flex flex-col items-center justify-center gap-2 p-2">
          {!hasCustomImage && (
            <div
              className="w-12 h-12 rounded-full flex items-center justify-center border border-white/15 mb-0.5"
              style={{ backgroundColor: `${cfg.accentColor}22` }}
            >
              <IconDisplay
                icon={cfg.centerIcon ?? { kind: 'lucide', value: 'Sparkles' }}
                size={22}
                color={cfg.accentColor}
              />
            </div>
          )}
          {overlayContent}
        </div>
      )}
    </div>
  );
};
