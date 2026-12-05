// @vitest-environment jsdom
import type { DraftDoc } from "@hasaweb/schema";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createStore } from "zustand/vanilla";
import { completeDraft } from "../../../packages/schema/src/fixtures.test-support";
import type { DraftController } from "../lib/draft/controller";
import {
  AppearanceControls,
  withGraphTheme,
  withModeToggle,
} from "./appearance-controls";

// jsdom has no FontFace; the tiles' faces load only in a browser.
vi.mock("../lib/editor/catalog-fonts", async (original) => ({
  ...(await original<typeof import("../lib/editor/catalog-fonts")>()),
  loadCatalogFont: () => {},
}));

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | undefined;
let host: HTMLElement | undefined;
afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  root = undefined;
  host = undefined;
});

function render(appearance: DraftDoc["appearance"]) {
  const draft = { ...completeDraft(), appearance };
  const store = createStore(() => ({
    working: draft,
    suspended: false,
    error: null as string | null,
  }));
  const update = vi.fn((next: DraftDoc) => store.setState({ working: next }));
  const controller = { store, update } as unknown as DraftController;
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  act(() => root?.render(<AppearanceControls controller={controller} />));
  const saved = () => store.getState().working.appearance;
  return { host, update, saved };
}
const radio = (value: string) =>
  host?.querySelector<HTMLInputElement>(`input[type=radio][value="${value}"]`);
const setValue = (input: HTMLInputElement, value: string) => {
  const setter = Object.getOwnPropertyDescriptor(
    HTMLInputElement.prototype,
    "value",
  )?.set;
  setter?.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
};

