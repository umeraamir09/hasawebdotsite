import type { DraftDoc } from "@hasaweb/schema";
import {
  clampChroma,
  converter,
  differenceEuclidean,
  formatHex,
  wcagContrast,
} from "culori";
import catalog from "../catalog.json";
import { heatColors } from "./heat.js";

export { heatColors };

export type Palette = (typeof catalog.themes)[number]["light"];
export type PaletteToken = keyof Palette;
export type PaletteMode = "light" | "dark";
export type GeneratedPalette = {
  seed: string;
  /** The mode whose page is the seed itself. */
  base: PaletteMode;
  light: Palette;
  dark: Palette;
};
export type PaletteSelection = Pick<
  DraftDoc["appearance"],
  "themeId" | "customColor"
>;
export type ResolvedPalette =
  | (GeneratedPalette & { source: "custom"; themeId: string })
  | { source: "preset"; themeId: string; light: Palette; dark: Palette };

const toOklch = converter("oklch");
type Tone = { l: number; c: number; h: number };

function hex({ l, c, h }: Tone): string {
  return formatHex(
    clampChroma(
      { mode: "oklch", l: Math.max(0, Math.min(1, l)), c, h },
      "oklch",
    ),
  );
}
function tone(color: string): Tone {
  const value = toOklch(color);
  if (!value) throw new TypeError("Choose an opaque six-digit hex color");
  return { l: value.l, c: value.c < 0.00001 ? 0 : value.c, h: value.h ?? 0 };
}

/**
 * The mode a color belongs to as a page: light when black text reads better
 * on it than white text.
 */
export function seedMode(seed: string): PaletteMode {
  return wcagContrast(seed, "#000000") >= wcagContrast(seed, "#ffffff")
    ? "light"
    : "dark";
}

// Shadows lean toward violet and highlights toward amber, as a painter
// shifts hue with light. `amount` runs from -1 (darkest) to 1 (lightest).
function shiftHue(hue: number, amount: number): number {
  const target = amount < 0 ? 290 : 85;
  const delta = ((target - hue + 540) % 360) - 180;
  const step =
    Math.sign(delta || -1) * Math.min(Math.abs(delta), 18 * Math.abs(amount));
  return (hue + step + 360) % 360;
}

// The first tone at or beyond `start` that meets `minimum` against every
// background, stepping lightness in `direction`. Black and white end the
// search, so the darkest or lightest tone is the fallback.
function readable(
  start: Tone,
  backgrounds: string[],
  minimum: number,
  direction: 1 | -1,
): string {
  for (let step = 0; step <= 200; step++) {
    const l = start.l + (direction * step) / 200;
    const value = hex({ ...start, l });
    if (backgrounds.every((bg) => wcagContrast(value, bg) >= minimum))
      return value;
    if (l <= 0 || l >= 1) break;
  }
  return direction > 0 ? "#ffffff" : "#000000";
}

// A surface beside the page: the first lightness offset that gives a color
// not yet taken and keeps body text at least as readable as on the page (or
// at 7:1). Preferred offsets come first; the rest grow in both directions.
function beside(
  page: Tone,
  preferred: number,
  ink: string,
  taken: string[],
): string {
  const floor = Math.min(7, wcagContrast(hex(page), ink));
  const sign = Math.sign(preferred);
  const sizes = [Math.abs(preferred), 0.05, 0.07, 0.09, 0.12, 0.16];
  const offsets = [
    ...sizes.map((size) => sign * size),
    ...sizes.map((size) => -sign * size),
  ];
  for (const offset of offsets) {
    const value = hex({ ...page, l: page.l + offset, c: page.c * 0.9 });
    if (!taken.includes(value) && wcagContrast(value, ink) >= floor)
      return value;
  }
  throw new Error("No distinct surface beside the page");
}

