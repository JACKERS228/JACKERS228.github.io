import React, { useRef, useState } from 'react';
import { Move, RotateCcw, SlidersHorizontal, X } from 'lucide-react';
import { DEFAULT_IMAGE_DISPLAY, type ImageDisplayConfig, type ImageRef } from '../../types';
import { ArtworkDisplay } from './MediaDisplay';

interface ImageDisplayEditorProps {
  image: ImageRef;
  previewName: string;
  accentColor?: string;
  onSave: (next: ImageRef) => void;
  onClose: () => void;
}

export const ImageDisplayEditor: React.FC<ImageDisplayEditorProps> = ({
  image,
  previewName,
  accentColor = '#38bdf8',
  onSave,
  onClose,
}) => {
  const [display, setDisplay] = useState<ImageDisplayConfig>(() => ({
    ...DEFAULT_IMAGE_DISPLAY,
    ...(image.display ?? {}),
  }));
  const draggingRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(null);

  const previewRef: ImageRef = { ...image, display };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    draggingRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: display.posX,
      origY: display.posY,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    const dx = (e.clientX - draggingRef.current.startX) * -0.35;
    const dy = (e.clientY - draggingRef.current.startY) * -0.35;
    setDisplay((prev) => ({
      ...prev,
      posX: Math.max(0, Math.min(100, Math.round(draggingRef.current!.origX + dx))),
      posY: Math.max(0, Math.min(100, Math.round(draggingRef.current!.origY + dy))),
    }));
  };

  const handlePointerUp = () => {
    draggingRef.current = null;
  };

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-50">
      <div className="w-full max-w-4xl max-h-[92vh] overflow-y-auto rounded-2xl bg-[#131826] border border-slate-700 p-5 space-y-5 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div>
            <h3 className="text-base font-bold text-slate-100 flex items-center gap-2">
              <SlidersHorizontal size={17} className="text-sky-400" /> Adjust Image Framing &amp; Multi-Context Previews
            </h3>
            <p className="text-xs text-slate-400">
              Drag the preview or tune sliders — updates how &ldquo;{previewName}&rdquo; fits everywhere in your universe.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300"
          >
            <X size={16} />
          </button>
        </div>

        <div className="grid lg:grid-cols-12 gap-5 items-start">
          {/* Left: Interactive Canvas & Controls */}
          <div className="lg:col-span-5 space-y-4">
            <div
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              className="w-full h-60 rounded-xl overflow-hidden border-2 border-sky-500/50 bg-slate-950 relative cursor-grab active:cursor-grabbing select-none"
            >
              <ArtworkDisplay image={previewRef} name={previewName} accentColor={accentColor} />
              <div className="absolute bottom-2 right-2 px-2 py-1 rounded bg-black/75 text-[10px] text-slate-200 inline-flex items-center gap-1 pointer-events-none">
                <Move size={11} /> Drag to Pan ({display.posX}%, {display.posY}%)
              </div>
            </div>

            <div className="space-y-3 bg-slate-950/70 p-3.5 rounded-xl border border-slate-800 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-300 font-semibold">Fit Mode</span>
                <div className="flex gap-1.5">
                  {(['cover', 'contain'] as const).map((fit) => (
                    <button
                      key={fit}
                      type="button"
                      onClick={() => setDisplay((d) => ({ ...d, fit }))}
                      className={`px-3 py-1 rounded capitalize border ${
                        display.fit === fit
                          ? 'bg-sky-600 border-sky-400 text-white font-semibold'
                          : 'bg-slate-900 border-slate-700 text-slate-400'
                      }`}
                    >
                      {fit}
                    </button>
                  ))}
                </div>
              </div>

              <label className="block space-y-1">
                <div className="flex justify-between text-slate-300">
                  <span>Horizontal Focus (X)</span>
                  <span className="text-sky-300 font-mono">{display.posX}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={display.posX}
                  onChange={(e) => setDisplay((d) => ({ ...d, posX: Number(e.target.value) }))}
                  className="w-full accent-sky-400"
                />
              </label>

              <label className="block space-y-1">
                <div className="flex justify-between text-slate-300">
                  <span>Vertical Focus (Y)</span>
                  <span className="text-sky-300 font-mono">{display.posY}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={display.posY}
                  onChange={(e) => setDisplay((d) => ({ ...d, posY: Number(e.target.value) }))}
                  className="w-full accent-sky-400"
                />
              </label>

              <label className="block space-y-1">
                <div className="flex justify-between text-slate-300">
                  <span>Zoom</span>
                  <span className="text-sky-300 font-mono">{display.zoom.toFixed(2)}x</span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={2.5}
                  step={0.05}
                  value={display.zoom}
                  onChange={(e) => setDisplay((d) => ({ ...d, zoom: Number(e.target.value) }))}
                  className="w-full accent-amber-400"
                />
              </label>

              <label className="block space-y-1">
                <div className="flex justify-between text-slate-300">
                  <span>Rotation</span>
                  <span className="text-sky-300 font-mono">{display.rotation ?? 0}°</span>
                </div>
                <input
                  type="range"
                  min={-45}
                  max={45}
                  step={1}
                  value={display.rotation ?? 0}
                  onChange={(e) => setDisplay((d) => ({ ...d, rotation: Number(e.target.value) }))}
                  className="w-full accent-purple-400"
                />
              </label>

              <button
                type="button"
                onClick={() => setDisplay({ ...DEFAULT_IMAGE_DISPLAY })}
                className="w-full py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 inline-flex items-center justify-center gap-1.5"
              >
                <RotateCcw size={12} /> Reset Framing
              </button>
            </div>
          </div>

          {/* Right: 5 Live Context Previews */}
          <div className="lg:col-span-7 space-y-3">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Live Appearance Across Every View
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              {/* 1. Trading Card Art Frame */}
              <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800 space-y-2">
                <div className="text-[11px] font-semibold text-amber-300">1. Trading Card Art Frame</div>
                <div className="w-48 rounded-lg bg-[#141a29] border-2 p-2 mx-auto" style={{ borderColor: accentColor }}>
                  <div className="text-[10px] font-bold text-slate-200 truncate mb-1">{previewName}</div>
                  <div className="h-28 rounded overflow-hidden border border-white/10">
                    <ArtworkDisplay image={previewRef} name={previewName} accentColor={accentColor} />
                  </div>
                </div>
              </div>

              {/* 2. Battle Arena Unit Tile */}
              <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800 space-y-2">
                <div className="text-[11px] font-semibold text-sky-300">2. Battle Arena Unit Tile</div>
                <div className="w-40 rounded-xl bg-[#141a29] border-2 p-2 mx-auto" style={{ borderColor: accentColor }}>
                  <div className="text-[10px] font-bold text-slate-200 truncate mb-1">{previewName}</div>
                  <div className="h-16 rounded-lg overflow-hidden border border-slate-800">
                    <ArtworkDisplay image={previewRef} name={previewName} accentColor={accentColor} />
                  </div>
                </div>
              </div>

              {/* 3. Ecosystem Portrait & Family Tree */}
              <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800 space-y-2">
                <div className="text-[11px] font-semibold text-emerald-300">3. Ecosystem Portrait &amp; Lineage Node</div>
                <div className="w-24 h-24 rounded-xl overflow-hidden border-2 border-emerald-500/60 mx-auto">
                  <ArtworkDisplay image={previewRef} name={previewName} accentColor={accentColor} />
                </div>
              </div>

              {/* 4. Tombstone Medallion */}
              <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800 space-y-2">
                <div className="text-[11px] font-semibold text-rose-300">4. Memorial Tombstone Medallion</div>
                <div className="w-20 h-20 rounded-full overflow-hidden border-2 border-slate-500 grayscale mx-auto">
                  <ArtworkDisplay image={previewRef} name={previewName} accentColor="#94a3b8" />
                </div>
              </div>

              {/* 5. Booster Pack / Deck Box Cover */}
              <div className="sm:col-span-2 p-3 rounded-xl bg-slate-950/70 border border-slate-800 flex items-center justify-between gap-4">
                <div>
                  <div className="text-[11px] font-semibold text-purple-300">5. Booster Pack / Deck Box Cover</div>
                  <div className="text-[10px] text-slate-400 mt-0.5">
                    Vertical tall crop used on Booster Packs, Binders, and Deck Boxes.
                  </div>
                </div>
                <div className="w-24 h-36 rounded-xl overflow-hidden border-2 shrink-0" style={{ borderColor: accentColor }}>
                  <ArtworkDisplay image={previewRef} name={previewName} accentColor={accentColor} />
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="flex justify-end gap-2 border-t border-slate-800 pt-3">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-300"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              onSave(previewRef);
              onClose();
            }}
            className="px-5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-xs font-bold text-white"
          >
            Save Framing
          </button>
        </div>
      </div>
    </div>
  );
};
