import React, { useEffect, useRef, useState } from 'react';

interface Card3DWrapperProps {
  enabled: boolean;
  children: React.ReactNode;
  backFace?: React.ReactNode;
  className?: string;
}

export const Card3DWrapper: React.FC<Card3DWrapperProps> = ({
  enabled,
  children,
  backFace,
  className = '',
}) => {
  const ref = useRef<HTMLDivElement>(null);
  const didDragRef = useRef(false);
  const dragOriginRef = useRef<{ x: number; y: number; startRx: number; startRy: number } | null>(null);
  const [pose, setPose] = useState({ rx: 0, ry: 0, gx: 50, gy: 50, hovering: false, dragging: false });

  useEffect(() => {
    if (!enabled || !pose.dragging) return;

    const handleWindowMove = (e: MouseEvent) => {
      const origin = dragOriginRef.current;
      if (!origin) return;
      const dx = e.clientX - origin.x;
      const dy = e.clientY - origin.y;
      if (Math.hypot(dx, dy) > 4) {
        didDragRef.current = true;
      }
      setPose((prev) => ({
        ...prev,
        rx: origin.startRx - dy * 0.72,
        ry: origin.startRy + dx * 0.72,
        gx: Math.max(0, Math.min(100, 50 + (dx % 120) * 0.4)),
        gy: Math.max(0, Math.min(100, 50 + (dy % 120) * 0.4)),
      }));
    };

    const handleWindowUp = () => {
      dragOriginRef.current = null;
      setPose({ rx: 0, ry: 0, gx: 50, gy: 50, hovering: false, dragging: false });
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
  }, [enabled, pose.dragging]);

  if (!enabled) {
    return <div className={`relative overflow-visible ${className}`}>{children}</div>;
  }

  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    didDragRef.current = false;
    dragOriginRef.current = {
      x: e.clientX,
      y: e.clientY,
      startRx: pose.rx,
      startRy: pose.ry,
    };
    setPose((prev) => ({ ...prev, dragging: true, hovering: true }));
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (pose.dragging) return;
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    const ry = (px - 0.5) * 18;
    const rx = (0.5 - py) * 16;
    setPose({ rx, ry, gx: px * 100, gy: py * 100, hovering: true, dragging: false });
  };

  const handleMouseLeave = () => {
    if (pose.dragging) return;
    setPose({ rx: 0, ry: 0, gx: 50, gy: 50, hovering: false, dragging: false });
  };

  const handleClickCapture = (e: React.MouseEvent<HTMLDivElement>) => {
    if (didDragRef.current) {
      e.stopPropagation();
      e.preventDefault();
      didDragRef.current = false;
    }
  };

  const isScaled = pose.hovering && !pose.dragging;

  return (
    <div
      ref={ref}
      draggable={false}
      onDragStart={(e) => e.preventDefault()}
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      onClickCapture={handleClickCapture}
      className={`relative overflow-visible select-none ${pose.dragging ? 'cursor-grabbing' : 'cursor-grab'} ${className}`}
      style={{
        transform:
          pose.hovering || pose.dragging
            ? `perspective(920px) rotateX(${pose.rx.toFixed(1)}deg) rotateY(${pose.ry.toFixed(1)}deg)${
                isScaled ? ' scale3d(1.03, 1.03, 1.03)' : ''
              }`
            : 'perspective(920px) rotateX(0deg) rotateY(0deg)',
        transition: pose.dragging ? 'none' : 'transform 0.35s cubic-bezier(0.22, 1, 0.36, 1)',
        transformStyle: 'preserve-3d',
        zIndex: pose.dragging ? 40 : pose.hovering ? 25 : undefined,
      }}
    >
      {/* Front Face */}
      <div
        className="relative w-full h-full"
        style={{
          backfaceVisibility: 'hidden',
          WebkitBackfaceVisibility: 'hidden',
          transformStyle: 'preserve-3d',
          opacity: 0.99,
        }}
      >
        {children}
        {pose.hovering && (
          <div
            className="pointer-events-none absolute inset-0 rounded-xl z-20 transition-opacity duration-150"
            style={{
              background: `radial-gradient(circle at ${pose.gx}% ${pose.gy}%, rgba(255,255,255,0.22), rgba(255,255,255,0.04) 42%, transparent 70%)`,
              mixBlendMode: 'screen',
            }}
          />
        )}
      </div>

      {/* Back Face revealed when dragged past 90deg */}
      <div
        className="pointer-events-none absolute inset-0 rounded-xl overflow-hidden bg-slate-950"
        style={{
          backfaceVisibility: 'hidden',
          WebkitBackfaceVisibility: 'hidden',
          transform: 'rotateY(180deg)',
          opacity: 0.98,
        }}
      >
        {backFace ?? (
          <div className="w-full h-full rounded-xl bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-950 border-2 border-amber-400/50 flex flex-col items-center justify-center p-3 text-center">
            <div className="w-10 h-10 rounded-full border-2 border-amber-400/60 bg-amber-500/10 flex items-center justify-center text-amber-300 font-black text-sm">
              TCG
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