// Hover and pressed fills: moved `offset` away from the page, or toward it
// when the fill is already black or white, keeping the label readable.
function state(fill: Tone, offset: number, label: string, taken: string[]) {
  for (const shift of [offset, -offset, offset * 1.6, -offset * 1.6]) {
    const value = hex({ ...fill, l: fill.l + shift });
    if (!taken.includes(value) && wcagContrast(value, label) >= 4.5)
      return value;
  }
  return hex(fill);
}

// One mode of a palette whose page is `page`. `highlight` is the tone links
// and buttons start from; contrast search moves it only as far as needed.
function modePalette(
  mode: PaletteMode,
  pageHex: string,
  hue: number,
  chroma: number,
  highlight: Tone,
): Palette {
  const dark = mode === "dark";
  const toward: 1 | -1 = dark ? 1 : -1;
  const extreme = dark ? "#ffffff" : "#000000";
  const page = tone(pageHex);
  const surface = beside(page, toward * 0.035, extreme, [pageHex]);
  const raised = beside(page, dark ? 0.07 : 0.025, extreme, [pageHex, surface]);
  const backgrounds = [pageHex, surface, raised];
  const inkHue = chroma ? shiftHue(hue, dark ? 0.7 : -0.7) : 0;
  const text = readable(
    { l: dark ? 0.96 : 0.2, c: Math.min(chroma * 0.35, 0.05), h: inkHue },
    backgrounds,
    7,
    toward,
  );
  const link = readable(highlight, backgrounds, 4.5, toward);
  const linkTone = tone(link);
  const hover = state(linkTone, toward * 0.06, pageHex, [link]);
  const pressed = state(linkTone, toward * 0.12, pageHex, [link, hover]);
  return {
    page: pageHex,
    surface,
    raised,
    text,
    muted: readable(
      { l: dark ? 0.78 : 0.42, c: Math.min(chroma * 0.4, 0.07), h: inkHue },
      backgrounds,
      4.5,
      toward,
    ),
    accent: link,
    onAccent: pageHex,
    link,
    control: readable(
      { l: dark ? 0.62 : 0.55, c: Math.min(chroma * 0.4, 0.07), h: inkHue },
      backgrounds,
      3,
      toward,
    ),
    border: hex({
      l: page.l + toward * (dark ? 0.14 : 0.11),
      c: Math.min(page.c, 0.08),
      h: page.h,
    }),
    hover,
    pressed,
    focus: readable(
      { ...highlight, c: Math.max(highlight.c, chroma ? 0.12 : 0) },
      backgrounds,
      3,
      toward,
    ),
    error: readable(
      { l: dark ? 0.76 : 0.48, c: 0.17, h: 27 },
      backgrounds,
      4.5,
      toward,
    ),
  };
}

/**
 * Builds both modes from one color. The seed is the page of the mode it
 * belongs to (`base`); every other token is derived to keep text, links,
 * buttons and focus rings readable on it. In the other mode the seed becomes
 * the highlight on a deep or pale page of the same hue.
 */
export function generatePalette(seed: string): GeneratedPalette {
  if (
    typeof seed !== "string" ||
    seed.length !== 7 ||
    !/^#[\da-f]{6}$/i.test(seed)
  )
    throw new TypeError("Choose an opaque six-digit hex color");
  const color = seed.toLowerCase();
  const { l, c: chroma, h: hue } = tone(color);
  const base = seedMode(color);
  const vivid = Math.max(Math.min(chroma * 1.15, 0.2), chroma);
  const own = modePalette(base, color, hue, chroma, {
    l: base === "light" ? Math.min(l, 0.46) : Math.max(l, 0.82),
    c: vivid,
    h: chroma ? shiftHue(hue, base === "light" ? -1 : 1) : 0,
  });
  const otherPage =
    base === "light"
      ? hex({ l: 0.2, c: Math.min(chroma * 0.3, 0.04), h: shiftHue(hue, -1) })
      : hex({
          l: 0.975,
          c: Math.min(chroma * 0.2, 0.022),
          h: shiftHue(hue, 1),
        });
  const other = modePalette(
    base === "light" ? "dark" : "light",
    otherPage,
    hue,
    chroma,
    {
      l,
      c: chroma,
      h: hue,
    },
  );
  return {
    seed: color,
    base,
    light: base === "light" ? own : other,
    dark: base === "dark" ? own : other,
  };
}

