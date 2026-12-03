import React from 'react';
import { Info } from 'lucide-react';

interface InfoTooltipProps {
  text: string;
  className?: string;
}

export const InfoTooltip: React.FC<InfoTooltipProps> = ({ text, className = '' }) => {
  if (!text) return null;
  return (
    <span
      className={`relative inline-flex items-center group cursor-help align-middle ${className}`}
      title={text}
      tabIndex={0}
      aria-label={text}
    >
      <Info size={12} className="text-slate-400 hover:text-sky-300 transition shrink-0" />
      <span
        role="tooltip"
        className="pointer-events-none opacity-0 group-hover:opacity-100 group-focus:opacity-100 transition-opacity duration-150 absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 w-56 max-w-xs px-2.5 py-1.5 rounded-lg bg-slate-950/95 border border-slate-700 text-[11px] font-normal normal-case tracking-normal text-slate-200 shadow-2xl z-50 leading-snug text-left"
      >
        {text}
      </span>
    </span>
  );
};
