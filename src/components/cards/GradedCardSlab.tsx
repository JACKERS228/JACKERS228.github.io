import React from 'react';
import { Award, ShieldCheck } from 'lucide-react';
import type {
  CardGradeRecord,
  CardKind,
  CharacterCard,
  EquipmentDef,
  InstantDef,
  PetDef,
  WorldData,
} from '../../types';
import { CardRenderer } from './CardRenderer';

interface GradedCardSlabProps {
  world: WorldData;
  kind: CardKind;
  entity: CharacterCard | PetDef | EquipmentDef | InstantDef;
  grade: CardGradeRecord;
  variationId?: string;
  setIdOverride?: string;
  promoStatBoosts?: Record<string, number>;
  promoLabel?: string;
  size?: 'sm' | 'md' | 'lg' | 'fill';
  className?: string;
  onClick?: () => void;
}

/**
 * PSA-style protective acrylic grading slab wrapping a CardRenderer.
 * Displays the card's Year, Set, Card Name, Cert #, and Grade Tier in the top label sleeve.
 */
export const GradedCardSlab: React.FC<GradedCardSlabProps> = ({
  world,
  kind,
  entity,
  grade,
  variationId,
  setIdOverride,
  promoStatBoosts,
  promoLabel,
  size = 'md',
  className = '',
  onClick,
}) => {
  const { settings } = world;
  const resolvedSetId = setIdOverride ?? entity.setId;
  const setDef = resolvedSetId ? settings.sets.find((s) => s.id === resolvedSetId) : undefined;
  const displayYear = grade.year ?? setDef?.year;
  const isSmall = size === 'sm';

  return (
    <div
      onClick={onClick}
      data-graded-slab={grade.certNumber}
      className={`inline-flex flex-col rounded-2xl p-1.5 select-none transition-all ${
        onClick ? 'cursor-pointer hover:-translate-y-0.5' : ''
      } ${className}`}
      style={{
        background:
          'linear-gradient(145deg, rgba(226,232,240,0.22) 0%, rgba(15,23,42,0.92) 38%, rgba(148,163,184,0.24) 100%)',
        border: `2px solid ${grade.color}99`,
        boxShadow: `0 12px 28px rgba(0,0,0,0.55), inset 0 1px 1px rgba(255,255,255,0.28), 0 0 18px ${grade.color}33`,
      }}
    >
      {/* PSA-Style Top Grading Label Header */}
      <div
        className={`rounded-t-xl rounded-b-md border-2 bg-slate-50 text-slate-950 ${
          isSmall ? 'px-1.5 py-1 mb-1' : 'px-2.5 py-1.5 mb-1.5'
        }`}
        style={{
          borderColor: grade.color,
          boxShadow: 'inset 0 0 0 1px rgba(15,23,42,0.12)',
        }}
      >
        <div className="flex items-start justify-between gap-1.5">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1 flex-wrap text-[8px] font-extrabold uppercase tracking-wider text-slate-600">
              {displayYear && (
                <span data-slab-year="true" className="px-1 py-0.2 rounded bg-slate-200 text-slate-900">
                  {displayYear}
                </span>
              )}
              <span data-slab-set="true" className="truncate">
                {setDef ? setDef.name : 'CORE EDITION'}
              </span>
            </div>
            <div
              data-slab-name="true"
              className={`font-black text-slate-950 leading-tight break-words mt-0.5 ${
                isSmall ? 'text-[9px]' : 'text-[11px]'
              }`}
            >
              {entity.name}
            </div>
            <div className="flex items-center gap-1 text-[8px] font-mono text-slate-500 mt-0.5">
              <ShieldCheck className="w-2.5 h-2.5 text-emerald-600 shrink-0" />
              <span>#{grade.certNumber}</span>
            </div>
          </div>

          <div
            data-slab-grade="true"
            className="shrink-0 rounded-lg px-1.5 py-1 text-center border flex flex-col items-center justify-center min-w-[42px]"
            style={{
              backgroundColor: `${grade.color}18`,
              borderColor: grade.color,
            }}
          >
            <span
              className="text-[7px] font-black uppercase tracking-wider leading-none"
              style={{ color: grade.color }}
            >
              {grade.shortLabel}
            </span>
            <span
              className={`font-black leading-none mt-0.5 ${isSmall ? 'text-sm' : 'text-lg'}`}
              style={{ color: grade.color }}
            >
              {grade.gradeNumber}
            </span>
          </div>
        </div>
      </div>

      {/* Inner Protective Acrylic Frame */}
      <div className="rounded-xl p-1 bg-slate-950/90 border border-slate-300/20 flex items-center justify-center">
        <CardRenderer
          world={world}
          kind={kind}
          entity={entity}
          variationId={variationId}
          setIdOverride={setIdOverride}
          promoStatBoosts={promoStatBoosts}
          promoLabel={promoLabel}
          size={size}
          showTitleCard={false}
        />
      </div>

      {/* Bottom Slab Seal */}
      <div className="flex items-center justify-between px-1.5 pt-1 text-[8px] font-bold uppercase tracking-wider text-slate-400">
        <span className="inline-flex items-center gap-1">
          <Award className="w-2.5 h-2.5" style={{ color: grade.color }} />
          {grade.label}
        </span>
        <span style={{ color: grade.color }}>{grade.valueMultiplier}× Val</span>
      </div>
    </div>
  );
};
