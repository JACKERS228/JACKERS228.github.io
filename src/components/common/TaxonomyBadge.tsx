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
  iconColor?: string;
  labelColor?: string;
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
  iconColor,
  labelColor,
  iconSize = 10,
  className = '',
  style,
  title,
  suffix,
}) => {
  const mode = resolveIconDisplayMode(iconDisplayMode, replaceTextWithIcon, defaultMode);
  const showIcon = Boolean(icon) && mode !== 'label_only';
  const showLabel = mode !== 'icon_only' || !icon;
  const resolvedIconColor = iconColor ?? color;
  const resolvedLabelColor = labelColor ?? color;

  return (
    <span
      title={title ?? label}
      aria-label={label}
      data-icon-display-mode={mode}
      className={`inline-flex items-center gap-1 ${className}`}
      style={style}
    >
      {showIcon && icon && <IconDisplay icon={icon} size={iconSize} color={resolvedIconColor} />}
      {showLabel && (
        <span style={resolvedLabelColor ? { color: resolvedLabelColor } : undefined}>{label}</span>
      )}
      {suffix}
    </span>
  );
};
