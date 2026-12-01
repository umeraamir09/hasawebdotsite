import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import appearanceCatalog from "../catalog.json";
import { heatColors, PORTFOLIO_TOKENS } from "./palette";

// Parity between the approved catalog and the generated renderer platform
// files that both the editor preview and published pages load.
describe("renderer preset and font assets", () => {
  const root = new URL("../../../", import.meta.url);
  const read = (path: string) => readFileSync(new URL(path, root));

  it("applies the stored visitor mode before attaching controls", () => {
    const site = read("packages/components/src/site-entry.ts").toString();
    expect(site.indexOf("applyStoredMode(document)")).toBeGreaterThan(0);
    expect(site.indexOf("applyStoredMode(document)")).toBeLessThan(
      site.indexOf("DOMContentLoaded"),
    );
  });

  it("generates exact catalog tokens for all six presets in both modes", () => {
    const css = read("packages/components/static/themes.css").toString();
    expect(appearanceCatalog.themes.map((theme) => theme.id)).toEqual([
      "leaf",
      "violet",
      "clay",
      "matcha",
      "strawberry",
      "coffee",
    ]);
    const block = (selector: string) => {
      const start = css.indexOf(`${selector} {`);
      expect(start, selector).toBeGreaterThanOrEqual(0);
      return css.slice(start, css.indexOf("}", start));
    };
    for (const theme of appearanceCatalog.themes) {
      const root = `:root[data-theme="${theme.id}"]`;
      const light = block(root);
      const dark = block(`${root}[data-color-mode="dark"]`);
      for (const [token, key] of [
        ["page", "page"],
        ["ink", "text"],
        ["muted", "muted"],
        ["link", "link"],
        ["focus", "focus"],
        ["control", "control"],
      ] as const) {
        expect(light).toContain(`--pf-${token}: ${theme.light[key]};`);
        expect(dark).toContain(`--pf-${token}: ${theme.dark[key]};`);
      }
      for (const [index, value] of heatColors(theme.light, "light").entries())
        expect(light).toContain(`--pf-theme-heat-${index + 1}: ${value};`);
      for (const [index, value] of heatColors(theme.dark, "dark").entries())
        expect(dark).toContain(`--pf-theme-heat-${index + 1}: ${value};`);
      expect(css).toContain(
        `${root}[data-initial-mode="dark"]:not(\n  [data-color-mode="light"]\n)`,
      );
      expect(css).toMatch(
        new RegExp(
          `\\${root.replaceAll('"', '\\"').replaceAll("[", "\\[").replaceAll("]", "\\]")}:not\\(\\[data-color-mode="light"\\]\\):not\\(\\s*\\[data-initial-mode="light"\\]\\s*\\)`,
        ),
      );
    }
  });

  it("maps every portfolio token to the custom palette in both modes", () => {
    const css = read("packages/components/static/themes.css").toString();
    const root = ":root[data-theme][data-custom-color]";
    const blocks = [
      [root, "light"],
      [`${root}[data-color-mode="dark"]`, "dark"],
      [
        `${root}[data-initial-mode="dark"]:not(\n  [data-color-mode="light"]\n)`,
        "dark",
      ],
      [
        `${root}:not([data-color-mode="light"]):not(\n    [data-initial-mode="light"]\n  )`,
        "dark",
      ],
    ] as const;
    for (const [selector, mode] of blocks) {
      const start = css.indexOf(`${selector} {`);
      expect(start, selector).toBeGreaterThanOrEqual(0);
      const block = css.slice(start, css.indexOf("}", start));
      expect(block).toContain(`color-scheme: ${mode};`);
      for (const name of Object.keys(PORTFOLIO_TOKENS))
        expect(block).toContain(
          `--pf-${name}: var(--pf-custom-${mode}-${name});`,
        );
      for (const level of [1, 2, 3, 4])
        expect(block).toContain(
          `--pf-theme-heat-${level}: var(--pf-custom-${mode}-heat-${level});`,
        );
    }
    // The custom rules follow every preset rule they override.
    expect(css.indexOf(`${root} {`)).toBeGreaterThan(
      css.lastIndexOf('[data-theme="'),
    );
  });

  it("keeps the graph levels green unless data-graph-theme is on", () => {
    const css = read("packages/components/static/portfolio.css").toString();
    const rules = [...css.matchAll(/([^{}]+)\{([^{}]*--pf-heat-[^{}]*)\}/g)]
      .filter(([, , body]) => /--pf-heat-\d:/.test(body ?? ""))
      .map(([, selector, body]) => [
        selector?.split("*/").at(-1)?.trim(),
        body,
      ]);
    expect(rules.map(([selector]) => selector)).toEqual([
      ":root",
      ':root[data-graph-theme="on"]',
    ]);
    expect(rules[0]?.[1]).toContain(
      "--pf-heat-1: light-dark(#9be9a8, #033a16);",
    );
    for (const level of [1, 2, 3, 4])
      expect(rules[1]?.[1]).toContain(
        `--pf-heat-${level}: var(--pf-theme-heat-${level});`,
      );
  });

  it("self-hosts each approved font with matching platform bytes", () => {
    const css = read("packages/components/static/themes.css").toString();
    const manifest: Record<string, string> = JSON.parse(
      read("packages/components/static/manifest.json").toString(),
    );
    for (const font of appearanceCatalog.fonts) {
      const file = font.asset.split("/").at(-1) as string;
      const shipped = read(`packages/components/static/${file}`);
      expect(createHash("sha256").update(shipped).digest("hex")).toBe(
        font.sha256,
      );
      expect(shipped.equals(read(`packages/theme/${font.asset}`))).toBe(true);
      expect(manifest[file]).toBe(
        `/portfolio-platform/${font.sha256.slice(0, 16)}-${file}`,
      );
      expect(css).toContain(`src: url("${manifest[file]}")`);
      expect(css).toContain(
        `:root[data-font="${font.id}"] {\n  font-family: "${font.family}", ${font.fallback};`,
      );
      expect(
        read(
          `packages/components/static/${font.id === "dm-sans" ? "OFL.txt" : `OFL-${font.id}.txt`}`,
        ).equals(read(`packages/theme/${font.license}`)),
      ).toBe(true);
    }
    expect(css).not.toMatch(/https?:\/\//);
  });
});
