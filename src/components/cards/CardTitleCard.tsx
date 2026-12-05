import React from 'react';

interface CardTitleCardProps {
  name: string;
  color: string;
  rarityName?: string;
  size?: 'sm' | 'md' | 'lg' | 'fill';
  scale?: number;
  className?: string;
}

const WIDTH_CLASSES: Record<'sm' | 'md' | 'lg' | 'fill', string> = {
  sm: 'w-44',
  md: 'w-56',
  lg: 'w-72',
  fill: 'w-full',
};

const BASE_WIDTH_PX: Record<'sm' | 'md' | 'lg' | 'fill', number> = {
  sm: 176,
  md: 224,
  lg: 288,
  fill: 176,
};

const BASE_FONT_PX: Record<'sm' | 'md' | 'lg' | 'fill', number> = {
  sm: 10,
  md: 11,
  lg: 12,
  fill: 10,
};

/**
 * Displays the full, non-truncated card name in a sleek rarity-colored box directly below a card.
 */
export const CardTitleCard: React.FC<CardTitleCardProps> = ({
  name,
  color,
  rarityName,
  size = 'md',
  scale = 1,
  className = '',
}) => {
  const safeScale = Math.min(1.4, Math.max(0.7, Number.isFinite(scale) ? scale : 1));
  const useFullWidth = size === 'fill' || className.includes('w-full');
  const textSize =
    size === 'lg' ? 'text-xs' : size === 'md' ? 'text-[11px]' : 'text-[10px]';

  return (
    <div
      data-card-title-box="true"
      data-rarity-color={color}
      title={rarityName ? `${name} (${rarityName})` : name}
      className={`${useFullWidth ? 'w-full' : WIDTH_CLASSES[size]} rounded-lg px-2 py-1 text-center font-bold text-slate-100 leading-tight break-words whitespace-normal shadow-sm select-none ${textSize} ${className}`}
      style={{
        width: !useFullWidth && safeScale !== 1 ? `${Math.round(BASE_WIDTH_PX[size] * safeScale)}px` : undefined,
        fontSize: safeScale !== 1 ? `${Number((BASE_FONT_PX[size] * safeScale).toFixed(2))}px` : undefined,
        background: `linear-gradient(135deg, ${color}38 0%, rgba(15, 23, 42, 0.94) 100%)`,
        border: `1.5px solid ${color}99`,
        boxShadow: `0 2px 10px ${color}26, inset 0 1px 0 rgba(255,255,255,0.12)`,
      }}
    >
      {name}
    </div>
  );
};
