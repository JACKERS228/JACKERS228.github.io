import React from 'react';
import { Box } from 'lucide-react';
import type { ImageRef, Object3DWrapConfig, Object3DWrapPattern } from '../../types';
import { Box3DObject } from './Box3DObject';
import { ImageRefPicker } from './MediaPicker';

interface Wrap3DEditorProps {
  worldId: string;
  variant: 'deck_box' | 'booster_pack' | 'collector_box';
  title: string;
  frontImage?: ImageRef;
  accentColor: string;
  value?: Object3DWrapConfig;
  onChange: (next: Object3DWrapConfig) => void;
  enabledInSettings: boolean;
}

export const Wrap3DEditor: React.FC<Wrap3DEditorProps> = ({
  worldId,
  variant,
  title,
  frontImage,
  accentColor,
  value,
  onChange,
  enabledInSettings,
}) => {
  const cfg: Object3DWrapConfig = value ?? {
    pattern: 'stripes',
    secondaryColor: '#0f172a',
  };

  return (
    <div className="rounded-xl bg-slate-950/70 border border-sky-500/30 p-3.5 space-y-3 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-bold text-sky-300 inline-flex items-center gap-1.5">
          <Box size={14} /> Wrap &amp; Sides
        </span>
        {!enabledInSettings && (
          <span className="text-[10px] text-slate-400">
            Enable 3D Objects in Settings &rarr; Features
          </span>
        )}
      </div>

      <div className="grid md:grid-cols-12 gap-3 items-center">
        <div className="md:col-span-7 space-y-2.5">
          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-1">
              <span className="text-[11px] text-slate-400 block">Wrap Pattern</span>
              <select
                value={cfg.pattern}
                onChange={(e) =>
                  onChange({ ...cfg, pattern: e.target.value as Object3DWrapPattern })
                }
                className="w-full px-2.5 py-1.5 rounded bg-slate-900 border border-slate-700"
              >
                <option value="solid">Gradient Solid</option>
                <option value="stripes">Diagonal Stripes</option>
                <option value="foil_grid">Foil Grid</option>
                <option value="metallic">Metallic Sheen</option>
                <option value="custom_image">Custom Texture</option>
              </select>
            </label>

            <label className="space-y-1">
              <span className="text-[11px] text-slate-400 block">Base Color</span>
              <input
                type="color"
                value={cfg.secondaryColor ?? '#0f172a'}
                onChange={(e) => onChange({ ...cfg, secondaryColor: e.target.value })}
                className="w-full h-8 rounded bg-transparent cursor-pointer"
              />
            </label>
          </div>

          {variant === 'collector_box' && (
            <label className="block space-y-1">
              <span className="text-[11px] text-slate-400 block">Side Display</span>
              <select
                value={cfg.sideDisplayMode ?? (cfg.pattern === 'custom_image' ? 'custom_image' : 'title')}
                onChange={(e) =>
                  onChange({
                    ...cfg,
                    sideDisplayMode: e.target.value as 'title' | 'custom_image',
                  })
                }
                className="w-full px-2.5 py-1.5 rounded bg-slate-900 border border-slate-700"
              >
                <option value="title">Box Title</option>
                <option value="custom_image">Custom Image</option>
              </select>
            </label>
          )}

          {(cfg.pattern === 'custom_image' || cfg.sideDisplayMode === 'custom_image') && (
            <ImageRefPicker
              worldId={worldId}
              label="Side Art"
              value={cfg.sideImage}
              onChange={(sideImage) => onChange({ ...cfg, sideImage })}
              previewName={`${title} Wrap`}
              accentColor={accentColor}
            />
          )}
        </div>

        <div className="md:col-span-5 flex flex-col items-center justify-center rounded-xl bg-slate-900/60 border border-slate-800 py-2 overflow-hidden">
          <div className="text-[9px] uppercase tracking-widest text-slate-500 mb-1">
            Preview
          </div>
          <div className="scale-[0.72] -my-8">
            <Box3DObject
              variant={variant}
              frontImage={frontImage}
              title={title}
              accentColor={accentColor}
              wrap3D={cfg}
            />
          </div>
        </div>
      </div>
    </div>
  );
};
