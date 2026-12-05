// @vitest-environment jsdom
import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MonthField } from "./index";

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | undefined;
let host: HTMLElement | undefined;
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 11, 5));
});
afterEach(() => {
  vi.useRealTimers();
  act(() => root?.unmount());
  host?.remove();
  root = undefined;
  host = undefined;
});

const sent: string[] = [];
function Harness({
  initial = "",
  min,
  max,
  error,
}: {
  initial?: string;
  min?: string;
  max?: string;
  error?: string;
}) {
  const [value, setValue] = useState(initial);
  return (
    <MonthField
      label="End date"
      value={value}
      min={min}
      max={max}
      error={error}
      onChange={(next) => {
        sent.push(next);
        setValue(next);
      }}
    />
  );
}
function render(node: React.ReactNode) {
  sent.length = 0;
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  act(() => root?.render(node));
}
const input = () => {
  const found = document.querySelector<HTMLInputElement>("input");
  if (!found) throw new Error("No input");
  return found;
};
function type(text: string) {
  const field = input();
  act(() => field.focus());
  act(() => {
    const set = Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value",
    )?.set;
    set?.call(field, text);
    field.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
function key(name: string) {
  act(() => {
    document.activeElement?.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: name,
        bubbles: true,
        cancelable: true,
      }),
    );
  });
}
const calendar = () => {
  const found = document.querySelector<HTMLButtonElement>(
    'button[aria-label="Choose month for End date"]',
  );
  if (!found) throw new Error("No calendar button");
  return found;
};
const open = () => act(() => calendar().click());
const cell = (name: string) => {
  const found = document.querySelector<HTMLButtonElement>(
    `.wb-month-cell[aria-label="${name}"]`,
  );
  if (!found) throw new Error(`No month ${name}`);
  return found;
};
const focused = () => document.activeElement?.getAttribute("aria-label");

describe("MonthField text", () => {
  it("shows a stored month by name", () => {
    render(<Harness initial="2024-05" />);
    expect(input().value).toBe("May 2024");
    expect(document.querySelector("label")?.textContent).toBe("End date");
  });

  it.each([
    ["2024-05", "2024-05"],
    ["May 2024", "2024-05"],
    ["may 24", "2024-05"],
    ["05/2024", "2024-05"],
  ])("reads %j as %s", (text, month) => {
    render(<Harness />);
    type(text);
    expect(sent.at(-1)).toBe(month);
  });

  it("keeps what the owner typed while the field has focus, then shows the name", () => {
    render(<Harness />);
    type("2024-05");
    expect(input().value).toBe("2024-05");
    act(() => input().blur());
    expect(input().value).toBe("May 2024");
  });

  it("sends text that is not a month as typed and clears to empty", () => {
    render(<Harness initial="2024-05" />);
    type("ma");
    expect(sent.at(-1)).toBe("ma");
    type("");
    expect(sent.at(-1)).toBe("");
  });

  it("marks the field invalid and describes it with the error", () => {
    render(<Harness error="Add an end date." />);
    expect(input().getAttribute("aria-invalid")).toBe("true");
    const note = document.getElementById(
      input().getAttribute("aria-describedby") ?? "",
    );
    expect(note?.textContent).toBe("Add an end date.");
  });
});

