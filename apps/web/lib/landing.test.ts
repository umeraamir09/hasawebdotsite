import { readdir, readFile } from "node:fs/promises";
import { componentRegistry } from "@hasaweb/schema";
import { appearanceCatalog } from "@hasaweb/theme";
import { generatePalette } from "@hasaweb/theme/palette";
import { describe, expect, it } from "vitest";
import {
  customPreviewTokens,
  hueSeed,
  landingComponents,
  landingDecorations,
  landingFonts,
  landingThemes,
  previewFontFaces,
  previewFontFamily,
  previewTokens,
  sprites,
} from "./landing";

describe("entry page content", () => {
  it("names every optional component the editor offers", () => {
    expect(Object.keys(landingComponents).sort()).toEqual(
      Object.keys(componentRegistry).sort(),
    );
  });

  it("offers exactly the approved themes, fonts and decorations", () => {
    expect(landingThemes.map((theme) => theme.id)).toEqual(
      appearanceCatalog.themes.map((theme) => theme.id),
    );
    expect(landingFonts.map((font) => font.id)).toEqual(
      appearanceCatalog.fonts.map((font) => font.id),
    );
    expect(landingDecorations.map((decoration) => decoration.id)).toEqual(
      appearanceCatalog.decorations.map((decoration) => decoration.id),
    );
  });

  it("previews each theme and mode with the catalog's own tokens", () => {
    for (const theme of appearanceCatalog.themes)
      for (const mode of ["light", "dark"] as const) {
        const tokens = previewTokens(theme.id, mode);
        expect(tokens["--pv-page"]).toBe(theme[mode].page);
        expect(tokens["--pv-text"]).toBe(theme[mode].text);
        expect(tokens["--pv-accent"]).toBe(theme[mode].accent);
        expect(tokens["--pv-on-accent"]).toBe(theme[mode].onAccent);
        expect(tokens["--pv-link"]).toBe(theme[mode].link);
      }
  });

  it("loads each font from its content-hashed platform file", async () => {
    const manifest = JSON.parse(
      await readFile(
        new URL(
          "../../../packages/components/static/manifest.json",
          import.meta.url,
        ),
        "utf8",
      ),
    ) as Record<string, string>;
    const faces = previewFontFaces();
    for (const font of appearanceCatalog.fonts) {
      const file = manifest[font.asset.split("/").at(-1) ?? ""];
      expect(file).toMatch(/^\/portfolio-platform\/[a-f0-9]{16}-/);
      expect(faces).toContain(
        `font-family:"Preview ${font.family}";src:url("${file}")`,
      );
      expect(previewFontFamily(font.id)).toContain(font.fallback);
    }
  });

  it("previews a custom color with the editor's generated palette", () => {
    for (const hue of [0, 95, 205, 280, 359]) {
      const seed = hueSeed(hue);
      expect(seed).toMatch(/^#[0-9a-f]{6}$/);
      for (const mode of ["light", "dark"] as const) {
        const palette = generatePalette(seed)[mode];
        const tokens = customPreviewTokens(seed, mode);
        expect(tokens["--pv-page"]).toBe(palette.page);
        expect(tokens["--pv-accent"]).toBe(palette.accent);
        expect(tokens["--pv-on-accent"]).toBe(palette.onAccent);
      }
    }
  });

  it("lists exactly the pixel-town files it serves", async () => {
    const files = await readdir(
      new URL("../public/landing/town/", import.meta.url),
    );
    expect(
      files
        .filter((file) => file.endsWith(".webp"))
        .map((file) => file.slice(0, -5))
        .sort(),
    ).toEqual(Object.keys(sprites).sort());
  });
});
