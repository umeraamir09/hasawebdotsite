import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { appearanceCatalog } from "@hasaweb/theme";
import { describe, expect, it } from "vitest";
import pixel from "../pixel/pixel-tokens.json";
import figma from "./figma-tokens.json";

const css = readFileSync(new URL("./workbench.css", import.meta.url), "utf8");
const fontsDir = new URL("../../fonts/", import.meta.url);
const fontManifest = JSON.parse(
  readFileSync(new URL("fonts.json", fontsDir), "utf8"),
) as {
  fonts: {
    family: string;
    weight: [number, number];
    asset: string;
    license: string;
    sha256: string;
  }[];
};

type Scheme = "light" | "dark";
type Tokens = Record<string, string>;

function block(pattern: RegExp): Tokens {
  const body = css.match(pattern)?.[1];
  if (!body) throw new Error(`No token block for ${pattern}`);
  return Object.fromEntries(
    [...body.matchAll(/--wb-([a-z-]+):\s*(#[0-9a-f]+);/g)].map((match) => [
      match[1],
      match[2],
    ]),
  );
}
const tokens: Record<Scheme, Tokens> = {
  light: block(/:root,\s*\[data-wb-scheme="light"\]\s*\{([^}]*)\}/),
  dark: block(/\[data-wb-scheme="dark"\]\s*\{([^}]*)\}/),
};
const systemDark = block(
  /@media \(prefers-color-scheme: dark\)\s*\{\s*:root\s*\{([^}]*)\}/,
);

// Figma values that fail WCAG 2.2 AA in the pairs below, moved along OKLCH
// lightness to the nearest passing value. Everything else matches Figma.
const AA_ADJUSTMENTS: Record<Scheme, Tokens> = {
  light: {
    "text/tertiary": "#6c6b67",
    "success/base": "#007f3d",
    "warning/base": "#a65d00",
    "danger/base": "#ce2a33",
  },
  dark: { "text/tertiary": "#92918d" },
};
// Not in the Figma collection: the 3:1 boundary for a control's edge.
const APP_ONLY = ["line-control"];

const cssName = (figmaName: string) => figmaName.replace("/", "-");

describe("Workbench tokens", () => {
  it("follows the operating system with the same values as the pinned dark scheme", () => {
    expect(systemDark).toEqual(tokens.dark);
  });

  for (const scheme of ["light", "dark"] as const) {
    it(`matches the Figma ${scheme} values except the listed AA adjustments`, () => {
      const expected = Object.fromEntries(
        Object.entries(figma[scheme]).map(([name, value]) => [
          cssName(name),
          AA_ADJUSTMENTS[scheme][name] ?? value,
        ]),
      );
      const { "line-control": _, ...rest } = tokens[scheme];
      expect(rest).toEqual(expected);
      for (const name of APP_ONLY) expect(tokens[scheme][name]).toBeDefined();
      for (const [name, value] of Object.entries(AA_ADJUSTMENTS[scheme]))
        expect(value).not.toBe(figma[scheme][name as keyof typeof figma.light]);
    });
  }
});

