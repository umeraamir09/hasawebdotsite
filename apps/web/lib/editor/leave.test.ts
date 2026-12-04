import { describe, expect, it, vi } from "vitest";
import { leaveEditor } from "./leave";

describe("leaving the editor", () => {
  it("saves, keeps local recovery, then navigates", async () => {
    const order: string[] = [];
    await leaveEditor(
      {
        flushValid: async () => {
          order.push("flush");
          return { revision: 1, hasLocalOnlyInput: false };
        },
        persist: async () => {
          order.push("persist");
        },
      },
      "/editor/settings",
      (path) => order.push(`go ${path}`),
    );
    expect(order).toEqual(["flush", "persist", "go /editor/settings"]);
  });

  it("keeps the input in local recovery when the save fails or stalls", async () => {
    vi.useFakeTimers();
    const go = vi.fn();
    const persist = vi.fn(async () => {});
    const stalled = leaveEditor(
      { flushValid: () => new Promise(() => {}), persist },
      "/editor/settings",
      go,
    );
    await vi.advanceTimersByTimeAsync(5000);
    await stalled;
    vi.useRealTimers();
    expect(persist).toHaveBeenCalledOnce();
    expect(go).toHaveBeenCalledWith("/editor/settings");

    await leaveEditor(
      { flushValid: () => Promise.reject(new Error("offline")), persist },
      "/editor/settings",
      go,
    );
    expect(persist).toHaveBeenCalledTimes(2);
    expect(go).toHaveBeenCalledTimes(2);
  });
});
