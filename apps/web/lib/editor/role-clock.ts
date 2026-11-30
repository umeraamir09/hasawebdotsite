import { type DraftDoc, ROLES_MAX, timeZoneSchema } from "@hasaweb/schema";
import { z } from "zod";

type Profile = DraftDoc["profile"];
const withProfile = (draft: DraftDoc, profile: Profile): DraftDoc => ({
  ...draft,
  profile,
});
function withRoles(draft: DraftDoc, roles: string[]): DraftDoc {
  const { roles: _previous, ...profile } = draft.profile;
  return withProfile(draft, roles.length ? { ...profile, roles } : profile);
}

/** Adds an empty role at the end, or returns null at the limit. */
export function withRoleAdded(draft: DraftDoc): DraftDoc | null {
  const roles = draft.profile.roles ?? [];
  if (roles.length >= ROLES_MAX) return null;
  return withRoles(draft, [...roles, ""]);
}

export function withRoleRemoved(draft: DraftDoc, index: number): DraftDoc {
  return withRoles(
    draft,
    (draft.profile.roles ?? []).filter((_, at) => at !== index),
  );
}

/** Moves a role by `offset` places, or returns null past either end. */
export function withRoleMoved(
  draft: DraftDoc,
  index: number,
  offset: -1 | 1,
): DraftDoc | null {
  const roles = [...(draft.profile.roles ?? [])];
  const target = index + offset;
  const role = roles[index];
  if (role === undefined || target < 0 || target >= roles.length) return null;
  roles.splice(index, 1);
  roles.splice(target, 0, role);
  return withRoles(draft, roles);
}

/** Sets the zone. Clearing it also turns the clock off. */
export function withTimeZone(draft: DraftDoc, zone: string | null): DraftDoc {
  const { timeZone: _zone, clock, ...profile } = draft.profile;
  if (zone === null) return withProfile(draft, profile);
  return withProfile(draft, {
    ...profile,
    timeZone: zone,
    ...(clock === undefined ? {} : { clock }),
  });
}

/** The clock can only turn on with a time zone set. */
export function withClock(draft: DraftDoc, on: boolean): DraftDoc {
  if (on && !draft.profile.timeZone) return draft;
  return withProfile(draft, { ...draft.profile, clock: on });
}

/**
 * The zones this browser knows, sorted, with UTC and the saved zone kept even
 * when the browser's list leaves them out.
 */
export function timeZoneOptions(current: string | undefined): string[] {
  const known =
    typeof Intl.supportedValuesOf === "function"
      ? Intl.supportedValuesOf("timeZone")
      : [];
  const zones = new Set(["UTC", ...known]);
  if (current) zones.add(current);
  return [...zones].sort((left, right) => left.localeCompare(right));
}

const suggestionSchema = z.strictObject({
  timeZone: timeZoneSchema.nullable(),
});

/**
 * Asks the jobs Worker for the zone of a location. The Worker calls the
 * geocoding service, so the location never goes from this browser to a third
 * party. Null means no match.
 */
export async function suggestTimeZone({
  ownerId,
  location,
  signal,
}: {
  ownerId: string;
  location: string;
  signal: AbortSignal;
}): Promise<string | null> {
  const response = await fetch("/api/owner/time-zone", {
    method: "POST",
    cache: "no-store",
    headers: {
      "Content-Type": "application/json",
      "X-Expected-Owner-Id": ownerId,
    },
    body: JSON.stringify({ location }),
    signal,
  });
  if (!response.ok) throw new Error("Time zone lookup unavailable");
  return suggestionSchema.parse(await response.json()).timeZone;
}