function luminance(hex: string) {
  const linear = (index: number) => {
    const channel = Number.parseInt(hex.slice(index, index + 2), 16) / 255;
    return channel <= 0.04045
      ? channel / 12.92
      : ((channel + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * linear(1) + 0.7152 * linear(3) + 0.0722 * linear(5);
}
function contrast(a: string, b: string) {
  const [x, y] = [luminance(a), luminance(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

// The editor remap: each Workbench name points at a pixel town token or holds
// a raw value. The test resolves both boards from pixel-tokens.json.
const remapPattern = String.raw`\.workbench:is\(\.owner-editor, \[data-wb-look="pixel"\]\)`;
function remapBlock(pattern: RegExp) {
  const body = css.match(pattern)?.[1];
  if (!body) throw new Error(`No remap block for ${pattern}`);
  return Object.fromEntries(
    [...body.matchAll(/--wb-([a-z-]+):\s*([^;]+);/g)].map((match) => [
      match[1],
      (match[2] ?? "").trim(),
    ]),
  ) as Tokens;
}
const remapLight = remapBlock(new RegExp(`${remapPattern}\\s*\\{([^}]*)\\}`));
const remapSystemDark = remapBlock(
  /:not\(\s*\[data-wb-scheme="light"\]\s*\)\s*\{([^}]*)\}/,
);
const remapPinnedDark = remapBlock(
  new RegExp(`${remapPattern}\\[data-wb-scheme="dark"\\]\\s*\\{([^}]*)\\}`),
);

const ptName = (figmaName: string) => figmaName.replace("/", "-");
const board: Record<Scheme, Tokens> = {
  light: Object.fromEntries(
    Object.entries({ ...pixel.primitives, ...pixel.light }).map(([n, v]) => [
      ptName(n),
      v,
    ]),
  ),
  dark: {},
};
board.dark = {
  ...board.light,
  ...Object.fromEntries(
    Object.entries(pixel.dark).map(([n, v]) => [ptName(n), v]),
  ),
};

/** A remap value as a color: a hex value, or a pixel token on that board. */
function colorOf(scheme: Scheme, value: string) {
  const reference = value.match(/^var\(--pt-([a-z0-9-]+)\)$/)?.[1];
  if (reference) return board[scheme][reference];
  return value.startsWith("#") ? value : undefined;
}
const remap: Record<Scheme, Tokens> = { light: {}, dark: {} };
for (const scheme of ["light", "dark"] as const) {
  const merged = {
    ...remapLight,
    ...(scheme === "dark" ? remapPinnedDark : {}),
  };
  for (const [name, value] of Object.entries(merged)) {
    const color = colorOf(scheme, value);
    if (color) remap[scheme][name] = color;
  }
}
// Raw colors in the remap, which the contrast pairs below check: the pixel
// value fails WCAG 2.2 AA (gray/600 on the fill is 4.1:1, gray/400 on white
// 2.5:1, red/500 on the soft red 3.8:1), or no pixel token has the role.
const RAW_REMAP: Record<Scheme, string[]> = {
  light: [
    "text-secondary",
    "text-tertiary",
    "success-base",
    "warning-base",
    "danger-base",
    "signal-wash",
    "signal-highlight",
    "overlay-scrim",
    "inverse-wash",
    "inverse-line",
  ],
  dark: ["text-tertiary", "overlay-scrim", "inverse-wash", "inverse-line"],
};

describe("Workbench editor remap", () => {
  it("follows the operating system with the same values as the pinned dark scheme", () => {
    expect(remapSystemDark).toEqual(remapPinnedDark);
  });

  it("matches the mapping recorded in figma-tokens.json", () => {
    const css = (recorded: Record<string, string>) =>
      Object.fromEntries(
        Object.entries(recorded).map(([name, value]) => [
          name.replace("/", "-"),
          value.startsWith("#")
            ? value
            : `var(--pt-${value.replace("/", "-")})`,
        ]),
      );
    const colors = (block: Tokens) =>
      Object.fromEntries(
        Object.entries(block).filter(([name]) => !/^(font|shadow)-/.test(name)),
      );
    expect(colors(remapLight)).toEqual(css(figma.editorRemap.light));
    expect(remapPinnedDark).toEqual(css(figma.editorRemap.dark));
  });

  it("remaps every color the Workbench collection defines", () => {
    for (const scheme of ["light", "dark"] as const)
      for (const name of Object.keys(tokens[scheme]))
        expect(remap[scheme][name], `${scheme} ${name}`).toBeDefined();
  });

  it("holds raw colors only where the pixel token fails or is missing", () => {
    expect(
      Object.entries(remapLight)
        .filter(([, value]) => value.startsWith("#"))
        .map(([name]) => name)
        .sort(),
    ).toEqual([...RAW_REMAP.light].sort());
    expect(
      Object.entries(remapPinnedDark)
        .filter(([, value]) => value.startsWith("#"))
        .map(([name]) => name)
        .sort(),
    ).toEqual([...RAW_REMAP.dark].sort());
  });

  it("points only at pixel tokens that exist", () => {
    for (const value of Object.values({
      ...remapLight,
      ...remapPinnedDark,
    })) {
      const name = value.match(/^var\(--pt-([a-z0-9-]+)\)$/)?.[1];
      if (name) expect(board.light[name] ?? value, value).toBeDefined();
    }
  });
});

/** A token name, or "pt:<name>" for a pixel town token on the same board. */
function color(scheme: Scheme, name: string) {
  const value = name.startsWith("pt:")
    ? board[scheme][name.slice(3)]
    : remap[scheme][name];
  if (!value) throw new Error(`No ${scheme} color ${name}`);
  return value;
}

const SURFACES = [
  "bg-canvas",
  "bg-panel",
  "bg-raised",
  "bg-sunken",
  "bg-hover",
  "bg-selected",
  "bg-row",
];
// [foreground, backgrounds, where the controls use the pair]
const TEXT_PAIRS: [string, string[], string][] = [
  [
    "text-inverse",
    ["ink-fill", "danger-base"],
    "primary button, selected segment, danger button hover",
  ],
  [
    "pt:ink",
    ["pt:bg-accent", "pt:lime-300"],
    "accent button, selected chip, menu item hover",
  ],
  ["pt:paper-50", ["pt:ink"], "status pill"],
  [
    "text-primary",
    [...SURFACES, "danger-soft"],
    "labels, values, rows, segments, dialogs",
  ],
  [
    "text-secondary",
    ["bg-canvas", "bg-panel", "bg-raised", "bg-sunken", "bg-hover", "bg-row"],
    "field text, chip remove, unselected segments",
  ],
  [
    "text-tertiary",
    ["bg-panel", "bg-raised", "bg-sunken", "bg-hover", "bg-selected", "bg-row"],
    "counters, trails, row meta, placeholders",
  ],
  [
    "danger-base",
    ["danger-soft", "bg-panel", "bg-raised"],
    "danger button and menu item, field error, issue count",
  ],
  ["success-base", ["success-soft"], "published state"],
  ["warning-base", ["warning-soft"], "pending state"],
];
const NON_TEXT_PAIRS: [string, string[], string][] = [
  ["signal-base", SURFACES, "focus ring, field focus edge, selected row edge"],
  ["pt:text-inverse", ["ink-fill"], "focus ring on a primary button"],
  [
    "pt:ink",
    ["pt:bg-accent"],
    "focus ring and toggle knob on lime, current progress edge",
  ],
  ["text-primary", ["pt:bg-fill-hover"], "toggle knob off"],
  ["pt:border-strong", ["pt:bg-fill"], "done progress segment"],
  ["pt:border-strong", ["bg-panel", "pt:bg-page"], "checkbox edge"],
  ["pt:ink", ["pt:bg-accent"], "check on a checked checkbox"],
  ["line-control", ["bg-panel", "bg-raised", "bg-sunken"], "control edge"],
  [
    "danger-base",
    ["bg-sunken", "bg-panel", "bg-hover", "bg-selected", "bg-raised"],
    "error edge, issue dot",
  ],
  [
    "text-secondary",
    ["bg-panel", "bg-raised", "bg-sunken", "bg-hover"],
    "icons",
  ],
  ["pt:green-500", ["pt:ink"], "status dot: live"],
  ["pt:yellow-400", ["pt:ink"], "status dot: pending"],
  ["pt:red-400", ["pt:ink"], "status dot: issue"],
  ["pt:gray-400", ["pt:ink"], "status dot: draft"],
];

describe("Workbench contrast (WCAG 2.2 AA)", () => {
  for (const scheme of ["light", "dark"] as const) {
    for (const [pairs, minimum] of [
      [TEXT_PAIRS, 4.5],
      [NON_TEXT_PAIRS, 3],
    ] as const)
      for (const [foreground, backgrounds, use] of pairs)
        it(`${scheme}: ${foreground} reaches ${minimum}:1 (${use})`, () => {
          for (const background of backgrounds)
            expect(
              contrast(color(scheme, foreground), color(scheme, background)),
              `${foreground} on ${background}`,
            ).toBeGreaterThanOrEqual(minimum);
        });
  }

  it("lime fails 3:1 against the light surfaces, so a lime state also carries ink", () => {
    for (const surface of ["bg-panel", "bg-raised", "bg-sunken"])
      expect(
        contrast(color("light", "pt:bg-accent"), color("light", surface)),
        `lime on ${surface}`,
      ).toBeLessThan(3);
  });
});

// A clip-path cuts off an outline and a box-shadow, so the stylesheet draws
// focus rings inside the clip and hard shadows with filter: drop-shadow() on
// a host that has no clip.
const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((match) => ({
  selector: (match[1] ?? "").trim(),
  body: match[2] ?? "",
}));

describe("Workbench focus and shadows under the stepped clip", () => {
  it("never gives a clipped rule an outline or a box-shadow", () => {
    for (const { selector, body } of rules.filter((rule) =>
      /clip-path:\s*var\(--pt-corner/.test(rule.body),
    )) {
      expect(body, selector).not.toMatch(/\boutline|box-shadow/);
    }
  });

  it("draws a hard shadow only on a rule that is not clipped", () => {
    const shadowed = rules.filter((rule) => /drop-shadow\(/.test(rule.body));
    expect(shadowed.length).toBeGreaterThan(0);
    for (const { selector, body } of shadowed)
      expect(body, selector).not.toMatch(/clip-path:\s*var\(/);
  });

  it("insets the ring on clipped controls past the stepped corner", () => {
    const inset = rules.find(
      (rule) =>
        rule.selector.includes(":focus-visible") &&
        rule.selector.includes(".wb-button") &&
        /outline-offset:\s*-4px/.test(rule.body),
    );
    expect(inset?.selector).toContain(".wb-menu-item");
    const row = rules.find(
      (rule) => rule.selector === ".wb-section-row:focus-visible",
    );
    expect(row?.body).toMatch(/outline-offset:\s*-6px/);
  });

  it("keeps a visible ring on every control that has a frame", () => {
    const frame = rules.find((rule) => rule.body.includes("clip-path: none"));
    expect(frame?.selector).toContain(".wb-popover");
    expect(frame?.body).toContain("isolation: isolate");
    for (const part of [
      ".wb-button",
      ".wb-icon-button",
      ".wb-toggle",
      ".wb-segment",
      ".wb-filter-chip",
      ".wb-chip-remove",
      ".wb-section-row",
      ".wb-menu-item",
    ])
      expect(
        rules.some(
          (rule) =>
            rule.selector.includes(`${part}`) &&
            rule.selector.includes(":focus-visible") &&
            /outline:\s*2px solid/.test(rule.body),
        ),
        part,
      ).toBe(true);
  });
});

describe("Workbench fonts", () => {
  for (const font of fontManifest.fonts) {
    it(`pins ${font.family} by digest with its OFL notice`, () => {
      const bytes = readFileSync(new URL(font.asset, fontsDir));
      expect(createHash("sha256").update(bytes).digest("hex")).toBe(
        font.sha256,
      );
      expect(bytes.readUInt32BE(0)).toBe(0x00010000);
      const tags = Array.from({ length: bytes.readUInt16BE(4) }, (_, index) =>
        bytes.toString("ascii", 12 + index * 16, 16 + index * 16),
      );
      // A family pinned to one weight is a static face; a range needs the
      // variable font's weight axis.
      if (font.weight[0] !== font.weight[1]) expect(tags).toContain("fvar");
      expect(readFileSync(new URL(font.license, fontsDir), "utf8")).toContain(
        "SIL OPEN FONT LICENSE Version 1.1",
      );
    });

    it(`loads ${font.family} from the pinned file`, () => {
      const face = [...css.matchAll(/@font-face\s*\{([^}]*)\}/g)]
        .map((match) => match[1] ?? "")
        .find((body) => body.includes(`font-family: "${font.family}";`));
      expect(face).toContain(`url("../../fonts/${font.asset}")`);
      expect(face).toContain(`font-weight: ${font.weight.join(" ")};`);
    });

    it(`keeps ${font.family} out of the portfolio catalog`, () => {
      expect(
        appearanceCatalog.fonts.map((entry) => entry.family),
      ).not.toContain(font.family);
    });
  }
});
