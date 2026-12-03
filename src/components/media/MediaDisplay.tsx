import React from 'react';
import * as LucideIcons from 'lucide-react';
import { useImageUrl } from '../../db/imageStore';
import { DEFAULT_IMAGE_DISPLAY, type IconRef, type ImageDisplayConfig, type ImageRef } from '../../types';

export const CURATED_LUCIDE_ICONS = [
  'Flame', 'Snowflake', 'Leaf', 'Zap', 'Sun', 'Moon', 'Droplet', 'Wind',
  'Heart', 'HeartPulse', 'HeartHandshake', 'Sword', 'Swords', 'Shield', 'ShieldAlert', 'ShieldCheck',
  'Crown', 'Gem', 'Star', 'Sparkles', 'Sparkle', 'Skull', 'Ghost', 'Eye', 'EyeOff',
  'Wand2', 'Compass', 'Brain', 'Activity', 'Trophy', 'Award', 'Medal', 'Flag',
  'PawPrint', 'Cat', 'Bird', 'Bug', 'Fish', 'Bot', 'Trees', 'Mountain',
  'User', 'Users', 'Handshake', 'BookOpen', 'Scroll', 'Key', 'Lock', 'Coins',
  'ZapOff', 'Target', 'Crosshair', 'Hourglass', 'Anchor', 'Feather', 'Hammer', 'Axe',
  'Circle', 'Hexagon', 'Diamond', 'Triangle', 'Plus', 'Minus', 'AlertTriangle', 'Infinity',
] as const;

export function getDisplayImageStyle(display?: ImageDisplayConfig): React.CSSProperties {
  const cfg = display ?? DEFAULT_IMAGE_DISPLAY;
  const zoom = cfg.zoom || 1;
  const rot = cfg.rotation || 0;
  return {
    objectFit: cfg.fit,
    objectPosition: `${cfg.posX}% ${cfg.posY}%`,
    transform: zoom !== 1 || rot !== 0 ? `scale(${zoom}) rotate(${rot}deg)` : undefined,
    transformOrigin: `${cfg.posX}% ${cfg.posY}%`,
  };
}

interface IconDisplayProps {
  icon?: IconRef;
  fallbackLucide?: string;
  size?: number;
  color?: string;
  className?: string;
}

export const IconDisplay: React.FC<IconDisplayProps> = ({
  icon,
  fallbackLucide = 'Sparkles',
  size = 16,
  color,
  className = '',
}) => {
  const imageRef: ImageRef | undefined =
    icon && (icon.kind === 'blob' || icon.kind === 'url')
      ? { kind: icon.kind, value: icon.value, display: icon.display }
      : undefined;
  const imgUrl = useImageUrl(imageRef);

  if (imageRef && imgUrl) {
    return (
      <img
        src={imgUrl}
        alt="icon"
        style={{
          width: size,
          height: size,
          ...getDisplayImageStyle(imageRef.display),
        }}
        className={`inline-block rounded shrink-0 ${className}`}
      />
    );
  }

  const iconName = icon?.kind === 'lucide' ? icon.value : fallbackLucide;
  const IconComp =
    (LucideIcons as unknown as Record<string, React.ComponentType<{ size?: number; color?: string; className?: string }>>)[
      iconName
    ] ?? LucideIcons.Sparkles;

  return <IconComp size={size} color={color} className={`shrink-0 ${className}`} />;
};

interface ArtworkDisplayProps {
  image?: ImageRef;
  name: string;
  accentColor?: string;
  fallbackIcon?: IconRef;
  className?: string;
}

export const ArtworkDisplay: React.FC<ArtworkDisplayProps> = ({
  image,
  name,
  accentColor = '#38bdf8',
  fallbackIcon,
  className = '',
}) => {
  const resolved = useImageUrl(image);

  if (resolved) {
    return (
      <div className="w-full h-full overflow-hidden bg-slate-950">
        <img
          src={resolved}
          alt={name}
          style={getDisplayImageStyle(image?.display)}
          className={`w-full h-full transition-transform duration-150 ${className}`}
        />
      </div>
    );
  }

  // Procedural SVG crest & gradient fallback when no custom image URL/upload is set
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('');

  return (
    <div
      className={`w-full h-full flex flex-col items-center justify-center relative overflow-hidden select-none ${className}`}
      style={{
        background: `radial-gradient(circle at 30% 25%, ${accentColor}44, #0f172a 75%)`,
      }}
    >
      <svg
        viewBox="0 0 120 120"
        className="absolute inset-0 w-full h-full opacity-20 pointer-events-none"
      >
        <circle cx="60" cy="60" r="46" fill="none" stroke={accentColor} strokeWidth="1.5" strokeDasharray="4 4" />
        <polygon points="60,12 104,60 60,108 16,60" fill="none" stroke={accentColor} strokeWidth="1" />
      </svg>
      <div
        className="w-12 h-12 rounded-full flex items-center justify-center border border-white/20 shadow-lg backdrop-blur-sm"
        style={{ backgroundColor: `${accentColor}30` }}
      >
        {fallbackIcon ? (
          <IconDisplay icon={fallbackIcon} size={24} color={accentColor} />
        ) : (
          <span className="text-sm font-bold tracking-wider text-white">{initials || '?'}</span>
        )}
      </div>
    </div>
  );
};
