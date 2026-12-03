import React from 'react';
import { Sparkles } from 'lucide-react';
import { useImageUrl } from '../../db/imageStore';
import type { Battler2DConfig } from '../../types';
import { getDisplayImageStyle } from '../media/MediaDisplay';

interface BattlerSpriteDisplayProps {
  config: Battler2DConfig;
  name: string;
  heightClass?: string;
  className?: string;
}

export const BattlerSpriteDisplay: React.FC<BattlerSpriteDisplayProps> = ({
  config,
  name,
  heightClass = 'h-24',
  className = '',
}) => {
  const url = useImageUrl(config.image);
  const animClass = `battler-anim-${config.idleAnimation ?? 'none'}`;
  const scale = config.scale ?? 1;

  if (!url) {
    return (
      <div className={`${heightClass} flex items-center justify-center ${className}`}>
        <div
          className={`w-12 h-12 rounded-full bg-slate-900/60 border border-slate-700/60 flex items-center justify-center ${animClass}`}
          style={{ transform: scale !== 1 ? `scale(${scale})` : undefined }}
        >
          <Sparkles size={20} className="text-amber-300 opacity-80" />
        </div>
      </div>
    );
  }

  return (
    <div className={`${heightClass} flex items-center justify-center overflow-visible ${className}`}>
      <div className={`h-full flex items-center justify-center ${animClass}`}>
        <img
          src={url}
          alt={name}
          className="max-h-full w-auto object-contain select-none pointer-events-none drop-shadow-[0_10px_18px_rgba(0,0,0,0.68)]"
          style={{
            ...getDisplayImageStyle(config.image?.display),
            objectFit: 'contain',
            transform: scale !== 1 ? `scale(${scale})` : undefined,
          }}
        />
      </div>
    </div>
  );
};
