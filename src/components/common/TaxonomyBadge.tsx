import React from 'react';
import type { IconDisplayMode, IconRef } from '../../types';
import { IconDisplay } from '../media/MediaDisplay';

export function resolveIconDisplayMode(
  iconDisplayMode?: IconDisplayMode,
  replaceTextWithIcon?: boolean,
  defaultMode: IconDisplayMode = 'both'
): IconDisplayMode {
  if (iconDisplayMode) return iconDisplayMode;
  if (replaceTextWithIcon) return 'icon_only';
  return defaultMode;
}

interface TaxonomyBadgeProps {
  icon?: IconRef;
  label: string;
  iconDisplayMode?: IconDisplayMode;
  replaceTextWithIcon?: boolean;
  defaultMode?: IconDisplayMode;
  color?: string;
  iconSize?: number;
  className?: string;
  style?: React.CSSProperties;
  title?: string;
  suffix?: React.ReactNode;
}

export const TaxonomyBadge: React.FC<TaxonomyBadgeProps> = ({
  icon,
  label,
  iconDisplayMode,
  replaceTextWithIcon = false,
  defaultMode = 'both',
  color,
  iconSize = 10,
  className = '',
  style,
  title,
  suffix,
}) => {
  const mode = resolveIconDisplayMode(iconDisplayMode, replaceTextWithIcon, defaultMode);
  const showIcon = Boolean(icon) && mode !== 'label_only';
  const showLabel = mode !== 'icon_only' || !icon;

  return (
    <span
      title={title ?? label}
      aria-label={label}
      data-icon-display-mode={mode}
      className={`inline-flex items-center gap-1 ${className}`}
      style={style}
    >
      {showIcon && icon && <IconDisplay icon={icon} size={iconSize} color={color} />}
      {showLabel && <span>{label}</span>}
      {suffix}
    </span>
  );
};
