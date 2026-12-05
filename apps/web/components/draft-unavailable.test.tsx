// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createStore } from "zustand/vanilla";
import type { DraftController } from "../lib/draft/controller";
import { draftStatusLabels } from "../lib/draft/status-labels";
import { DraftUnavailable } from "./draft-unavailable";

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const mounted: (() => void)[] = [];
afterEach(() => {
  for (const unmount of mounted.splice(0)) unmount();
});

function mount(
  status: "loading" | "failed",
  retry = vi.fn(),
  error: string | null = null,
) {
  const controller = {
    store: createStore(() => ({ status, error })),
    retry,
  } as unknown as DraftController;
  const host = document.createElement("div");
  document.body.appendChild(host);
  const root = createRoot(host);
  act(() => root.render(<DraftUnavailable controller={controller} />));
  mounted.push(() => {
    act(() => root.unmount());
    host.remove();
  });
  return { host, retry };
}

describe("DraftUnavailable", () => {
  it("shows the loading line without Retry while the draft loads", () => {
    const { host } = mount("loading");
    expect(host.querySelector("[role=status]")?.textContent).toBe(
      "Opening your draft...",
    );
    expect(host.querySelector("button")).toBeNull();
  });

  it("shows the failure when loading ends in an error", () => {
    const { host } = mount("loading", vi.fn(), "network");
    expect(host.querySelector("[role=alert] button")).not.toBeNull();
  });

  it("shows the failure with a Retry that calls the controller", async () => {
    const { host, retry } = mount("failed", vi.fn().mockResolvedValue(true));
    expect(host.querySelector("[role=alert]")?.textContent).toContain(
      "Couldn't open your draft.",
    );
    await act(async () => host.querySelector("button")?.click());
    expect(retry).toHaveBeenCalledTimes(1);
  });
});

describe("draftStatusLabels", () => {
  it("states every status in words", () => {
    expect(draftStatusLabels.failed).toBe("Couldn't save");
    expect(draftStatusLabels.blocked).toBe(draftStatusLabels.failed);
    expect(draftStatusLabels.saved).toBe("Saved");
    expect(draftStatusLabels.saving).toBe("Saving");
  });
});
