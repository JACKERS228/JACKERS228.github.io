import React, { useEffect, useRef, useState } from 'react';
import { Package } from 'lucide-react';
import { useImageUrl } from '../../db/imageStore';
import type { ImageRef, Object3DWrapConfig } from '../../types';

interface Box3DObjectProps {
  variant: 'deck_box' | 'booster_pack' | 'collector_box';
  frontImage?: ImageRef;
  title: string;
  subtitle?: string;
  accentColor: string;
  wrap3D?: Object3DWrapConfig;
  fallbackIcon?: React.ReactNode;
  promoPreview?: React.ReactNode;
  promoDetailPreview?: React.ReactNode;
  topBadge?: React.ReactNode;
  bottomOverlay?: React.ReactNode;
  isOpening?: boolean;
  interactive?: boolean;
  onClick?: () => void;
  className?: string;
}

const REST_RX = -6;
const REST_RY = 14;

export const Box3DObject: React.FC<Box3DObjectProps> = ({
  variant,
  frontImage,
  title,
  subtitle,
  accentColor,
  wrap3D,
  fallbackIcon,
  promoPreview,
  promoDetailPreview,
  topBadge,
  bottomOverlay,
  isOpening = false,
  interactive = true,
  onClick,
  className = '',
}) => {
  const frontUrl = useImageUrl(frontImage);
  const sideImageUrl = useImageUrl(wrap3D?.sideImage);
  const rootRef = useRef<HTMLDivElement>(null);
  const didDragRef = useRef(false);
  const dragOriginRef = useRef<{ x: number; y: number; startRx: number; startRy: number } | null>(null);
  const [rot, setRot] = useState({ rx: REST_RX, ry: REST_RY, hovering: false, dragging: false });
  const [popoverSide, setPopoverSide] = useState<'right' | 'left'>('right');

  useEffect(() => {
    if (!interactive || !rot.dragging) return;

    const handleWindowMove = (e: MouseEvent) => {
      const origin = dragOriginRef.current;
      if (!origin) return;
      const dx = e.clientX - origin.x;
      const dy = e.clientY - origin.y;
      if (Math.hypot(dx, dy) > 4) {
        didDragRef.current = true;
      }
      setRot((prev) => ({
        ...prev,
        rx: origin.startRx - dy * 0.65,
        ry: origin.startRy + dx * 0.65,
      }));
    };

    const handleWindowUp = () => {
      dragOriginRef.current = null;
      setRot((prev) =>
        didDragRef.current
          ? { rx: REST_RX, ry: REST_RY, hovering: false, dragging: false }
          : { ...prev, dragging: false }
      );
      window.setTimeout(() => {
        didDragRef.current = false;
      }, 40);
    };

    window.addEventListener('mousemove', handleWindowMove);
    window.addEventListener('mouseup', handleWindowUp);
    return () => {
      window.removeEventListener('mousemove', handleWindowMove);
      window.removeEventListener('mouseup', handleWindowUp);
    };
  }, [interactive, rot.dragging]);

  const width = variant === 'booster_pack' ? 196 : variant === 'deck_box' ? 204 : 228;
  const height = variant === 'booster_pack' ? 286 : variant === 'deck_box' ? 250 : 204;
  const depth = variant === 'booster_pack' ? 22 : variant === 'deck_box' ? 52 : 84;
  const halfDepth = depth / 2;

  const pattern = wrap3D?.pattern ?? 'metallic';
  const secondary = wrap3D?.secondaryColor || '#0f172a';
  const sideMode = wrap3D?.sideDisplayMode;
  const useCustomSideImage =
    Boolean(sideImageUrl) &&
    (sideMode === 'custom_image' || (sideMode !== 'title' && pattern === 'custom_image'));

  const sideSurfaceStyle = (): React.CSSProperties => {
    if (useCustomSideImage && sideImageUrl) {
      return {
        backgroundImage: `url(${sideImageUrl})`,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
        backgroundColor: secondary,
      };
    }
    switch (pattern) {
      case 'stripes':
        return {
          backgroundColor: secondary,
          backgroundImage: `repeating-linear-gradient(45deg, ${accentColor}f0 0 10px, ${secondary} 10px 20px)`,
        };
      case 'foil_grid':
        return {
          backgroundColor: secondary,
          backgroundImage: `radial-gradient(${accentColor}aa 1.5px, transparent 1.5px), linear-gradient(90deg, ${accentColor}44 1px, transparent 1px)`,
          backgroundSize: '12px 12px',
        };
      case 'metallic':
        return {
          backgroundColor: secondary,
          backgroundImage: `linear-gradient(135deg, ${accentColor}f2 0%, ${secondary}ee 48%, ${accentColor}d8 100%)`,
        };
      case 'custom_image':
      case 'solid':
      default:
        return {
          backgroundColor: secondary,
          backgroundImage: `linear-gradient(180deg, ${accentColor}eb, ${secondary})`,
        };
    }
  };

  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!interactive || e.button !== 0) return;
    didDragRef.current = false;
    dragOriginRef.current = {
      x: e.clientX,
      y: e.clientY,
      startRx: rot.rx,
      startRy: rot.ry,
    };
    setRot((prev) => ({ ...prev, dragging: true, hovering: true }));
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!interactive || rot.dragging) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (typeof window !== 'undefined') {
      setPopoverSide(rect.right + 260 > window.innerWidth ? 'left' : 'right');
    }
    const px = (e.clientX - rect.left) / Math.max(1, rect.width);
    const py = (e.clientY - rect.top) / Math.max(1, rect.height);
    setRot({
      rx: -8 + (0.5 - py) * 18,
      ry: 16 + (px - 0.5) * 26,
      hovering: true,
      dragging: false,
    });
  };

  const handleClick = () => {
    if (didDragRef.current) {
      didDragRef.current = false;
      return;
    }
    onClick?.();
  };

  const renderSideTitleStrip = () => {
    if (useCustomSideImage) {
      return null;
    }
    return (
      <span
        className="px-1.5 py-0.5 rounded bg-slate-950/65 text-[9px] font-black uppercase tracking-[0.2em] text-white/95 whitespace-nowrap drop-shadow border border-white/15"
        style={{ writingMode: 'vertical-rl' }}
      >
        {title}
      </span>
    );
  };

  return (
    <div
      ref={rootRef}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      draggable={false}
      onDragStart={(e) => e.preventDefault()}
      onKeyDown={(e) => {
        if (onClick && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          onClick();
        }
      }}
      onClick={handleClick}
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseLeave={() => {
        if (!rot.dragging) {
          setRot({ rx: REST_RX, ry: REST_RY, hovering: false, dragging: false });
        }
      }}
      title={interactive ? 'Click to open, drag to rotate' : undefined}
      className={`relative flex flex-col items-center justify-center select-none ${
        rot.hovering || rot.dragging ? 'z-40' : ''
      } ${
        onClick ? (rot.dragging ? 'cursor-grabbing' : 'cursor-grab') : rot.dragging ? 'cursor-grabbing' : 'cursor-default'
      } ${className}`}
      style={{ width: width + 44, height: height + 36, perspective: '1050px' }}
    >
      {/* Floating Detailed Promo Card Popover on Box Hover */}
      {variant === 'collector_box' && promoDetailPreview && rot.hovering && !rot.dragging && !isOpening && (
        <div
          data-promo-hover-detail="true"
          className={`pointer-events-none absolute top-1/2 -translate-y-1/2 z-50 rounded-2xl bg-slate-950/95 border-2 p-2.5 shadow-2xl space-y-1.5 backdrop-blur-md ${
            popoverSide === 'right' ? 'left-full ml-2' : 'right-full mr-2'
          }`}
          style={{ borderColor: accentColor, boxShadow: `0 18px 40px rgba(0,0,0,0.85), 0 0 24px ${accentColor}55` }}
        >
          <div
            className="text-[10px] font-black uppercase tracking-wider text-center px-2 py-0.5 rounded-full text-slate-950"
            style={{ backgroundColor: accentColor }}
          >
            Featured Promo
          </div>
          {promoDetailPreview}
        </div>
      )}
      {/* Accent glow pop ring & halo during 3D opening */}
      {isOpening && (
        <>
          <div
            className="pointer-events-none absolute left-1/2 top-1/2 rounded-full object3d-ring-burst z-30 border-4"
            style={{
              width: width * 0.9,
              height: width * 0.9,
              borderColor: accentColor,
              boxShadow: `0 0 42px ${accentColor}, inset 0 0 28px ${accentColor}aa`,
            }}
          />
          <div
            className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-3xl animate-pulse z-20"
            style={{
              width: width + 32,
              height: height + 24,
              background: `radial-gradient(circle, ${accentColor}66 0%, ${accentColor}22 48%, transparent 74%)`,
            }}
          />
        </>
      )}

      {/* Outer pop wrapper decoupled from inner prism rotation */}
      <div
        className={`relative ${isOpening ? 'object3d-glow-pop' : ''}`}
        style={{
          width,
          height,
          transformStyle: 'preserve-3d',
        }}
      >
        {/* 3D Prism */}
        <div
          data-box3d-prism="true"
          className="relative w-full h-full"
          style={{
            transformStyle: 'preserve-3d',
            transform: `rotateX(${rot.rx.toFixed(1)}deg) rotateY(${rot.ry.toFixed(1)}deg)${
              rot.hovering && !rot.dragging ? ' scale3d(1.04, 1.04, 1.04)' : ''
            }`,
            transition: rot.dragging ? 'none' : 'transform 0.4s cubic-bezier(0.22, 1, 0.36, 1)',
          }}
        >
        {/* FRONT FACE */}
        <div
          className="absolute inset-0 rounded-xl overflow-hidden border-2 flex flex-col justify-between shadow-2xl"
          style={{
            transform: `translateZ(${halfDepth}px)`,
            backfaceVisibility: 'hidden',
            WebkitBackfaceVisibility: 'hidden',
            opacity: 0.98,
            borderColor: accentColor,
            backgroundColor: '#020617',
            boxShadow: isOpening
              ? `0 0 46px ${accentColor}, 0 20px 35px rgba(0,0,0,0.8)`
              : `0 20px 35px rgba(0,0,0,0.75), 0 0 24px ${accentColor}44`,
          }}
        >
          {frontUrl ? (
            <img
              src={frontUrl}
              alt={title}
              draggable={false}
              className="absolute inset-0 w-full h-full object-cover"
            />
          ) : (
            <div
              className="absolute inset-0 flex items-center justify-center"
              style={{
                background: `radial-gradient(circle at 30% 20%, ${accentColor}66, #0f172a 78%)`,
              }}
            >
              {fallbackIcon ?? <Package size={44} style={{ color: accentColor }} />}
            </div>
          )}

          {/* Promo Inset on Collector Box Front Face */}
          {variant === 'collector_box' && promoPreview && (
            <div
              className="absolute right-2.5 bottom-14 z-10 w-16 rounded-lg border-2 bg-slate-950/90 shadow-xl overflow-hidden pointer-events-none"
              style={{ borderColor: accentColor, boxShadow: `0 0 14px ${accentColor}66` }}
            >
              <div
                className="text-[7px] font-black uppercase tracking-wider text-center py-0.5 text-slate-950"
                style={{ backgroundColor: accentColor }}
              >
                PROMO
              </div>
              <div className="p-0.5">{promoPreview}</div>
            </div>
          )}

          {/* Top metallic foil crimp */}
          {variant === 'booster_pack' && (
            <div
              className="relative z-10 h-5 border-b border-white/25"
              style={{
                backgroundImage: `repeating-linear-gradient(90deg, ${accentColor}dd 0 4px, #ffffff44 4px 6px)`,
              }}
            />
          )}

          {variant !== 'booster_pack' && topBadge && (
            <div className="relative z-10 p-2.5 flex flex-col gap-1">
              {topBadge}
            </div>
          )}

          <div
            className={`relative z-10 mt-auto p-3 bg-gradient-to-t from-slate-950 via-slate-950/90 to-transparent ${
              variant === 'collector_box' && promoPreview ? 'pr-20' : ''
            }`}
          >
            {variant === 'booster_pack' && topBadge && (
              <div data-booster-counts-above-title="true" className="mb-1.5 flex flex-wrap gap-1 items-center">
                {topBadge}
              </div>
            )}
            <div className="font-extrabold text-sm text-white leading-tight truncate">{title}</div>
            {subtitle && <div className="text-[10px] text-slate-300 truncate">{subtitle}</div>}
            {bottomOverlay && <div className="mt-1">{bottomOverlay}</div>}
          </div>

          {/* Specular sheen on hover / glow pop flash */}
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              background: isOpening
                ? `radial-gradient(circle at 50% 50%, #ffffff88, ${accentColor}55 45%, transparent 78%)`
                : 'linear-gradient(125deg, rgba(255,255,255,0.22) 0%, transparent 45%, rgba(255,255,255,0.06) 80%)',
            }}
          />
        </div>

        {/* BACK FACE */}
        <div
          className="absolute inset-0 rounded-xl border p-4 flex flex-col items-center justify-between text-center"
          style={{
            transform: `rotateY(180deg) translateZ(${halfDepth}px)`,
            backfaceVisibility: 'hidden',
            WebkitBackfaceVisibility: 'hidden',
            opacity: 0.96,
            borderColor: `${accentColor}99`,
            ...sideSurfaceStyle(),
          }}
        >
          <span
            className="px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-widest text-slate-950"
            style={{ backgroundColor: accentColor }}
          >
            {variant === 'booster_pack'
              ? 'Booster Pack'
              : variant === 'deck_box'
                ? 'Deck Box'
                : 'Collector Box'}
          </span>
          <div className="px-2 py-1.5 rounded-lg bg-slate-950/85 border border-white/10">
            <div className="font-extrabold text-sm text-white leading-tight">{title}</div>
            {subtitle && <div className="text-[10px] text-slate-300 mt-0.5 line-clamp-2">{subtitle}</div>}
          </div>
          <div className="text-[9px] uppercase tracking-[0.2em] text-slate-200/80 font-bold">
            Sealed Edition
          </div>
        </div>

        {/* RIGHT SIDE FACE */}
        <div
          className="absolute top-0 bottom-0 rounded-r-md border flex items-center justify-center overflow-hidden"
          style={{
            width: depth,
            right: -halfDepth,
            transform: 'rotateY(90deg)',
            backfaceVisibility: 'hidden',
            WebkitBackfaceVisibility: 'hidden',
            opacity: 0.96,
            borderColor: `${accentColor}88`,
            ...sideSurfaceStyle(),
          }}
        >
          {renderSideTitleStrip()}
        </div>

        {/* LEFT SIDE FACE */}
        <div
          className="absolute top-0 bottom-0 rounded-l-md border flex items-center justify-center overflow-hidden"
          style={{
            width: depth,
            left: -halfDepth,
            transform: 'rotateY(-90deg)',
            backfaceVisibility: 'hidden',
            WebkitBackfaceVisibility: 'hidden',
            opacity: 0.96,
            borderColor: `${accentColor}88`,
            ...sideSurfaceStyle(),
          }}
        >
          {renderSideTitleStrip()}
        </div>

        {/* TOP FACE */}
        <div
          className="absolute left-0 right-0 rounded-t-md border flex items-center justify-center overflow-hidden"
          style={{
            height: depth,
            top: -halfDepth,
            transform: 'rotateX(90deg)',
            backfaceVisibility: 'hidden',
            WebkitBackfaceVisibility: 'hidden',
            opacity: 0.96,
            borderColor: `${accentColor}aa`,
            ...sideSurfaceStyle(),
          }}
        >
          <span className="px-2 py-0.5 rounded bg-slate-950/75 text-[8px] font-black uppercase tracking-widest text-white/95 truncate max-w-[90%]">
            {title}
          </span>
        </div>

        {/* BOTTOM FACE */}
        <div
          className="absolute left-0 right-0 rounded-b-md border"
          style={{
            height: depth,
            bottom: -halfDepth,
            transform: 'rotateX(-90deg)',
            backfaceVisibility: 'hidden',
            WebkitBackfaceVisibility: 'hidden',
            opacity: 0.96,
            borderColor: `${accentColor}66`,
            backgroundColor: secondary,
          }}
        />
        </div>
      </div>
    </div>
  );
};
