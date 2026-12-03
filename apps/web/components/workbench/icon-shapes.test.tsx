import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PixelIcon, type PixelIconName, pixelIconShapes } from "./icons";

// The icons in Figma frame 605:114 that the editor uses. The frame also
// draws brand marks, which the editor takes from its own sources.
const names = [
  "arrow-right",
  "arrow-left",
  "arrow-up-right",
  "external",
  "chevron-down",
  "chevron-up",
  "chevron-right",
  "chevron-left",
  "plus",
  "check",
  "x",
  "menu",
  "grip",
  "search",
  "pencil",
  "trash",
  "upload",
  "download",
  "link",
  "eye",
  "lock",
  "sun",
  "moon",
  "desktop",
  "mobile",
  "layout",
  "file",
  "photo",
  "home",
  "globe",
  "sparkle",
  "heart",
  "mail",
];

describe("pixel icons", () => {
  it("are the Figma icons the editor uses", () => {
    expect(Object.keys(pixelIconShapes).sort()).toEqual([...names].sort());
  });

  it("sit on the 9 by 9 grid of 2 px pixels, with an odd edge from 1 to 19", () => {
    for (const [name, path] of Object.entries(pixelIconShapes)) {
      expect(path, name).toMatch(/^[MHVZ0-9 ]+$/);
      for (const value of path.match(/\d+/g) ?? []) {
        const coordinate = Number(value);
        expect(coordinate % 2, `${name} ${value}`).toBe(1);
        expect(coordinate, name).toBeGreaterThanOrEqual(1);
        expect(coordinate, name).toBeLessThanOrEqual(19);
      }
    }
  });

  it("render as one even-odd fill in the current text color", () => {
    const markup = renderToStaticMarkup(
      <PixelIcon name={"check" satisfies PixelIconName} size={16} />,
    );
    expect(markup).toContain('fill="currentColor"');
    expect(markup).toContain('fill-rule="evenodd"');
    expect(markup).toContain('width="16"');
    expect(markup).toContain('aria-hidden="true"');
    expect(markup.match(/<path /g)).toHaveLength(1);
  });
});
