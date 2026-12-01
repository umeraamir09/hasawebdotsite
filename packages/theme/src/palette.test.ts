import { converter, formatHex, wcagContrast } from "culori";
import { describe, expect, it } from "vitest";
import { appearanceCatalog as catalog } from "./index";
import {
  customPaletteCss,
  customPaletteProperties,
  generatePalette,
  heatColors,
  imageSwatches,
  type Palette,
  PORTFOLIO_TOKENS,
  resolvePalette,
  seedMode,
} from "./palette";

function luminance(hex: string) {
  const channel = (offset: number) => {
    const value = Number.parseInt(hex.slice(offset, offset + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  return channel(1) * 0.2126 + channel(3) * 0.7152 + channel(5) * 0.0722;
}

function contrast(a: string, b: string) {
  const first = luminance(a);
  const second = luminance(b);
  return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
}

function checkPalette(palette: Palette, seed: string) {
  expect(Object.keys(palette).sort()).toEqual(
    Object.keys(catalog.themes[0]?.light ?? {}).sort(),
  );
  for (const value of Object.values(palette))
    expect(value).toMatch(/^#[0-9a-f]{6}$/);
  for (const background of ["page", "surface", "raised"] as const) {
    for (const foreground of ["text", "muted", "link", "error"] as const)
      expect(
        contrast(palette[foreground], palette[background]),
        `${seed} ${foreground}/${background}`,
      ).toBeGreaterThanOrEqual(4.5);
    for (const foreground of ["control", "focus"] as const)
      expect(
        contrast(palette[foreground], palette[background]),
        `${seed} ${foreground}/${background}`,
      ).toBeGreaterThanOrEqual(3);
  }
  for (const background of ["accent", "hover", "pressed"] as const)
    expect(
      contrast(palette.onAccent, palette[background]),
      `${seed} onAccent/${background}`,
    ).toBeGreaterThanOrEqual(4.5);
}

describe("coordinated custom palettes", () => {
  it("meets the declared contrast pairs across an sRGB cube and hue/lightness/chroma sweep", () => {
    const seeds = new Set([
      "#000000",
      "#ffffff",
      "#ff0000",
      "#00ff00",
      "#0000ff",
      "#ffff00",
      "#00ffff",
      "#ff00ff",
      "#010101",
      "#fefefe",
      "#808080",
      "#bdeb70",
    ]);
    const levels = Array.from({ length: 17 }, (_, index) =>
      Math.min(255, index * 16),
    );
    for (const red of levels)
      for (const green of levels)
        for (const blue of levels)
          seeds.add(
            `#${[red, green, blue].map((value) => value.toString(16).padStart(2, "0")).join("")}`,
          );
    for (let hue = 0; hue < 360; hue += 5)
      for (const l of [0.2, 0.5, 0.8])
        for (const c of [0.02, 0.15, 0.3])
          seeds.add(formatHex({ mode: "oklch", l, c, h: hue }));
    for (const seed of seeds) {
      const result = generatePalette(seed);
      checkPalette(result.light, `${seed} light`);
      checkPalette(result.dark, `${seed} dark`);
      expect(result[result.base].page, seed).toBe(seed);
      for (const mode of ["light", "dark"] as const) {
        const palette = result[mode];
        expect(
          new Set([palette.page, palette.surface, palette.raised]).size,
          `${seed} ${mode} surfaces`,
        ).toBe(3);
      }
    }
  }, 60_000);

  it.each(["#000000", "#ffffff", "#808080", "#ff0000", "#0000ff", "#00ff00"])(
    "keeps every surface distinct and interaction states readable for %s",
    (seed) => {
      const result = generatePalette(seed);
      for (const mode of ["light", "dark"] as const) {
        const palette = result[mode];
        expect(
          new Set([palette.page, palette.surface, palette.raised]).size,
        ).toBe(3);
        expect(
          new Set([palette.accent, palette.hover, palette.pressed]).size,
        ).toBe(3);
        expect(luminance(result.light.page)).toBeGreaterThan(
          luminance(result.dark.page),
        );
      }
    },
  );

  it("normalizes seed case and returns deterministic independent values", () => {
    const first = generatePalette("#12aBcD");
    expect(first).toEqual(generatePalette("#12ABCD"));
    expect(first.seed).toBe("#12abcd");
    first.light.page = "#000000";
    expect(generatePalette("#12abcd").light.page).not.toBe("#000000");
  });

  it("keeps links and buttons in the seed's hue family and greys neutral", () => {
    const oklch = converter("oklch");
    for (const seed of ["#bc3232", "#329c58", "#3265bc", "#ffff00"]) {
      const hue = oklch(seed)?.h ?? 0;
      for (const palette of [
        generatePalette(seed).light,
        generatePalette(seed).dark,
      ]) {
        const accentHue = oklch(palette.accent)?.h ?? 0;
        const difference = Math.abs(accentHue - hue);
        expect(Math.min(difference, 360 - difference)).toBeLessThan(25);
      }
    }
    for (const mode of ["light", "dark"] as const)
      for (const token of [
        "page",
        "surface",
        "raised",
        "text",
        "accent",
        "link",
      ] as const) {
        const value = generatePalette("#808080")[mode][token];
        expect(value.slice(1, 3)).toBe(value.slice(3, 5));
        expect(value.slice(3, 5)).toBe(value.slice(5, 7));
      }
  });

  it("uses the seed as the page of its own mode and the highlight of the other", () => {
    const yellow = generatePalette("#FFFF00");
    expect(yellow.base).toBe("light");
    expect(yellow.light.page).toBe("#ffff00");
    expect(yellow.light.onAccent).toBe("#ffff00");
    expect(yellow.dark.link).toBe("#ffff00");
    expect(luminance(yellow.light.text)).toBeLessThan(0.02);
    expect(luminance(yellow.dark.page)).toBeLessThan(0.02);

    const navy = generatePalette("#1a1b4b");
    expect(navy.base).toBe("dark");
    expect(navy.dark.page).toBe("#1a1b4b");
    expect(navy.light.link).toBe("#1a1b4b");
    expect(luminance(navy.dark.text)).toBeGreaterThan(0.8);
    expect(luminance(navy.light.page)).toBeGreaterThan(0.85);
  });

  it.each([
    ["#ffffff", "light"],
    ["#ffff00", "light"],
    ["#ff0000", "light"],
    ["#808080", "light"],
    ["#000000", "dark"],
    ["#1a1b4b", "dark"],
    ["#0000ff", "dark"],
  ] as const)("classes %s as a %s page", (seed, mode) => {
    expect(seedMode(seed)).toBe(mode);
  });

  it.each([
    "red",
    "#fff",
    "#ffffffff",
    "#12345g",
    " #123456",
    "#123456\n",
    "rgb(1, 2, 3)",
    "transparent",
    "#fff;}</style><script>alert(1)</script>",
  ])("rejects unsupported seed input %j", (seed) => {
    expect(() => generatePalette(seed)).toThrow(TypeError);
  });

  it("resets to each exact approved preset when the custom color is removed", () => {
    const original = JSON.stringify(catalog);
    for (const theme of catalog.themes) {
      const custom = resolvePalette({
        themeId: theme.id,
        customColor: "#4285fa",
      });
      expect(custom.source).toBe("custom");
      expect(custom.light).toEqual(generatePalette("#4285fa").light);
      const reset = resolvePalette({ themeId: theme.id });
      expect(reset.source).toBe("preset");
      expect(reset.light).toEqual(theme.light);
      expect(reset.dark).toEqual(theme.dark);
      checkPalette(reset.light, `${theme.id} light`);
      checkPalette(reset.dark, `${theme.id} dark`);
      reset.light.page = "#000000";
    }
    expect(JSON.stringify(catalog)).toBe(original);
  });

  it("rejects unknown presets instead of silently replacing the selected theme", () => {
    expect(() => resolvePalette({ themeId: "unknown" })).toThrow(TypeError);
    expect(() =>
      resolvePalette({ themeId: "unknown", customColor: "#123456" }),
    ).toThrow(TypeError);
    expect(() => resolvePalette({ themeId: "leaf", customColor: "" })).toThrow(
      TypeError,
    );
  });

  it("delivers both generated modes as custom properties and a stylesheet", () => {
    const palette = generatePalette("#4285FA");
    const properties = customPaletteProperties("#4285FA");
    expect(properties).toHaveLength(
      (Object.keys(PORTFOLIO_TOKENS).length + 4) * 2,
    );
    for (const mode of ["light", "dark"] as const) {
      for (const [name, token] of Object.entries(PORTFOLIO_TOKENS))
        expect(properties).toContainEqual([
          `--pf-custom-${mode}-${name}`,
          palette[mode][token],
        ]);
      heatColors(palette[mode], mode).forEach((value, index) => {
        expect(properties).toContainEqual([
          `--pf-custom-${mode}-heat-${index + 1}`,
          value,
        ]);
      });
    }
    const css = customPaletteCss("#4285fa");
    expect(css).toBe(
      `:root{${properties.map(([name, value]) => `${name}:${value};`).join("")}}\n`,
    );
    expect(css).toMatch(
      /^:root\{(--pf-custom-(light|dark)-[a-z0-9-]+:#[0-9a-f]{6};)+\}\n$/,
    );
    expect(() => customPaletteCss("red;}body{")).toThrow(TypeError);
  });

  it("derives four graph levels from the accent for every preset and a custom seed", () => {
    const toOklch = converter("oklch");
    const palettes = [
      ...catalog.themes.map((theme) => [theme.id, theme] as const),
      ...["#4285fa", "#808080", "#1a1b4b", "#ffff00"].map(
        (seed) => [seed, generatePalette(seed)] as const,
      ),
    ];
    for (const [name, palette] of palettes)
      for (const mode of ["light", "dark"] as const) {
        const label = `${name} ${mode}`;
        const levels = heatColors(palette[mode], mode);
        expect(levels, label).toHaveLength(4);
        for (const level of levels) expect(level).toMatch(/^#[0-9a-f]{6}$/);
        // Level 0 is the raised surface. Each level moves further from it:
        // darker in light mode, brighter in dark mode, and every pair of
        // neighbors stays apart.
        const steps = [palette[mode].raised, ...levels];
        const lightness = steps.map((color) => toOklch(color)?.l ?? 0);
        for (let index = 1; index < steps.length; index++) {
          const delta = (lightness[index] ?? 0) - (lightness[index - 1] ?? 0);
          expect(mode === "light" ? -delta : delta, label).toBeGreaterThan(
            0.08,
          );
          expect(
            wcagContrast(steps[index] ?? "", steps[index - 1] ?? ""),
            label,
          ).toBeGreaterThan(1.25);
        }
        // A chromatic accent keeps its hue in the graph.
        const accent = toOklch(palette[mode].accent);
        const top = toOklch(levels[3]);
        if (accent && top && accent.c > 0.05) {
          const turn = Math.abs(
            (((top.h ?? 0) - (accent.h ?? 0) + 540) % 360) - 180,
          );
          expect(turn, label).toBeLessThan(30);
        }
      }
    // A preset's levels are fixed by its accent and raised surface.
    const leaf = catalog.themes[0];
    expect(leaf && heatColors(leaf.light, "light")).toEqual([
      "#b6e469",
      "#8bb637",
      "#638900",
      "#425d00",
    ]);
    expect(leaf && heatColors(leaf.dark, "dark")).toEqual([
      "#415c00",
      "#5e8200",
      "#7ea926",
      "#a3d054",
    ]);
  });

  it("finds distinct image colors, weighting saturated ones up", () => {
    const pixels = (color: [number, number, number, number], n: number) =>
      Array.from({ length: n }, () => color).flat();
    const swatches = imageSwatches([
      ...pixels([90, 90, 90, 255], 60),
      ...pixels([92, 91, 89, 255], 20),
      ...pixels([255, 214, 0, 255], 40),
      ...pixels([20, 40, 200, 255], 4),
      ...pixels([255, 0, 0, 10], 500),
    ]);
    expect(swatches).toEqual(["#ffd600", "#5b5a5a", "#1428c8"]);
    expect(imageSwatches([], 5)).toEqual([]);
    expect(
      imageSwatches(
        pixels([255, 255, 255, 255], 4).concat(pixels([0, 0, 0, 255], 4)),
        1,
      ),
    ).toHaveLength(1);
  });
});
