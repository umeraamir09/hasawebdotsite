// @vitest-environment jsdom
import { createEmptyDraft } from "@hasaweb/schema";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { displayRoleAndClock, type ProfileModel } from "./model";
import { PortfolioProfile } from "./portfolio";
import {
  installSite,
  ROLE_ERASE_MS,
  ROLE_GAP_MS,
  ROLE_HOLD_MS,
  ROLE_TYPE_MS,
} from "./site";

const draftProfile = () =>
  createEmptyDraft({ themeId: "leaf", fontId: "dm-sans", colorMode: "system" })
    .profile;

describe("role and clock projection", () => {
  it("keeps roles with text, in order", () => {
    expect(
      displayRoleAndClock({
        ...draftProfile(),
        roles: ["Developer", "", "  ", "Web Designer"],
      }),
    ).toEqual({ roles: ["Developer", "Web Designer"] });
    expect(displayRoleAndClock({ ...draftProfile(), roles: [" "] })).toEqual(
      {},
    );
  });
  it("shows the clock only when it is on and has a zone", () => {
    const profile = draftProfile();
    expect(
      displayRoleAndClock({ ...profile, clock: true, timeZone: "UTC" }),
    ).toEqual({ clock: { timeZone: "UTC" } });
    expect(displayRoleAndClock({ ...profile, clock: true })).toEqual({});
    expect(
      displayRoleAndClock({ ...profile, clock: false, timeZone: "UTC" }),
    ).toEqual({});
  });
});

let reduced = false;
const listeners = new Set<() => void>();
function mount(profile: ProfileModel) {
  document.body.innerHTML = renderToStaticMarkup(
    <PortfolioProfile profile={profile} />,
  );
  return installSite(document);
}
const baseProfile: ProfileModel = {
  name: "Ada",
  bio: "",
  avatar: { state: "missing" },
  banner: { state: "missing" },
  decoration: "none",
  links: [],
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-11-29T18:26:29.000Z"));
  reduced = false;
  listeners.clear();
  window.matchMedia = ((query: string) => ({
    get matches() {
      return query.includes("reduced-motion") ? reduced : false;
    },
    addEventListener: (_: string, listener: () => void) =>
      listeners.add(listener),
    removeEventListener: (_: string, listener: () => void) =>
      listeners.delete(listener),
  })) as unknown as typeof window.matchMedia;
});
afterEach(() => {
  vi.useRealTimers();
});

describe("role line", () => {
  const line = () => document.querySelector<HTMLElement>(".pf-roles");
  const typed = () => line()?.querySelector(".pf-role-typed")?.textContent;

  it("types each role in and erases it, starting on the first", () => {
    const cleanup = mount({ ...baseProfile, roles: ["Dev", "Web Designer"] });
    expect(line()?.dataset.typing).toBe("");
    expect(typed()).toBe("Dev");
    vi.advanceTimersByTime(ROLE_HOLD_MS);
    expect(typed()).toBe("De");
    vi.advanceTimersByTime(ROLE_ERASE_MS * 2);
    expect(typed()).toBe("");
    vi.advanceTimersByTime(ROLE_ERASE_MS + ROLE_GAP_MS);
    expect(typed()).toBe("W");
    vi.advanceTimersByTime(ROLE_TYPE_MS * 2);
    expect(typed()).toBe("Web");
    // The roles stay in the page for screen readers.
    expect(
      [...document.querySelectorAll(".pf-role")].map(
        (role) => role.textContent,
      ),
    ).toEqual(["Dev", "Web Designer"]);
    cleanup();
    expect(line()?.dataset.typing).toBeUndefined();
    expect(typed()).toBe("");
  });

  it("keeps one role still", () => {
    mount({ ...baseProfile, roles: ["Developer"] });
    expect(line()?.dataset.typing).toBeUndefined();
    expect(line()?.querySelector(".pf-role-typed")).toBeNull();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("shows the first role still under reduced motion", () => {
    reduced = true;
    mount({ ...baseProfile, roles: ["Dev", "Web Designer"] });
    expect(line()?.dataset.typing).toBeUndefined();
    expect(vi.getTimerCount()).toBe(0);
    reduced = false;
    for (const listener of listeners) listener();
    expect(line()?.dataset.typing).toBe("");
    reduced = true;
    for (const listener of listeners) listener();
    expect(line()?.dataset.typing).toBeUndefined();
    expect(typed()).toBe("");
  });
});

describe("local clock", () => {
  const clock = () => document.querySelector<HTMLElement>("[data-clock]");
  // The newest character of each slot; a rolling slot also holds the old one.
  const shown = () =>
    [...(clock()?.querySelectorAll(".pf-clock-slot") ?? [])]
      .map((slot) => slot.lastElementChild?.textContent)
      .join("")
      .replace(/\s/g, " ");

  it("shows the time in the owner's zone and ticks every second", () => {
    const cleanup = mount({
      ...baseProfile,
      location: "Lahore",
      clock: { timeZone: "Asia/Karachi" },
    });
    expect(clock()?.dataset.ready).toBe("");
    expect(shown()).toBe("11:26:29 PM");
    expect(clock()?.querySelector(".pf-sr")?.textContent).toMatch(
      /^11:26\sPM$/,
    );
    vi.advanceTimersByTime(1000);
    expect(shown()).toBe("11:26:30 PM");
    const rolling = clock()?.querySelectorAll("[data-rolling]");
    expect(rolling?.length).toBe(2);
    cleanup();
    expect(clock()?.dataset.ready).toBeUndefined();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("names the zone when there is no location", () => {
    mount({ ...baseProfile, clock: { timeZone: "UTC" } });
    expect(clock()?.hasAttribute("data-zone")).toBe(true);
    expect(shown()).toBe("6:26:29 PM UTC");
  });

  it("swaps digits without rolling under reduced motion", () => {
    reduced = true;
    mount({ ...baseProfile, clock: { timeZone: "UTC" } });
    vi.advanceTimersByTime(1000);
    expect(shown()).toBe("6:26:30 PM UTC");
    expect(clock()?.querySelector("[data-rolling]")).toBeNull();
  });

  it("stays hidden for a zone the browser does not know", () => {
    mount({ ...baseProfile, clock: { timeZone: "Mars/Olympus" } });
    expect(clock()?.dataset.ready).toBeUndefined();
    expect(vi.getTimerCount()).toBe(0);
  });
});
