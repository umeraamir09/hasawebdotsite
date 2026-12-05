// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { bitmapPath, formatBitmaps, formatIcon } from "./format-icons";

describe("format bar icons", () => {
  it("are 9 by 9 bitmaps", () => {
    for (const [name, rows] of Object.entries(formatBitmaps)) {
      expect(rows, name).toHaveLength(9);
      for (const row of rows) expect(row, name).toMatch(/^[.#]{9}$/);
    }
  });

  it("draw each run of pixels as one rectangle on the 2 px grid", () => {
    expect(bitmapPath(["#.##.....", ...Array(8).fill(".........")])).toBe(
      "M1 1H3V3H1Z M5 1H9V3H5Z",
    );
    for (const rows of Object.values(formatBitmaps))
      for (const value of bitmapPath(rows).match(/\d+/g) ?? []) {
        expect(Number(value) % 2).toBe(1);
        expect(Number(value)).toBeLessThanOrEqual(19);
      }
  });

  it("render as one crisp fill in the current text color", () => {
    const svg = formatIcon("bold");
    expect(svg.getAttribute("aria-hidden")).toBe("true");
    expect(svg.getAttribute("shape-rendering")).toBe("crispEdges");
    expect(svg.querySelectorAll("path")).toHaveLength(1);
    expect(svg.querySelector("path")?.getAttribute("fill")).toBe(
      "currentColor",
    );
    expect(formatIcon("link").querySelector("path")?.getAttribute("d")).toMatch(
      /^M7 15H3V13H7V15Z/,
    );
  });
});
