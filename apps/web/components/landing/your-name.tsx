"use client";

import { displayName, useTypedName } from "./name-store";

/** The visitor's typed address name, or `fallback` until they type one. */
export function YourName({ fallback = "yourname" }: { fallback?: string }) {
  const typed = useTypedName();
  const name = displayName(typed, fallback);
  return (
    <span className="your-name" data-typed={typed.trim() !== ""} key={name}>
      {name}
    </span>
  );
}
