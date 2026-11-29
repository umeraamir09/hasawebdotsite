import { useSyncExternalStore } from "react";

// The name a visitor types into either address field. Both fields, the
// tapes, the street sign and the postcard read it, so the page writes the
// visitor into the town as they type. It stays in memory; only Start
// building stores it (see lib/address-suggestion).

let current = "";
const listeners = new Set<() => void>();

export function setTypedName(value: string) {
  if (value === current) return;
  current = value;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useTypedName() {
  return useSyncExternalStore(
    subscribe,
    () => current,
    () => "",
  );
}

/** The typed name as an address label: lowercase letters, digits, hyphens. */
export function displayName(value: string, fallback = "yourname") {
  const name = value
    .trim()
    .toLowerCase()
    .replace(/\.hasaweb\.site$/, "")
    .replace(/[^a-z0-9-]/g, "")
    .slice(0, 30);
  return name || fallback;
}
