import React from 'react';

interface CardStackWrapperProps {
  count: number;
  accentColor?: string;
  fullSize?: boolean;
  children: React.ReactNode;
}

/**
 * Renders subtle offset backing cards behind the top card when multiple copies are owned,
 * leaving only the top card movable when 3D hover tilt is active.
 */
export const CardStackWrapper: React.FC<CardStackWrapperProps> = ({
  count,
  accentColor = '#334155',
  fullSize = false,
  children,
}) => {
  if (count <= 1) {
    return <>{children}</>;
  }

  const stackDepth = Math.min(3, count - 1);
  const layers = Array.from({ length: stackDepth }).map((_, i) => stackDepth - i);

  return (
    <div
      className={`relative overflow-visible ${fullSize ? 'w-full h-full' : 'inline-block'}`}
      style={{ paddingRight: `${stackDepth * 4}px`, paddingBottom: `${stackDepth * 4}px` }}
    >
      {layers.map((offsetIdx) => (
        <div
          key={offsetIdx}
          aria-hidden="true"
          data-stack-layer={offsetIdx}
          className="absolute inset-0 rounded-xl bg-[#0c111e] pointer-events-none shadow-md"
          style={{
            right: `${stackDepth * 4}px`,
            bottom: `${stackDepth * 4}px`,
            transform: `translate(${offsetIdx * 4}px, ${offsetIdx * 4}px)`,
            border: `1.5px solid ${accentColor}66`,
            opacity: Math.max(0.45, 0.9 - offsetIdx * 0.15),
          }}
        />
      ))}
      <div className={`relative z-10 overflow-visible ${fullSize ? 'w-full h-full' : ''}`}>
        {children}
      </div>
    </div>
  );
};
