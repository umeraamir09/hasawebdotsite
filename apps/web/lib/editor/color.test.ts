import { describe, expect, it } from "vitest";
import { hexToHsv, hsvFrom, hsvToHex } from "./color";

describe("HSV color math", () => {
  it("reads primaries, grays and the preset accents", () => {
    expect(hexToHsv("#ff0000")).toEqual({ h: 0, s: 1, v: 1 });
    expect(hexToHsv("00FF00")).toEqual({ h: 120, s: 1, v: 1 });
    expect(hexToHsv("#0000ff")).toEqual({ h: 240, s: 1, v: 1 });
    expect(hexToHsv("#000000")).toEqual({ h: 0, s: 0, v: 0 });
    expect(hexToHsv("#ffffff")).toEqual({ h: 0, s: 0, v: 1 });
    const blue = hexToHsv("#285acb");
    expect(blue?.h).toBeCloseTo(221.6, 1);
    expect(blue?.s).toBeCloseTo(0.803, 3);
    expect(blue?.v).toBeCloseTo(0.796, 3);
  });

  it("rejects anything but six hex digits", () => {
    for (const value of ["", "#fff", "#12345g", "#1234567", "red"])
      expect(hexToHsv(value)).toBeNull();
  });

  it("writes lowercase #rrggbb", () => {
    expect(hsvToHex({ h: 0, s: 1, v: 1 })).toBe("#ff0000");
    expect(hsvToHex({ h: 60, s: 1, v: 1 })).toBe("#ffff00");
    expect(hsvToHex({ h: 300, s: 0.5, v: 0.5 })).toBe("#804080");
    expect(hsvToHex({ h: 360, s: 1, v: 1 })).toBe("#ff0000");
    expect(hsvToHex({ h: 200, s: 0, v: 0 })).toBe("#000000");
  });

  it("round-trips every color on a coarse grid", () => {
    for (let r = 0; r < 256; r += 17)
      for (let g = 0; g < 256; g += 17)
        for (let b = 0; b < 256; b += 17) {
          const hex = `#${[r, g, b].map((n) => n.toString(16).padStart(2, "0")).join("")}`;
          const hsv = hexToHsv(hex);
          if (!hsv) throw new Error(hex);
          expect(hsvToHex(hsv)).toBe(hex);
        }
  });

  it("keeps the shown hue for grays and the hue and saturation for black", () => {
    const shown = { h: 200, s: 0.6, v: 0.5 };
    expect(hsvFrom("#808080", shown)).toEqual({ h: 200, s: 0, v: 128 / 255 });
    expect(hsvFrom("#000000", shown)).toEqual({ h: 200, s: 0.6, v: 0 });
    expect(hsvFrom("#ff0000", shown)).toEqual({ h: 0, s: 1, v: 1 });
    expect(hsvFrom("#12", shown)).toBe(shown);
  });
});