const oklabDistance = differenceEuclidean("oklab");

/**
 * Up to `count` distinct colors from RGBA pixels, such as an image drawn to
 * a small canvas: the most common colors first, with saturated colors
 * weighted up so a bright detail can beat a large dull area. Pixels under
 * half opacity are skipped.
 */
export function imageSwatches(pixels: ArrayLike<number>, count = 5): string[] {
  const buckets = new Map<number, [number, number, number, number]>();
  for (let index = 0; index + 3 < pixels.length; index += 4) {
    if ((pixels[index + 3] ?? 0) < 128) continue;
    const r = pixels[index] ?? 0;
    const g = pixels[index + 1] ?? 0;
    const b = pixels[index + 2] ?? 0;
    const key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
    const bucket = buckets.get(key) ?? [0, 0, 0, 0];
    bucket[0] += 1;
    bucket[1] += r;
    bucket[2] += g;
    bucket[3] += b;
    buckets.set(key, bucket);
  }
  const candidates = [...buckets.values()].map(([n, r, g, b]) => {
    const color = formatHex({
      mode: "rgb",
      r: r / n / 255,
      g: g / n / 255,
      b: b / n / 255,
    });
    return { color, score: n * (1 + 6 * tone(color).c) };
  });
  candidates.sort((a, b) => b.score - a.score || (a.color < b.color ? -1 : 1));
  const picked: string[] = [];
  for (const { color } of candidates) {
    if (picked.length >= count) break;
    if (picked.every((other) => oklabDistance(color, other) >= 0.09))
      picked.push(color);
  }
  return picked;
}

export function resolvePalette({
  themeId,
  customColor,
}: PaletteSelection): ResolvedPalette {
  const theme = catalog.themes.find((entry) => entry.id === themeId);
  if (!theme) throw new TypeError("Choose an approved preset theme");
  if (customColor !== undefined)
    return {
      source: "custom",
      themeId,
      ...generatePalette(customColor),
    };
  return {
    source: "preset",
    themeId,
    light: { ...theme.light },
    dark: { ...theme.dark },
  };
}

// The portfolio custom properties and the palette token behind each. The
// generated `themes.css` sets these for presets; a custom palette sets the
// `--pf-custom-{mode}-*` values that its rules read.
export const PORTFOLIO_TOKENS = {
  page: "page",
  surface: "surface",
  raised: "raised",
  ink: "text",
  muted: "muted",
  border: "border",
  control: "control",
  accent: "accent",
  link: "link",
  focus: "focus",
} as const satisfies Record<string, PaletteToken>;

/**
 * The custom properties a custom color sets on the document element, in a
 * fixed order: the portfolio tokens, then the four theme graph levels, for
 * light and then dark. The preview sets them through the CSSOM; publication
 * retains them as a stylesheet from `customPaletteCss`.
 */
export function customPaletteProperties(seed: string): [string, string][] {
  const palette = generatePalette(seed);
  return (["light", "dark"] as const).flatMap((mode): [string, string][] => [
    ...Object.entries(PORTFOLIO_TOKENS).map(
      ([name, token]): [string, string] => [
        `--pf-custom-${mode}-${name}`,
        palette[mode][token],
      ],
    ),
    ...heatColors(palette[mode], mode).map((value, index): [string, string] => [
      `--pf-custom-${mode}-heat-${index + 1}`,
      value,
    ]),
  ]);
}

/** The retained stylesheet that delivers a custom palette to a published page. */
export function customPaletteCss(seed: string): string {
  return `:root{${customPaletteProperties(seed)
    .map(([name, value]) => `${name}:${value};`)
    .join("")}}\n`;
}