describe("MonthField picker", () => {
  it("opens on the stored month and marks it", () => {
    render(<Harness initial="2024-05" />);
    open();
    expect(
      document.querySelector('[role="dialog"]')?.getAttribute("aria-label"),
    ).toBe("End date month");
    expect(document.querySelector(".wb-month-year")?.textContent).toBe("2024");
    expect(focused()).toBe("May 2024");
    expect(cell("May 2024").getAttribute("aria-pressed")).toBe("true");
    expect(cell("April 2024").getAttribute("aria-pressed")).toBe("false");
  });

  it("opens on the current month when nothing is stored and marks it", () => {
    render(<Harness />);
    open();
    expect(focused()).toBe("December 2026");
    expect(cell("December 2026").getAttribute("aria-current")).toBe("date");
  });

  it("moves with the arrow keys across years and keeps one tab stop", () => {
    render(<Harness initial="2024-01" />);
    open();
    key("ArrowLeft");
    expect(focused()).toBe("December 2023");
    expect(
      document.querySelectorAll('.wb-month-cell[tabindex="0"]'),
    ).toHaveLength(1);
    key("ArrowRight");
    expect(focused()).toBe("January 2024");
    key("ArrowDown");
    expect(focused()).toBe("April 2024");
    key("ArrowUp");
    expect(focused()).toBe("January 2024");
  });

  it("jumps with Home, End, PageUp and PageDown", () => {
    render(<Harness initial="2024-05" />);
    open();
    key("End");
    expect(focused()).toBe("December 2024");
    key("Home");
    expect(focused()).toBe("January 2024");
    key("PageDown");
    expect(focused()).toBe("January 2025");
    key("PageUp");
    key("PageUp");
    expect(focused()).toBe("January 2023");
    expect(document.querySelector(".wb-month-year")?.textContent).toBe("2023");
  });

  it("steps the year with the buttons", () => {
    render(<Harness initial="2024-05" />);
    open();
    act(() =>
      document
        .querySelector<HTMLButtonElement>('button[aria-label="Next year"]')
        ?.click(),
    );
    expect(document.querySelector(".wb-month-year")?.textContent).toBe("2025");
    act(() => cell("March 2025").click());
    expect(sent.at(-1)).toBe("2025-03");
  });

  it("picks with Enter, closes and returns focus to the field", () => {
    render(<Harness initial="2024-05" />);
    open();
    key("ArrowRight");
    act(() => cell("June 2024").click());
    expect(sent.at(-1)).toBe("2024-06");
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(document.activeElement).toBe(input());
    expect(input().value).toBe("Jun 2024");
  });

  it("closes on Escape back to the calendar button", () => {
    render(<Harness initial="2024-05" />);
    open();
    key("Escape");
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(document.activeElement).toBe(calendar());
  });

  it("disables months before min", () => {
    render(<Harness initial="2024-05" min="2024-03" />);
    open();
    expect(cell("February 2024").getAttribute("aria-disabled")).toBe("true");
    expect(cell("March 2024").getAttribute("aria-disabled")).toBeNull();
    act(() => cell("February 2024").click());
    expect(sent).toEqual([]);
    expect(document.querySelector('[role="dialog"]')).not.toBeNull();
    act(() => cell("March 2024").click());
    expect(sent).toEqual(["2024-03"]);
  });
});

describe("MonthField limits and year list", () => {
  const yearButton = () => {
    const found = document.querySelector<HTMLButtonElement>(".wb-month-year");
    if (!found) throw new Error("No year button");
    return found;
  };
  const option = (year: number) => {
    const found = document.querySelector<HTMLElement>(
      `.wb-month-year-option[data-year="${year}"]`,
    );
    if (!found) throw new Error(`No year ${year}`);
    return found;
  };

  it("disables months after max and stops at its year", () => {
    render(<Harness initial="2026-05" max="2026-07" />);
    open();
    expect(cell("July 2026").getAttribute("aria-disabled")).toBeNull();
    expect(cell("August 2026").getAttribute("aria-disabled")).toBe("true");
    act(() => cell("August 2026").click());
    expect(sent).toEqual([]);
    const next = document.querySelector<HTMLButtonElement>(
      'button[aria-label="Next year"]',
    );
    expect(next?.disabled).toBe(true);
    key("PageDown");
    expect(focused()).toBe("May 2026");
  });

  it("opens the current month, not a later one, when max is earlier than today", () => {
    render(<Harness max="2026-10" />);
    open();
    expect(focused()).toBe("October 2026");
  });

  it("opens a year list from the year, newest first, on the selected year", () => {
    render(<Harness initial="1994-03" max="2026-12" />);
    open();
    expect(yearButton().getAttribute("aria-expanded")).toBe("false");
    act(() => yearButton().click());
    expect(yearButton().getAttribute("aria-expanded")).toBe("true");
    const years = [
      ...document.querySelectorAll<HTMLElement>(".wb-month-year-option"),
    ].map((item) => Number(item.dataset.year));
    expect(years[0]).toBe(2026);
    expect(years.at(-1)).toBe(1900);
    expect(option(1994).getAttribute("aria-selected")).toBe("true");
    expect(document.activeElement).toBe(option(1994));
  });

  it("moves through years with the keys and picks one back into the month grid", () => {
    render(<Harness initial="1994-03" max="2026-12" />);
    open();
    act(() => yearButton().click());
    key("ArrowUp");
    expect(document.activeElement).toBe(option(1995));
    key("PageDown");
    expect(document.activeElement).toBe(option(1985));
    key("Home");
    expect(document.activeElement).toBe(option(2026));
    key("End");
    expect(document.activeElement).toBe(option(1900));
    key("ArrowUp");
    act(() => option(1901).click());
    expect(document.querySelector(".wb-month-year-option")).toBeNull();
    expect(yearButton().textContent).toBe("1901");
    expect(focused()).toBe("March 1901");
    act(() => cell("May 1901").click());
    expect(sent.at(-1)).toBe("1901-05");
  });

  it("closes the year list on Escape without closing the picker", () => {
    render(<Harness initial="2024-05" />);
    open();
    act(() => yearButton().click());
    key("Escape");
    expect(document.querySelector(".wb-month-year-option")).toBeNull();
    expect(document.querySelector('[role="dialog"]')).not.toBeNull();
    expect(document.activeElement).toBe(yearButton());
    key("Escape");
    expect(document.querySelector('[role="dialog"]')).toBeNull();
  });
});
