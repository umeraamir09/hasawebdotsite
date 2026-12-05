/** Hue in degrees (0 to 360), saturation and brightness from 0 to 1. */
export type Hsv = { h: number; s: number; v: number };

const HEX = /^#?([0-9a-f]{6})$/i;

/** Reads `#rrggbb` (or `rrggbb`) as HSV, or null for anything else. */
export function hexToHsv(hex: string): Hsv | null {
  const digits = HEX.exec(hex.trim())?.[1];
  if (!digits) return null;
  const value = Number.parseInt(digits, 16);
  const r = ((value >> 16) & 255) / 255;
  const g = ((value >> 8) & 255) / 255;
  const b = (value & 255) / 255;
  const max = Math.max(r, g, b);
  const delta = max - Math.min(r, g, b);
  let h = 0;
  if (delta > 0) {
    if (max === r) h = ((g - b) / delta + 6) % 6;
    else if (max === g) h = (b - r) / delta + 2;
    else h = (r - g) / delta + 4;
  }
  return { h: h * 60, s: max === 0 ? 0 : delta / max, v: max };
}

/** Writes HSV as lowercase `#rrggbb`. */
export function hsvToHex({ h, s, v }: Hsv): string {
  const channel = (n: number) => {
    const k = (n + h / 60) % 6;
    const value = v - v * s * Math.max(0, Math.min(k, 4 - k, 1));
    return Math.round(value * 255)
      .toString(16)
      .padStart(2, "0");
  };
  return `#${channel(5)}${channel(3)}${channel(1)}`;
}

/**
 * The HSV for an incoming color. A gray has no hue of its own and black has
 * no saturation either, so those keep what the picker already shows.
 */
export function hsvFrom(hex: string, current: Hsv): Hsv {
  const next = hexToHsv(hex);
  if (!next) return current;
  if (next.v === 0) return { ...current, v: 0 };
  return next.s === 0 ? { ...next, h: current.h } : next;
}
