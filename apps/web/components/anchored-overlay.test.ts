// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { placeOverlay, visibleFrame } from "./anchored-overlay";

const box = (top: number, right: number, bottom: number, left: number) => ({
  top,
  right,
  bottom,
  left,
});

describe("placeOverlay", () => {
  it("opens below the field, aligned to its start, when the list fits", () => {
    const placed = placeOverlay(
      box(100, 300, 140, 100),
      { width: 200, height: 120 },
      box(0, 800, 600, 0),
      "start",
      4,
    );
    expect(placed).toMatchObject({
      top: 144,
      left: 100,
      width: 200,
      scroll: false,
    });
  });

  it("flips above the field when the viewport would cut the list off", () => {
    const placed = placeOverlay(
      box(500, 300, 540, 100),
      { width: 200, height: 180 },
      box(0, 800, 600, 0),
      "start",
      4,
    );
    expect(placed.top).toBe(316);
    expect(placed.scroll).toBe(false);
    expect(placed.top + 180).toBeLessThanOrEqual(500);
  });

  it("shifts an end-aligned panel back inside the frame", () => {
    const placed = placeOverlay(
      box(100, 390, 140, 360),
      { width: 200, height: 40 },
      box(8, 300, 600, 8),
      "end",
      8,
    );
    expect(placed.left).toBe(100);
    expect(placed.left + placed.width).toBe(300);
  });

  it("scrolls the list on the larger side when neither side can show it", () => {
    const placed = placeOverlay(
      box(80, 200, 120, 20),
      { width: 160, height: 300 },
      box(0, 400, 200, 0),
      "start",
      4,
    );
    expect(placed).toMatchObject({
      top: 124,
      maxHeight: 76,
      scroll: true,
    });
  });
});

describe("visibleFrame", () => {
  const rect = (top: number, bottom: number) => ({
    x: 0,
    y: top,
    top,
    right: 390,
    bottom,
    left: 0,
    width: 390,
    height: bottom - top,
    toJSON() {
      return {};
    },
  });

  afterEach(() => {
    document.body.replaceChildren();
    Reflect.deleteProperty(document, "elementsFromPoint");
  });

  it("stops the frame above a fixed footer and below a sticky top bar", () => {
    viWidth(390, 800);
    const bar = document.createElement("div");
    const footer = document.createElement("div");
    bar.style.position = "sticky";
    footer.style.position = "fixed";
    bar.getBoundingClientRect = () => rect(0, 52);
    footer.getBoundingClientRect = () => rect(700, 800);
    document.body.appendChild(bar);
    document.body.appendChild(footer);
    document.elementsFromPoint = (x, y) => {
      void x;
      if (y < 60) return [bar];
      if (y > 690) return [footer];
      return [];
    };
    const frame = visibleFrame(null);
    expect(frame.top).toBe(60);
    expect(frame.bottom).toBe(692);
  });
});

function viWidth(width: number, height: number) {
  Object.defineProperty(window, "innerWidth", {
    configurable: true,
    value: width,
  });
  Object.defineProperty(window, "innerHeight", {
    configurable: true,
    value: height,
  });
}
