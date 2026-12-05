// @vitest-environment jsdom
import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { hsvToHex } from "../../lib/editor/color";
import { ColorPicker } from "./color-picker";

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | undefined;
let host: HTMLElement | undefined;
// jsdom has no layout or pointer capture: every plane is 100 by 100 at the
// origin, and a pointer is captured from pointerdown to pointerup.
let captured = false;
beforeEach(() => {
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue(
    new DOMRect(0, 0, 100, 100),
  );
  Element.prototype.setPointerCapture = () => {
    captured = true;
  };
  Element.prototype.hasPointerCapture = () => captured;
});
afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  root = undefined;
  host = undefined;
  captured = false;
  vi.restoreAllMocks();
  vi.useRealTimers();
});

// Saves go back in as the value, like the draft controller does.
function Harness({
  initial,
  onChange,
  setter,
}: {
  initial: string;
  onChange(hex: string): void;
  setter: { current?: (hex: string) => void };
}) {
  const [value, setValue] = useState(initial);
  setter.current = setValue;
  return (
    <ColorPicker
      label="Pick a color"
      value={value}
      onChange={(hex) => {
        onChange(hex);
        setValue(hex);
      }}
    >
      {(shown) => <output>{shown}</output>}
    </ColorPicker>
  );
}

function render(value: string) {
  const onChange = vi.fn();
  const setter: { current?: (hex: string) => void } = {};
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  act(() =>
    root?.render(
      <Harness initial={value} onChange={onChange} setter={setter} />,
    ),
  );
  const draw = (next: string) => act(() => setter.current?.(next));
  const trigger = host.querySelector<HTMLButtonElement>("button");
  if (!trigger) throw new Error("trigger");
  act(() => trigger.click());
  const slider = (name: string) => {
    const element = host?.querySelector<HTMLElement>(
      `[role=slider][aria-label="${name}"]`,
    );
    if (!element) throw new Error(name);
    return element;
  };
  const live = () => host?.querySelector("output")?.textContent;
  return { trigger, onChange, draw, slider, live };
}
const key = (element: HTMLElement, name: string, shiftKey = false) =>
  act(() =>
    element.dispatchEvent(
      new KeyboardEvent("keydown", { key: name, shiftKey, bubbles: true }),
    ),
  );
const pointer = (element: HTMLElement, type: string, x: number, y: number) => {
  act(() =>
    element.dispatchEvent(
      new MouseEvent(type, { clientX: x, clientY: y, bubbles: true }),
    ),
  );
  if (type === "pointerup") captured = false;
};

describe("ColorPicker", () => {
  it("opens on the area with both axes and the hue announced", () => {
    const { trigger, slider } = render("#ff0000");
    expect(trigger.textContent).toBe("Pick a color #FF0000");
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    expect(document.activeElement).toBe(slider("Color"));
    expect(slider("Color").getAttribute("aria-valuetext")).toBe(
      "Saturation 100%, brightness 100%",
    );
    expect(slider("Hue").getAttribute("aria-valuenow")).toBe("0");
  });

  it("steps with arrow keys and saves once after a pause", () => {
    vi.useFakeTimers();
    const { onChange, slider, live, trigger } = render("#ff0000");
    key(slider("Color"), "ArrowLeft");
    key(slider("Color"), "ArrowDown", true);
    expect(slider("Color").getAttribute("aria-valuetext")).toBe(
      "Saturation 99%, brightness 90%",
    );
    const expected = hsvToHex({ h: 0, s: 0.99, v: 0.9 });
    expect(live()).toBe(expected);
    expect(trigger.textContent).toContain(expected.toUpperCase());
    expect(onChange).not.toHaveBeenCalled();

    key(slider("Hue"), "ArrowRight", true);
    expect(slider("Hue").getAttribute("aria-valuenow")).toBe("10");
    act(() => vi.advanceTimersByTime(400));
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith(hsvToHex({ h: 10, s: 0.99, v: 0.9 }));
  });

  it("saves a pending key step when Escape closes it", () => {
    vi.useFakeTimers();
    const { onChange, slider, trigger } = render("#ff0000");
    key(slider("Hue"), "End");
    key(slider("Hue"), "Home");
    key(slider("Hue"), "ArrowUp");
    key(slider("Hue"), "Escape");
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith(hsvToHex({ h: 1, s: 1, v: 1 }));
    act(() => vi.advanceTimersByTime(1000));
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it("shows a drag at once and saves it on release", () => {
    const { onChange, slider, live } = render("#ff0000");
    const area = slider("Color");
    pointer(area, "pointerdown", 50, 50);
    pointer(area, "pointermove", 20, 80);
    expect(live()).toBe(hsvToHex({ h: 0, s: 0.2, v: 0.2 }));
    expect(onChange).not.toHaveBeenCalled();
    pointer(area, "pointerup", 30, 140);
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith(hsvToHex({ h: 0, s: 0.3, v: 0 }));

    const hue = slider("Hue");
    pointer(hue, "pointerdown", 50, 8);
    pointer(hue, "pointerup", 50, 8);
    expect(hue.getAttribute("aria-valuenow")).toBe("180");
    // The color is black, so only the hue moved and nothing new is saved.
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(slider("Color").getAttribute("aria-valuetext")).toBe(
      "Saturation 30%, brightness 0%",
    );
  });

  it("follows a color set elsewhere and keeps its hue for a gray", () => {
    vi.useFakeTimers();
    const { draw, slider, live, onChange } = render("#ff0000");
    key(slider("Hue"), "PageUp");
    draw("#808080");
    // The newer color wins over the pending key step.
    act(() => vi.advanceTimersByTime(400));
    expect(live()).toBe("#808080");
    expect(slider("Hue").getAttribute("aria-valuenow")).toBe("10");
    draw("#0000ff");
    expect(slider("Hue").getAttribute("aria-valuenow")).toBe("240");
    expect(onChange).not.toHaveBeenCalled();
  });
});
