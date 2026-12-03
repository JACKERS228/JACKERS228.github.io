import React, { useRef, useState } from 'react';
import { Image as ImageIcon, Link as LinkIcon, Search, SlidersHorizontal, Trash2, Upload } from 'lucide-react';
import { saveImageFile } from '../../db/imageStore';
import type { IconRef, ImageRef } from '../../types';
import { ImageDisplayEditor } from './ImageDisplayEditor';
import { ArtworkDisplay, CURATED_LUCIDE_ICONS, IconDisplay } from './MediaDisplay';

interface ImageRefPickerProps {
  worldId: string;
  value?: ImageRef;
  onChange: (next: ImageRef | undefined) => void;
  label?: string;
  previewName?: string;
  accentColor?: string;
}

export const ImageRefPicker: React.FC<ImageRefPickerProps> = ({
  worldId,
  value,
  onChange,
  label = 'Artwork',
  previewName = 'Preview',
  accentColor = '#38bdf8',
}) => {
  const fileRef = useRef<HTMLInputElement>(null);
  const [urlInput, setUrlInput] = useState(value?.kind === 'url' ? value.value : '');
  const [showUrlBox, setShowUrlBox] = useState(value?.kind === 'url');
  const [uploading, setUploading] = useState(false);
  const [adjustOpen, setAdjustOpen] = useState(false);

  const handleFile = async (file?: File) => {
    if (!file) return;
    setUploading(true);
    try {
      const ref = await saveImageFile(worldId, file);
      onChange(ref);
      setShowUrlBox(false);
    } finally {
      setUploading(false);
    }
  };

  const applyUrl = () => {
    const trimmed = urlInput.trim();
    if (!trimmed) {
      onChange(undefined);
      return;
    }
    onChange({ kind: 'url', value: trimmed });
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-slate-300">{label}</span>
        {value && (
          <button
            type="button"
            onClick={() => {
              onChange(undefined);
              setUrlInput('');
            }}
            className="text-xs text-rose-400 hover:text-rose-300 inline-flex items-center gap-1"
          >
            <Trash2 size={12} /> Clear
          </button>
        )}
      </div>

      <div className="flex items-center gap-3">
        <div className="w-16 h-16 rounded-lg overflow-hidden border border-slate-700 shrink-0 bg-slate-900">
          <ArtworkDisplay image={value} name={previewName} accentColor={accentColor} />
        </div>

        <div className="flex-1 flex flex-wrap gap-2">
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => void handleFile(e.target.files?.[0])}
          />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            disabled={uploading}
            className="px-2.5 py-1.5 rounded-md bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs text-slate-200 inline-flex items-center gap-1.5"
          >
            <Upload size={13} /> {uploading ? 'Saving...' : 'Upload Image'}
          </button>

          <button
            type="button"
            onClick={() => setShowUrlBox((s) => !s)}
            className={`px-2.5 py-1.5 rounded-md border text-xs inline-flex items-center gap-1.5 ${
              showUrlBox
                ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                : 'bg-slate-800 hover:bg-slate-700 border-slate-600 text-slate-200'
            }`}
          >
            <LinkIcon size={13} /> Image URL
          </button>

          {value && (
            <button
              type="button"
              onClick={() => setAdjustOpen(true)}
              className="px-2.5 py-1.5 rounded-md bg-purple-600/25 hover:bg-purple-600/35 border border-purple-500/40 text-xs text-purple-200 inline-flex items-center gap-1.5"
            >
              <SlidersHorizontal size={13} /> Adjust Framing &amp; Previews
            </button>
          )}
        </div>
      </div>

      {adjustOpen && value && (
        <ImageDisplayEditor
          image={value}
          previewName={previewName}
          accentColor={accentColor}
          onSave={(next) => onChange(next)}
          onClose={() => setAdjustOpen(false)}
        />
      )}

      {showUrlBox && (
        <div className="flex gap-2">
          <input
            type="url"
            placeholder="https://example.com/art.png"
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && applyUrl()}
            className="flex-1 px-2.5 py-1.5 rounded-md bg-slate-950 border border-slate-700 text-xs text-slate-100 focus:outline-none focus:border-sky-400"
          />
          <button
            type="button"
            onClick={applyUrl}
            className="px-3 py-1.5 rounded-md bg-sky-600 hover:bg-sky-500 text-xs font-medium text-white"
          >
            Apply
          </button>
        </div>
      )}
    </div>
  );
};

interface IconRefPickerProps {
  worldId: string;
  value?: IconRef;
  onChange: (next: IconRef) => void;
  color?: string;
  label?: string;
}

