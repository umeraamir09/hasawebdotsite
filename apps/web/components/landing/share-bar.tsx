"use client";

import { useEffect, useState } from "react";
import { EXAMPLE_HOST, EXAMPLE_URL } from "../../lib/landing";

/** The real example's address, with Copy and Open. */
export function ShareBar() {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 1800);
    return () => window.clearTimeout(timer);
  }, [copied]);
  return (
    <div className="share-bar">
      <span className="share-bar-host">
        <span className="live-dot" />
        {EXAMPLE_HOST}
      </span>
      <button
        type="button"
        className="px-button"
        data-style="outline"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(EXAMPLE_URL);
            setCopied(true);
          } catch {
            // Without clipboard access, Open still works.
          }
        }}
      >
        {copied ? "copied" : "copy"}
      </button>
      <a className="px-button" data-style="secondary" href={EXAMPLE_URL}>
        open the live example
        <svg viewBox="0 0 20 20" aria-hidden="true">
          <path d="M7 4h9v9h-2V7.5l-8 8L4.5 14l8-8H7z" />
        </svg>
      </a>
      <span className="share-bar-toast" role="status">
        {copied ? "link copied" : ""}
      </span>
    </div>
  );
}
