import React from 'react';
import type { CurrencyDef } from '../../types';
import { IconDisplay } from '../media/MediaDisplay';

interface CurrencyIconProps {
  currency?: CurrencyDef;
  size?: number;
  className?: string;
}

export const CurrencyIcon: React.FC<CurrencyIconProps> = ({
  currency,
  size = 13,
  className = '',
}) => {
  if (currency?.iconDisplayMode === 'label_only') return null;
  return (
    <IconDisplay
      icon={currency?.icon}
      fallbackLucide="Coins"
      size={size}
      color={currency?.iconColor ?? currency?.color ?? '#fbbf24'}
      className={className}
    />
  );
};

interface CurrencyAmountProps {
  currency?: CurrencyDef;
  amount: number | string;
  showName?: boolean;
  useShortLabel?: boolean;
  size?: number;
  className?: string;
}

export const CurrencyAmount: React.FC<CurrencyAmountProps> = ({
  currency,
  amount,
  showName = true,
  useShortLabel = false,
  size = 13,
  className = '',
}) => {
  const mode = currency?.iconDisplayMode ?? 'both';
  const label = useShortLabel ? currency?.shortLabel ?? currency?.name : currency?.name;
  const shouldShowName = Boolean(label) && (mode === 'label_only' || (mode === 'both' && showName));
  const labelCol = currency?.labelColor ?? currency?.color ?? '#fbbf24';
  return (
    <span data-icon-display-mode={mode} className={`inline-flex items-center gap-1 ${className}`}>
      {mode !== 'label_only' && <CurrencyIcon currency={currency} size={size} />}
      <span className="font-bold" style={{ color: labelCol }}>
        {amount}
      </span>
      {shouldShowName && <span style={{ color: labelCol }}>{label}</span>}
    </span>
  );
};