export const IconRefPicker: React.FC<IconRefPickerProps> = ({
  worldId,
  value,
  onChange,
  color = '#fbbf24',
  label = 'Icon (Lucide / URL / Upload)',
}) => {
  const fileRef = useRef<HTMLInputElement>(null);
  const [mode, setMode] = useState<'lucide' | 'url' | 'upload'>(
    value?.kind === 'url' ? 'url' : value?.kind === 'blob' ? 'upload' : 'lucide'
  );
  const [search, setSearch] = useState('');
  const [urlInput, setUrlInput] = useState(value?.kind === 'url' ? value.value : '');
  const [openPicker, setOpenPicker] = useState(false);

  const filteredIcons = CURATED_LUCIDE_ICONS.filter((name) =>
    name.toLowerCase().includes(search.toLowerCase())
  );

  const handleUpload = async (file?: File) => {
    if (!file) return;
    const ref = await saveImageFile(worldId, file);
    onChange({ kind: 'blob', value: ref.value });
  };

  return (
    <div className="space-y-1.5">
      {label && <span className="text-xs font-medium text-slate-300 block">{label}</span>}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => setOpenPicker((o) => !o)}
          className="px-2.5 py-1.5 rounded-md bg-slate-900 border border-slate-700 hover:border-slate-500 inline-flex items-center gap-2 text-xs text-slate-200"
        >
          <IconDisplay icon={value} size={16} color={color} />
          <span className="truncate max-w-[120px]">
            {value?.kind === 'lucide' ? value.value : value?.kind === 'url' ? 'Custom URL' : value?.kind === 'blob' ? 'Uploaded Icon' : 'Choose Icon'}
          </span>
        </button>

        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => void handleUpload(e.target.files?.[0])}
        />
      </div>

      {openPicker && (
        <div className="p-3 rounded-lg bg-slate-950 border border-slate-700 space-y-2.5 shadow-xl z-20">
          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={() => setMode('lucide')}
              className={`px-2 py-1 rounded text-xs ${mode === 'lucide' ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40' : 'bg-slate-900 text-slate-400'}`}
            >
              Lucide Icons
            </button>
            <button
              type="button"
              onClick={() => setMode('url')}
              className={`px-2 py-1 rounded text-xs inline-flex items-center gap-1 ${mode === 'url' ? 'bg-sky-500/20 text-sky-300 border border-sky-500/40' : 'bg-slate-900 text-slate-400'}`}
            >
              <LinkIcon size={11} /> Image URL
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('upload');
                fileRef.current?.click();
              }}
              className={`px-2 py-1 rounded text-xs inline-flex items-center gap-1 ${mode === 'upload' ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40' : 'bg-slate-900 text-slate-400'}`}
            >
              <ImageIcon size={11} /> Upload
            </button>
          </div>

          {mode === 'lucide' && (
            <>
              <div className="relative">
                <Search size={12} className="absolute left-2.5 top-2 text-slate-400" />
                <input
                  type="text"
                  placeholder="Filter icons..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full pl-7 pr-2 py-1 rounded bg-slate-900 border border-slate-700 text-xs text-slate-100"
                />
              </div>
              <div className="grid grid-cols-8 gap-1.5 max-h-36 overflow-y-auto pr-1">
                {filteredIcons.map((name) => {
                  const selected = value?.kind === 'lucide' && value.value === name;
                  return (
                    <button
                      key={name}
                      type="button"
                      title={name}
                      onClick={() => {
                        onChange({ kind: 'lucide', value: name });
                        setOpenPicker(false);
                      }}
                      className={`p-1.5 rounded flex items-center justify-center border ${
                        selected
                          ? 'bg-amber-500/20 border-amber-400'
                          : 'bg-slate-900 border-slate-800 hover:border-slate-600'
                      }`}
                    >
                      <IconDisplay icon={{ kind: 'lucide', value: name }} size={16} color={color} />
                    </button>
                  );
                })}
              </div>
            </>
          )}

          {mode === 'url' && (
            <div className="flex gap-2">
              <input
                type="url"
                placeholder="https://example.com/icon.png"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                className="flex-1 px-2 py-1 rounded bg-slate-900 border border-slate-700 text-xs text-slate-100"
              />
              <button
                type="button"
                onClick={() => {
                  if (urlInput.trim()) {
                    onChange({ kind: 'url', value: urlInput.trim() });
                    setOpenPicker(false);
                  }
                }}
                className="px-2.5 py-1 rounded bg-sky-600 hover:bg-sky-500 text-xs text-white"
              >
                Use
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
