// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { AccountOpening } from "./account-opening";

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

function render(label?: string) {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  act(() => {
    root?.render(label ? <AccountOpening label={label} /> : <AccountOpening />);
  });
}

describe("account opening", () => {
  it("shows the landing house and announces the wait", () => {
    render();
    expect(host?.querySelector("[role=status]")?.textContent).toBe(
      "Opening your account...",
    );
    expect(host?.querySelector("img")?.getAttribute("src")).toBe(
      "/landing/town/s_house.webp",
    );
    expect(host?.querySelector("img")?.getAttribute("alt")).toBe("");
  });

  it("announces the editor wait with the same mark", () => {
    render("Opening your editor...");
    expect(host?.querySelector("[role=status]")?.textContent).toBe(
      "Opening your editor...",
    );
    expect(host?.textContent).toContain("hasaweb.site");
  });
});
