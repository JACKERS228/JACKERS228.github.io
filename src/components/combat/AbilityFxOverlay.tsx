import React from 'react';
import { useImageUrl } from '../../db/imageStore';
import type { AbilityVisualEffect } from '../../types';

interface AbilityFxOverlayProps {
  effect: AbilityVisualEffect;
  abilityName?: string;
  direction?: 'up' | 'down' | 'left' | 'right';
  fxKey: string | number;
}

export const AbilityFxOverlay: React.FC<AbilityFxOverlayProps> = ({
  effect,
  abilityName,
  fxKey,
}) => {
  const animUrl = useImageUrl(effect.kind === 'animated_image' ? effect.image : undefined);
  if (effect.kind === 'none') return null;

  const primary = effect.color || '#38bdf8';
  const secondary = effect.secondaryColor || '#ffffff';
  const style = effect.particleStyle ?? 'orb';

  return (
    <div
      key={fxKey}
      className="absolute inset-0 pointer-events-none flex flex-col items-center justify-center z-40 overflow-hidden"
    >
      {abilityName && (
        <div
          className="mb-2 px-3 py-1 rounded-full text-[11px] font-black uppercase tracking-widest border shadow-xl animate-pulse"
          style={{
            backgroundColor: '#0f172ae6',
            borderColor: primary,
            color: secondary,
            boxShadow: `0 0 18px ${primary}66`,
          }}
        >
          {abilityName}
        </div>
      )}

      {effect.kind === 'animated_image' && animUrl && (
        <img
          src={animUrl}
          alt={abilityName ?? 'Ability FX'}
          className="max-h-40 max-w-xs object-contain fx-apng-anim drop-shadow-[0_0_24px_rgba(255,255,255,0.5)]"
        />
      )}

      {effect.kind === 'particle' && style === 'beam' && (
        <div className="w-4/5 max-w-lg h-14 relative flex items-center justify-center fx-beam-anim">
          <div
            className="w-full h-5 rounded-full blur-[2px]"
            style={{
              background: `linear-gradient(90deg, transparent, ${primary}, ${secondary}, ${primary}, transparent)`,
              boxShadow: `0 0 32px ${primary}, 0 0 60px ${primary}88`,
            }}
          />
          <div
            className="absolute inset-x-8 h-2 rounded-full"
            style={{ backgroundColor: secondary }}
          />
        </div>
      )}

      {effect.kind === 'particle' && style === 'orb' && (
        <div className="relative w-28 h-28 flex items-center justify-center fx-orb-anim">
          <div
            className="absolute inset-0 rounded-full opacity-55 blur-md"
            style={{ backgroundColor: primary }}
          />
          <div
            className="w-20 h-20 rounded-full border-4 flex items-center justify-center"
            style={{
              borderColor: secondary,
              background: `radial-gradient(circle at 35% 35%, ${secondary}, ${primary} 65%, #0f172a 100%)`,
              boxShadow: `0 0 34px ${primary}, inset 0 0 18px ${secondary}`,
            }}
          />
        </div>
      )}

      {effect.kind === 'particle' && style === 'bolt' && (
        <svg viewBox="0 0 120 140" className="w-28 h-32 fx-bolt-anim overflow-visible">
          <defs>
            <filter id={`boltGlow_${String(fxKey)}`}>
              <feGaussianBlur stdDeviation="3.5" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>
          <polygon
            points="68,4 22,74 56,74 36,136 98,60 62,60"
            fill={secondary}
            stroke={primary}
            strokeWidth="5"
            strokeLinejoin="round"
            filter={`url(#boltGlow_${String(fxKey)})`}
          />
        </svg>
      )}
    </div>
  );
};
