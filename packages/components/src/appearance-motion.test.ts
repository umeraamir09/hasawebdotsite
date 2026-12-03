// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { withAppearanceTransition } from "./appearance-motion";

function motion(reduce: boolean) {
  window.matchMedia = ((query: string) => ({
    matches: reduce && query === "(prefers-reduced-motion: reduce)",
    addEventListener() {},
    removeEventListener() {},
  })) as unknown as typeof window.matchMedia;
}

describe("withAppearanceTransition", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    document.documentElement.removeAttribute("data-appearance-change");
  });
  afterEach(() => vi.useRealTimers());

  it("marks the root while the change applies, then clears the mark", () => {
    motion(false);
    const root = document.documentElement;
    let during: string | undefined;
    withAppearanceTransition(root, () => {
      during = root.dataset.appearanceChange;
      root.dataset.colorMode = "dark";
    });
    expect(during).toBe("");
    expect(root.dataset.colorMode).toBe("dark");
    expect(root.dataset.appearanceChange).toBe("");
    vi.advanceTimersByTime(500);
    expect(root.dataset.appearanceChange).toBeUndefined();
  });

  it("keeps the mark until the last of two quick changes finishes", () => {
    motion(false);
    const root = document.documentElement;
    withAppearanceTransition(root, () => {});
    vi.advanceTimersByTime(300);
    withAppearanceTransition(root, () => {});
    vi.advanceTimersByTime(300);
    expect(root.dataset.appearanceChange).toBe("");
    vi.advanceTimersByTime(200);
    expect(root.dataset.appearanceChange).toBeUndefined();
  });

  it("applies the change without a mark under reduced motion", () => {
    motion(true);
    const root = document.documentElement;
    let ran = false;
    withAppearanceTransition(root, () => {
      ran = true;
    });
    expect(ran).toBe(true);
    expect(root.dataset.appearanceChange).toBeUndefined();
  });
});
