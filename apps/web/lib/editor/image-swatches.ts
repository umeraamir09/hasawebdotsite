"use client";

import { imageSwatches } from "@hasaweb/theme/palette";
import { useEffect, useState } from "react";

// The longest side an image is scaled to before its pixels are read. 64 px
// keeps the read under 16 KiB while large areas of color survive.
const SAMPLE_SIZE = 64;

/**
 * The main colors of a same-origin image, or none until it loads. A failed
 * load also gives none.
 */
export function useImageSwatches(url: string, count = 4): string[] {
  const [result, setResult] = useState<{ url: string; colors: string[] }>();
  useEffect(() => {
    let live = true;
    const image = new Image();
    image.decoding = "async";
    image.onload = () => {
      const scale = Math.min(
        1,
        SAMPLE_SIZE / Math.max(image.naturalWidth, image.naturalHeight, 1),
      );
      const width = Math.max(1, Math.round(image.naturalWidth * scale));
      const height = Math.max(1, Math.round(image.naturalHeight * scale));
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext("2d", { willReadFrequently: true });
      if (!context || !live) return;
      context.drawImage(image, 0, 0, width, height);
      const pixels = context.getImageData(0, 0, width, height).data;
      setResult({ url, colors: imageSwatches(pixels, count) });
    };
    image.src = url;
    return () => {
      live = false;
      image.onload = null;
    };
  }, [url, count]);
  return result?.url === url ? result.colors : [];
}
