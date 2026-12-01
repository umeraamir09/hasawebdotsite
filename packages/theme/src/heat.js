// The four filled contribution graph levels painted from a palette's accent.
// Plain JavaScript importing only Culori, so `scripts/generate-renderer-avatar.mjs`
// writes the preset values into `themes.css` from this same code.
import { clampChroma, converter, formatHex } from "culori";

const toOklch = converter("oklch");

/**
 * Levels 1 to 4 for one mode. They keep the accent's hue and step lightness
 * away from the raised surface that level 0 uses: darker with more
 * contributions in light mode, brighter in dark mode.
 *
 * @param {{ accent: string; raised: string }} palette
 * @param {"light" | "dark"} mode
 * @returns {[string, string, string, string]}
 */
export function heatColors(palette, mode) {
  const accent = toOklch(palette.accent);
  const raised = toOklch(palette.raised);
  if (!accent || !raised) throw new TypeError("Expected hex palette colors");
  const hue = accent.h ?? 0;
  const chroma =
    accent.c < 0.02 ? accent.c : Math.min(Math.max(accent.c, 0.1), 0.18);
  const [first, last] =
    mode === "light"
      ? [
          Math.min(0.86, raised.l - 0.12),
          Math.max(0.15, Math.min(0.44, raised.l - 0.42)),
        ]
      : [
          Math.max(0.4, raised.l + 0.12),
          Math.min(0.95, Math.max(0.8, raised.l + 0.42)),
        ];
  const step = (last - first) / 3;
  return /** @type {[string, string, string, string]} */ (
    [0, 1, 2, 3].map((level) =>
      formatHex(
        clampChroma(
          { mode: "oklch", l: first + step * level, c: chroma, h: hue },
          "oklch",
        ),
      ),
    )
  );
}
