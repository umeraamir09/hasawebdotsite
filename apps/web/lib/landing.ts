import manifest from "@hasaweb/components/static/manifest.json";
import type { ComponentType } from "@hasaweb/schema";
import { appearanceCatalog } from "@hasaweb/theme";
import { generatePalette, type Palette } from "@hasaweb/theme/palette";

// Entry page content that must follow the product rather than drift from
// it: every optional component, and every approved theme, font and
// decoration, come from the registry and the appearance catalog.

export const EXAMPLE_HOST = "example.hasaweb.site";
export const EXAMPLE_URL = `https://${EXAMPLE_HOST}/`;

/** The pixel-town art in /landing/town, with each file's pixel size. */
export const sprites = {
  a_aisha: [368, 440],
  a_leo: [401, 439],
  a_maya: [370, 440],
  a_sam: [387, 440],
  b_beach: [1280, 426],
  b_meadow: [1280, 720],
  b_mountains: [1280, 720],
  b_night: [1280, 720],
  s_box: [316, 276],
  s_briefcase: [284, 256],
  s_cat: [270, 333],
  s_cloud: [311, 206],
  s_envelope: [332, 261],
  s_github: [264, 275],
  s_globe: [260, 259],
  s_house: [286, 295],
  s_key: [291, 305],
  s_laptop: [314, 274],
  s_mailbox: [215, 289],
  s_palette: [292, 286],
  s_postcard: [320, 268],
  s_resume: [250, 325],
  s_rocket: [277, 274],
  s_signpost: [209, 302],
  s_sparkles: [284, 304],
  s_star: [357, 247],
  s_tools: [321, 307],
  x_hero: [1280, 720],
  x_road: [1280, 426],
  x_street: [1280, 720],
  x_sunset: [1280, 720],
} as const satisfies Record<string, readonly [number, number]>;
export type SpriteName = keyof typeof sprites;
export const spriteUrl = (name: SpriteName) => `/landing/town/${name}.webp`;

/**
 * One block per optional component; the type makes the list exhaustive.
 * Case studies are part of Projects but get their own block, as they get
 * their own pages.
 */
export const landingComponents = {
  projects: {
    name: "projects",
    sprite: "s_box",
    color: "#ffdf5e",
    description: "your work and your part in it",
  },
  skills: {
    name: "skills",
    sprite: "s_tools",
    color: "#ff9bd2",
    description: "the tools you use, with their logos",
  },
  "work-experience": {
    name: "work history",
    sprite: "s_briefcase",
    color: "#c4f25c",
    description: "roles, places and dates",
  },
  "social-links": {
    name: "links",
    sprite: "s_globe",
    color: "#fff8e7",
    description: "every profile you have, in one row",
  },
  github: {
    name: "github graph",
    sprite: "s_github",
    color: "#8fe3c4",
    description: "your contributions, private ones only if you allow",
  },
  contact: {
    name: "contact form",
    sprite: "s_envelope",
    color: "#cdbbff",
    description: "messages reach your inbox, your email stays hidden",
  },
  resume: {
    name: "resume page",
    sprite: "s_resume",
    color: "#ffb36b",
    description: "a pdf at /resume to read or download",
  },
  text: {
    name: "your words",
    sprite: "s_postcard",
    color: "#ffe1f2",
    description: "a section for anything else",
  },
} satisfies Record<
  ComponentType,
  { name: string; sprite: SpriteName; color: string; description: string }
>;

export const caseStudiesBlock = {
  name: "case studies",
  sprite: "s_laptop",
  color: "#7fd3ff",
  description: "a page for each project you want to tell in full",
} as const;

export type PreviewMode = "light" | "dark";

export const landingThemes = appearanceCatalog.themes.map(
  ({ id, name, light, dark }) => ({ id, name, light, dark }),
);
export const landingFonts = appearanceCatalog.fonts.map(({ id, name }) => ({
  id,
  name,
}));
export const landingDecorations = appearanceCatalog.decorations.map(
  ({ id, name }) => ({ id, name }),
);

/** A palette's tokens as the preview's custom properties. */
export function paletteTokens(tokens: Palette) {
  return {
    "--pv-page": tokens.page,
    "--pv-surface": tokens.surface,
    "--pv-raised": tokens.raised,
    "--pv-text": tokens.text,
    "--pv-muted": tokens.muted,
    "--pv-accent": tokens.accent,
    "--pv-on-accent": tokens.onAccent,
    "--pv-link": tokens.link,
    "--pv-control": tokens.control,
    "--pv-border": tokens.border,
    "--pv-focus": tokens.focus,
  };
}

/** The preview's custom properties: the theme's tokens for one mode. */
export function previewTokens(themeId: string, mode: PreviewMode) {
  const theme =
    landingThemes.find((candidate) => candidate.id === themeId) ??
    landingThemes[0];
  if (!theme) throw new Error("The appearance catalog has no themes");
  return paletteTokens(theme[mode]);
}

/** The tokens a custom color generates, as the editor's palette does. */
export function customPreviewTokens(seed: string, mode: PreviewMode) {
  return paletteTokens(generatePalette(seed)[mode]);
}

/** The family the preview uses for a font, loaded by `previewFontFaces`. */
export function previewFontFamily(fontId: string) {
  const font =
    appearanceCatalog.fonts.find((candidate) => candidate.id === fontId) ??
    appearanceCatalog.fonts[0];
  if (!font) throw new Error("The appearance catalog has no fonts");
  return `"Preview ${font.family}", ${font.fallback}`;
}

/**
 * `@font-face` rules for the approved fonts, from the same content-hashed
 * platform files published portfolios use (built into /portfolio-platform).
 */
export function previewFontFaces() {
  const files = manifest as Record<string, string>;
  return appearanceCatalog.fonts
    .map((font) => {
      const path = files[font.asset.split("/").at(-1) ?? ""];
      if (!path) throw new Error(`No platform file for ${font.id}`);
      return `@font-face{font-family:"Preview ${font.family}";src:url("${path}") format("truetype");font-weight:${font.weight[0]} ${font.weight[1]};font-style:normal;font-display:swap}`;
    })
    .join("\n");
}

/** A hue (0 to 360) as the opaque hex seed the custom-color picker saves. */
export function hueSeed(hue: number) {
  // HSL at a fixed saturation and lightness; the palette generator then
  // sets each token's lightness and chroma for contrast.
  const s = 0.72;
  const l = 0.56;
  const a = s * Math.min(l, 1 - l);
  const channel = (n: number) => {
    const k = (n + hue / 30) % 12;
    const value = l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(255 * value)
      .toString(16)
      .padStart(2, "0");
  };
  return `#${channel(0)}${channel(8)}${channel(4)}`;
}
