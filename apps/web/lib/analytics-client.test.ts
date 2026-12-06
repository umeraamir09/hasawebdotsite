import { afterEach, describe, expect, it } from "vitest";
import { bindAnalytics, clearAnalyticsQueue, track } from "./analytics-client";

afterEach(() => {
  clearAnalyticsQueue();
  bindAnalytics({
    capture() {},
    identify() {},
    setOnce() {},
    reset() {},
    captureException() {},
  });
});

describe("analytics events", () => {
  it("sends only allowed properties and queues until the client is ready", () => {
    clearAnalyticsQueue();
    const sent: Array<{ event: string; properties: unknown }> = [];
    track("feedback_submitted", {
      message: "  The publish button did nothing.  ",
      path: "/editor",
      email: "ada@example.com",
    });
    track("publication_failed", { code: "revision_conflict", detail: "Ada" });
    track("feedback_submitted", { message: "   " });
    bindAnalytics({
      capture(event, properties) {
        sent.push({ event, properties });
      },
      identify() {},
      setOnce() {},
      reset() {},
      captureException() {},
    });
    expect(sent).toEqual([
      {
        event: "feedback_submitted",
        properties: {
          message: "The publish button did nothing.",
          path: "/editor",
        },
      },
      {
        event: "publication_failed",
        properties: { code: "revision_conflict" },
      },
    ]);
  });
});
