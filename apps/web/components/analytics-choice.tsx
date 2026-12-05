"use client";

import { chooseAnalytics, useAnalyticsStatus } from "./analytics";

export function AnalyticsChoice() {
  const status = useAnalyticsStatus();
  if (status === "unknown" || status === "disabled") return null;
  if (status === "dnt") {
    return (
      <p>
        Your browser sent Do Not Track, so product analytics stays off in this
        browser.
      </p>
    );
  }
  return (
    <label className="analytics-choice">
      <input
        type="checkbox"
        checked={status === "active"}
        onChange={(event) => chooseAnalytics(event.target.checked)}
      />
      Allow product analytics in this browser
    </label>
  );
}