describe("Style panel", () => {
  const preset = {
    themeId: "violet",
    fontId: "lora",
    colorMode: "dark",
  } as const;

  it("offers the six presets, Custom and the three fonts", () => {
    const { host } = render(preset);
    expect(
      [...host.querySelectorAll<HTMLInputElement>("input[type=radio]")].map(
        (input) => input.value,
      ),
    ).toEqual([
      "leaf",
      "violet",
      "clay",
      "matcha",
      "strawberry",
      "coffee",
      "custom",
      "dm-sans",
      "manrope",
      "lora",
    ]);
    expect(radio("violet")?.checked).toBe(true);
    expect(host.querySelector("[aria-label='Custom color']")).toBeNull();
  });

  it("starts a custom color from the preset and resets to that preset", () => {
    const { host, saved } = render(preset);
    act(() => radio("custom")?.click());
    // Violet's accent is a dark color, so it becomes a dark page.
    expect(saved()).toEqual({
      ...preset,
      customColor: "#7934ad",
      colorMode: "dark",
    });
    expect(radio("custom")?.checked).toBe(true);
    expect(radio("violet")?.checked).toBe(false);

    const trigger = host.querySelector<HTMLButtonElement>(
      "button[aria-haspopup=dialog]",
    );
    expect(trigger?.textContent).toBe("Pick a color #7934AD");
    act(() => trigger?.click());
    const hex = host.querySelector<HTMLInputElement>(
      "input[aria-label='Hex color']",
    );
    if (!hex) throw new Error("hex field");
    // A partial value stays local; a full one saves in lowercase.
    act(() => setValue(hex, "#285A"));
    expect(saved().customColor).toBe("#7934ad");
    expect(hex.getAttribute("aria-invalid")).toBe("true");
    act(() => setValue(hex, "285ACB"));
    expect(saved().customColor).toBe("#285acb");
    // A light color shows its light page.
    act(() => setValue(hex, "#FFFF00"));
    expect(saved()).toMatchObject({
      customColor: "#ffff00",
      colorMode: "light",
    });

    act(() =>
      host
        .querySelector<HTMLButtonElement>(
          "button[aria-label='Reset to Violet']",
        )
        ?.click(),
    );
    expect(saved()).toEqual({ ...preset, colorMode: "light" });
    expect(radio("violet")?.checked).toBe(true);
  });

  it("choosing a preset drops the custom color", () => {
    const { saved } = render({ ...preset, customColor: "#285acb" });
    act(() => radio("clay")?.click());
    expect(saved()).toEqual({ ...preset, themeId: "clay" });
  });

  it("shows the generated pair with no adjustment notes", () => {
    const { host } = render({
      ...preset,
      colorMode: "light",
      customColor: "#ffff00",
    });
    const samples = [
      ...host.querySelectorAll<HTMLElement>(".style-custom-mode"),
    ];
    expect(samples.map((sample) => sample.textContent)).toEqual([
      "AaLight",
      "AaDark",
    ]);
    expect(samples[0]?.style.getPropertyValue("--sample-page")).toBe("#ffff00");
    expect(samples[0]?.dataset.shown).toBe("true");
    expect(samples[1]?.dataset.shown).toBeUndefined();
    expect(host.querySelector(".style-custom ul")).toBeNull();
    expect(host.textContent).not.toMatch(/contrast|displayable/);
  });

  it("changes the mode with the segmented control", () => {
    const { host, saved } = render(preset);
    const system = [
      ...host.querySelectorAll<HTMLButtonElement>("[role=radio]"),
    ].find((button) => button.textContent === "System");
    act(() => system?.click());
    expect(saved().colorMode).toBe("system");
  });

  it("turns the visitor toggle off with a fixed mode and back on", () => {
    const { host, saved } = render({ ...preset, colorMode: "system" });
    const toggle = host.querySelector<HTMLButtonElement>("[role=switch]");
    const system = () =>
      [...host.querySelectorAll<HTMLButtonElement>("[role=radio]")].find(
        (button) => button.textContent === "System",
      );
    expect(toggle?.getAttribute("aria-checked")).toBe("true");
    expect(system()?.disabled).toBe(false);

    act(() => toggle?.click());
    expect(saved()).toEqual({
      ...preset,
      colorMode: "light",
      modeToggle: false,
    });
    expect(toggle?.getAttribute("aria-checked")).toBe("false");
    expect(system()?.disabled).toBe(true);

    act(() => toggle?.click());
    expect(saved()).toEqual({ ...preset, colorMode: "light" });
    expect(system()?.disabled).toBe(false);
  });

  it("saves graphTheme only while the graph switch is on", () => {
    const { host, saved } = render(preset);
    const label = [...host.querySelectorAll(".style-switch-name")].find(
      (name) => name.textContent === "Color the graph with the theme",
    );
    const toggle = host.querySelector<HTMLButtonElement>(
      `[role=switch][aria-labelledby="${label?.id}"]`,
    );
    expect(toggle?.getAttribute("aria-checked")).toBe("false");
    // The sample shows the four levels the theme would paint.
    expect(host.querySelectorAll(".style-graph-sample > span")).toHaveLength(4);

    act(() => toggle?.click());
    expect(saved()).toEqual({ ...preset, graphTheme: true });
    expect(toggle?.getAttribute("aria-checked")).toBe("true");

    act(() => toggle?.click());
    expect(saved()).toEqual(preset);
    expect(saved()).not.toHaveProperty("graphTheme");
    expect(toggle?.getAttribute("aria-checked")).toBe("false");
  });

  it("keeps graphTheme across theme, custom color and mode changes", () => {
    const on = withGraphTheme(preset, true);
    const { saved } = render(on);
    act(() => radio("leaf")?.click());
    expect(saved()).toEqual({ ...on, themeId: "leaf" });
    act(() => radio("custom")?.click());
    expect(saved()).toMatchObject({
      graphTheme: true,
      customColor: expect.stringMatching(/^#/),
    });
    expect(withGraphTheme({ ...preset, graphTheme: true }, false)).toEqual(
      preset,
    );
  });

  it("fixes a custom color's own mode when the toggle goes off", () => {
    const base = { ...preset, colorMode: "system" as const };
    expect(withModeToggle({ ...base, customColor: "#1a1b4b" }, false)).toEqual({
      ...base,
      customColor: "#1a1b4b",
      colorMode: "dark",
      modeToggle: false,
    });
    expect(withModeToggle({ ...preset, modeToggle: false }, false)).toEqual({
      ...preset,
      modeToggle: false,
    });
  });
});
