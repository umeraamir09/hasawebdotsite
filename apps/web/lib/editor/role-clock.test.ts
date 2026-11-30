import { createEmptyDraft, type DraftDoc, draftSchema } from "@hasaweb/schema";
import { describe, expect, it } from "vitest";
import {
  timeZoneOptions,
  withClock,
  withRoleAdded,
  withRoleMoved,
  withRoleRemoved,
  withTimeZone,
} from "./role-clock";

const draft = (profile: Partial<DraftDoc["profile"]> = {}): DraftDoc => {
  const empty = createEmptyDraft({
    themeId: "leaf",
    fontId: "dm-sans",
    colorMode: "system",
  });
  return { ...empty, profile: { ...empty.profile, ...profile } };
};

describe("roles", () => {
  it("adds empty roles up to five", () => {
    let current = draft();
    for (let count = 1; count <= 5; count++) {
      const next = withRoleAdded(current);
      expect(next?.profile.roles).toHaveLength(count);
      current = next ?? current;
    }
    expect(withRoleAdded(current)).toBeNull();
    expect(draftSchema.safeParse(current).success).toBe(true);
  });
  it("moves a role within the list only", () => {
    const current = draft({ roles: ["a", "b", "c"] });
    expect(withRoleMoved(current, 0, 1)?.profile.roles).toEqual([
      "b",
      "a",
      "c",
    ]);
    expect(withRoleMoved(current, 2, -1)?.profile.roles).toEqual([
      "a",
      "c",
      "b",
    ]);
    expect(withRoleMoved(current, 0, -1)).toBeNull();
    expect(withRoleMoved(current, 2, 1)).toBeNull();
  });
  it("removes a role and drops the list when it empties", () => {
    expect(
      withRoleRemoved(draft({ roles: ["a", "b"] }), 0).profile.roles,
    ).toEqual(["b"]);
    expect("roles" in withRoleRemoved(draft({ roles: ["a"] }), 0).profile).toBe(
      false,
    );
  });
});

describe("clock", () => {
  it("turns on only with a time zone", () => {
    expect(withClock(draft(), true).profile.clock).toBeUndefined();
    expect(
      withClock(draft({ timeZone: "Asia/Karachi" }), true).profile.clock,
    ).toBe(true);
  });
  it("turns off when the time zone is cleared", () => {
    const cleared = withTimeZone(
      draft({ timeZone: "Asia/Karachi", clock: true }),
      null,
    );
    expect(cleared.profile.timeZone).toBeUndefined();
    expect(cleared.profile.clock).toBeUndefined();
    expect(
      withTimeZone(draft({ clock: true, timeZone: "UTC" }), "Europe/Berlin")
        .profile,
    ).toMatchObject({ clock: true, timeZone: "Europe/Berlin" });
  });
  it("lists UTC and keeps a saved zone the browser lacks", () => {
    const options = timeZoneOptions("Etc/Unknown_Zone");
    expect(options).toContain("UTC");
    expect(options).toContain("Etc/Unknown_Zone");
    expect(options).toContain("Asia/Karachi");
  });
});
