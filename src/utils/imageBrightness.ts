import { useEffect, useState } from 'react';

export type ImageBrightness = 'light' | 'medium' | 'dark';

const brightnessCache = new Map<string, ImageBrightness>();

/**
 * Estimates perceived luminance (0..255) for an image URL via a 16x16 offscreen canvas,
 * falling back gracefully to 'medium' if the environment lacks canvas support or CORS blocks pixels.
 */
export function useImageBrightness(url: string | null | undefined): ImageBrightness {
  const [brightness, setBrightness] = useState<ImageBrightness>(() =>
    url && brightnessCache.has(url) ? brightnessCache.get(url)! : 'medium'
  );

  useEffect(() => {
    if (!url) {
      setBrightness('dark');
      return;
    }
    const cached = brightnessCache.get(url);
    if (cached) {
      setBrightness(cached);
      return;
    }
    if (typeof Image === 'undefined' || typeof document === 'undefined') {
      return;
    }

    let cancelled = false;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (cancelled) return;
      try {
        const canvas = document.createElement('canvas');
        canvas.width = 16;
        canvas.height = 16;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, 16, 16);
        const data = ctx.getImageData(0, 0, 16, 16).data;
        let lumSum = 0;
        let count = 0;
        for (let i = 0; i < data.length; i += 4) {
          const alpha = data[i + 3];
          if (alpha < 20) continue;
          lumSum += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
          count += 1;
        }
        const avg = count > 0 ? lumSum / count : 110;
        const result: ImageBrightness = avg >= 150 ? 'light' : avg <= 85 ? 'dark' : 'medium';
        brightnessCache.set(url, result);
        if (!cancelled) setBrightness(result);
      } catch {
        // Cross-origin tainted canvas -> keep 'medium' contrast scrim
      }
    };
    img.src = url;

    return () => {
      cancelled = true;
    };
  }, [url]);

  return brightness;
}
