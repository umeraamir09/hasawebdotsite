// @vitest-environment jsdom
import { customPaletteProperties } from "@hasaweb/theme/palette";
import { describe, expect, it } from "vitest";
import {
  appearanceAttributes,
  applyAppearance,
  clearAppearance,
  DEFAULT_APPEARANCE,
  displayAppearance,
} from "./appearance";
import { applyStoredMode, COLOR_MODE_KEY, installSite } from "./site";

describe("custom color appearance", () => {
  it("projects a valid seed in lowercase and drops an invalid one", () => {
    expect(
      displayAppearance({ ...DEFAULT_APPEARANCE, customColor: "#4285FA" }),
    ).toEqual({ ...DEFAULT_APPEARANCE, customColor: "#4285fa" });
    expect(
      displayAppearance({ ...DEFAULT_APPEARANCE, customColor: "#4285" }),
    ).toEqual(DEFAULT_APPEARANCE);
  });

  it("sets both generated modes on the document and clears them on reset", () => {
    const root = document.documentElement;
    applyAppearance(root, { ...DEFAULT_APPEARANCE, customColor: "#4285fa" });
    expect(root.getAttribute("data-custom-color")).toBe("#4285fa");
    const properties = customPaletteProperties("#4285fa");
    for (const [name, value] of properties)
      expect(root.style.getPropertyValue(name)).toBe(value);

    applyAppearance(root, DEFAULT_APPEARANCE);
    expect(root.hasAttribute("data-custom-color")).toBe(false);
    expect(root.hasAttribute("style")).toBe(false);
    expect(root.getAttribute("data-theme")).toBe(DEFAULT_APPEARANCE.themeId);

    applyAppearance(root, { ...DEFAULT_APPEARANCE, customColor: "#123abc" });
    clearAppearance(root);
    expect(root.getAttributeNames()).toEqual([]);
  });
});

describe("theme graph colors", () => {
  it("sets data-graph-theme only while graphTheme is on", () => {
    const themed = displayAppearance({
      ...DEFAULT_APPEARANCE,
      graphTheme: true,
    });
    expect(themed).toEqual({ ...DEFAULT_APPEARANCE, graphTheme: true });
    expect(appearanceAttributes(themed)["data-graph-theme"]).toBe("on");
    expect(appearanceAttributes(DEFAULT_APPEARANCE)).not.toHaveProperty(
      "data-graph-theme",
    );
    const root = document.documentElement;
    applyAppearance(root, themed);
    expect(root.dataset.graphTheme).toBe("on");
    applyAppearance(root, DEFAULT_APPEARANCE);
    expect(root.hasAttribute("data-graph-theme")).toBe(false);
    applyAppearance(root, themed);
    clearAppearance(root);
    expect(root.getAttributeNames()).toEqual([]);
  });
});

describe("visitor light/dark switch", () => {
  it("marks a fixed mode on the document only when the switch is off", () => {
    expect(
      displayAppearance({ ...DEFAULT_APPEARANCE, modeToggle: true }),
    ).toEqual(DEFAULT_APPEARANCE);
    const locked = displayAppearance({
      ...DEFAULT_APPEARANCE,
      colorMode: "dark",
      modeToggle: false,
    });
    expect(appearanceAttributes(locked)["data-mode-toggle"]).toBe("off");
    expect(appearanceAttributes(DEFAULT_APPEARANCE)).not.toHaveProperty(
      "data-mode-toggle",
    );
    const root = document.documentElement;
    applyAppearance(root, locked);
    expect(root.dataset.modeToggle).toBe("off");
    applyAppearance(root, DEFAULT_APPEARANCE);
    expect(root.hasAttribute("data-mode-toggle")).toBe(false);
    clearAppearance(root);
  });

  it("ignores a stored choice and the button while the mode is fixed", () => {
    const root = document.documentElement;
    localStorage.setItem(COLOR_MODE_KEY, "light");
    applyAppearance(root, {
      ...DEFAULT_APPEARANCE,
      colorMode: "dark",
      modeToggle: false,
    });
    applyStoredMode(document);
    expect(root.dataset.colorMode).toBeUndefined();
    // jsdom has no matchMedia; the page follows no system preference here.
    window.matchMedia = ((query: string) => ({
      matches: false,
      media: query,
      addEventListener() {},
      removeEventListener() {},
    })) as unknown as typeof window.matchMedia;
    const host = document.createElement("div");
    host.innerHTML = '<button type="button" data-theme-toggle=""></button>';
    document.body.append(host);
    const cleanup = installSite(host);
    expect(root.dataset.colorMode).toBe("dark");
    host.querySelector("button")?.click();
    expect(root.dataset.colorMode).toBe("dark");
    expect(localStorage.getItem(COLOR_MODE_KEY)).toBe("light");
    cleanup();

    // With the switch on, the stored choice wins again.
    applyAppearance(root, { ...DEFAULT_APPEARANCE, colorMode: "dark" });
    applyStoredMode(document);
    expect(root.dataset.colorMode).toBe("light");
    host.remove();
    localStorage.clear();
    clearAppearance(root);
    delete root.dataset.colorMode;
  });
});
