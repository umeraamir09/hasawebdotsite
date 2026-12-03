import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import figma from "./pixel-tokens.json";

const css = readFileSync(new URL("./pixel.css", import.meta.url), "utf8");
const webRoot = new URL("../../", import.meta.url);
const fontManifest = JSON.parse(
  readFileSync(new URL("fonts/fonts.json", webRoot), "utf8"),
) as { fonts: { family: string; asset: string }[] };

type Tokens = Record<string, string>;

const cssName = (figmaName: string) => figmaName.replace("/", "-");
const prefixed = (group: Tokens) =>
  Object.fromEntries(
    Object.entries(group).map(([name, value]) => [cssName(name), value]),
  );

function block(pattern: RegExp): Tokens {
  const body = css.match(pattern)?.[1];
  if (!body) throw new Error(`No token block for ${pattern}`);
  return Object.fromEntries(
    [...body.matchAll(/--pt-([a-z0-9-]+):\s*(#[0-9a-f]+);/g)].map((match) => [
      match[1],
      match[2],
    ]),
  );
}
const root = block(/:root\s*\{([\s\S]*?)\n\}/);
const systemDark = block(
  /@media \(prefers-color-scheme: dark\)\s*\{\s*\.workbench:not\(\[data-wb-scheme="light"\]\)\s*\{([^}]*)\}/,
);
const pinnedDark = block(/\.workbench\[data-wb-scheme="dark"\]\s*\{([^}]*)\}/);

describe("pixel tokens", () => {
  it("define the Figma primitives and light board on :root", () => {
    expect(root).toEqual(prefixed({ ...figma.primitives, ...figma.light }));
  });

  it("define the Figma dark board inside .workbench, following the system or pinned", () => {
    expect(systemDark).toEqual(prefixed(figma.dark));
    expect(pinnedDark).toEqual(systemDark);
  });

  it("only override names that the light board defines", () => {
    for (const name of Object.keys(systemDark))
      expect(root[name], name).toBeDefined();
  });

  it("have a single owner: no other stylesheet declares --pt-* or --px-* properties", () => {
    const owners: string[] = [];
    const walk = (directory: URL) => {
      for (const entry of readdirSync(directory, { withFileTypes: true })) {
        const child = new URL(
          `${entry.name}${entry.isDirectory() ? "/" : ""}`,
          directory,
        );
        if (entry.isDirectory()) {
          if (!["node_modules", ".next", ".open-next"].includes(entry.name))
            walk(child);
        } else if (
          entry.name.endsWith(".css") &&
          entry.name !== "pixel.css" &&
          /^\s*--(pt|px)-[a-z0-9-]+\s*:/m.test(readFileSync(child, "utf8"))
        ) {
          owners.push(child.pathname.replace(webRoot.pathname, ""));
        }
      }
    };
    walk(new URL("app/", webRoot));
    walk(new URL("components/", webRoot));
    expect(owners).toEqual([]);
  });
});

describe("pixel shapes", () => {
  const edge = (value: number, end: boolean) => {
    if (value === 0) return end ? "100%" : "0";
    return end ? `calc(100% - ${value}px)` : `${value}px`;
  };
  // The clip's points from its top-left quadrant: the other three corners
  // mirror it.
  function points(quadrant: number[][]) {
    const at = (x: number, y: number, flipX: boolean, flipY: boolean) =>
      `${edge(x, flipX)} ${edge(y, flipY)}`;
    const reversed = [...quadrant].reverse();
    return [
      ...quadrant.map(([x, y]) => at(x ?? 0, y ?? 0, false, false)),
      ...reversed.map(([x, y]) => at(x ?? 0, y ?? 0, true, false)),
      ...quadrant.map(([x, y]) => at(x ?? 0, y ?? 0, true, true)),
      ...reversed.map(([x, y]) => at(x ?? 0, y ?? 0, false, true)),
    ].join(",");
  }
  function clip(size: string) {
    const declaration = css.match(
      new RegExp(`--pt-corner-${size}:\\s*polygon\\(([^;]*)\\);`),
    )?.[1];
    if (!declaration) throw new Error(`No --pt-corner-${size}`);
    return declaration.replace(/\s+/g, " ").replace(/ ?, ?/g, ",").trim();
  }

  for (const [size, quadrant] of Object.entries(figma.corners.shipped)) {
    it(`corner ${size} is the recorded shape, mirrored on all four corners`, () => {
      expect(clip(size)).toBe(points(quadrant));
    });

    it(`corner ${size} steps on a 2px grid`, () => {
      for (const [x, y] of quadrant) {
        expect((x ?? 1) % 2, `${size} x`).toBe(0);
        expect((y ?? 1) % 2, `${size} y`).toBe(0);
      }
    });
  }

  it("defines the hard ink shadows", () => {
    const shadows = Object.fromEntries(
      [
        ...css.matchAll(
          /--pt-hard-([a-z]+-\d+):\s*(\d+)(?:px)? (\d+)px 0 var\(--pt-shadow-ink\);/g,
        ),
      ].map((match) => [match[1], [Number(match[2]), Number(match[3])]]),
    );
    expect(shadows).toEqual(figma.hardShadows);
  });
});

describe("pixel fonts", () => {
  it("declare each family from a file the font manifest lists", () => {
    const faces = [...css.matchAll(/@font-face\s*\{([^}]*)\}/g)].map(
      (match) => match[1] ?? "",
    );
    expect(faces).toHaveLength(Object.keys(figma.fonts).length);
    for (const face of faces) {
      const family = face.match(/font-family:\s*"([^"]+)"/)?.[1];
      const source = face.match(/url\("\.\.\/\.\.\/fonts\/([^"]+)"\)/)?.[1];
      if (!family || !source) throw new Error(`Unreadable @font-face: ${face}`);
      expect(
        fontManifest.fonts.find((font) => font.family === family)?.asset,
      ).toBe(source);
      expect(existsSync(join(webRoot.pathname, "fonts", source))).toBe(true);
    }
  });

  it("name the Figma families in the font stacks", () => {
    for (const [role, family] of Object.entries(figma.fonts))
      expect(css).toMatch(new RegExp(`--pt-font-${role}:[^;]*"${family}"`));
  });
});
