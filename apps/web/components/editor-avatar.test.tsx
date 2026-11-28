// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createStore } from "zustand/vanilla";
import { completeDraft } from "../../../packages/schema/src/fixtures.test-support";
import type { DraftController } from "../lib/draft/controller";
import { ImageSlot } from "./image-slot";
import { ProfileEditor } from "./profile-editor";

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | undefined;
let host: HTMLElement | undefined;
afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  root = undefined;
  host = undefined;
});

const avatar = {
  assetId: "avatar-1",
  alt: "Illustrated portrait",
  accepted: true,
} as const;

function renderSlot(
  decoration: "none" | "cat" | "hands" | undefined,
  value: typeof avatar | null = avatar,
) {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  const image = value === null ? undefined : value;
  act(() => {
    root?.render(
      <ImageSlot
        label="Avatar"
        purpose="avatar"
        noun="avatar"
        variant="avatar"
        value={image}
        description="Illustrated portrait"
        descriptionInvalid={false}
        ownerId="owner"
        disabled={false}
        {...(decoration ? { decoration } : {})}
        onReady={() => {}}
        onRemove={() => {}}
        onDescription={() => {}}
        onPendingChange={() => {}}
      />,
    );
  });
}

function frame() {
  return host?.querySelector<HTMLElement>(".pf-avatar-frame");
}

describe("sidebar avatar decoration", () => {
  it("keeps a plain portrait when no decoration is chosen", () => {
    renderSlot("none");
    expect(frame()).toBeNull();
    expect(host?.querySelector("img")?.getAttribute("alt")).toBe(
      "Illustrated portrait",
    );
    expect(host?.querySelector("img")?.getAttribute("src")).toBe(
      "/api/assets/avatar-1?purpose=avatar",
    );
  });

  it("plays the chosen decoration without a pause control", () => {
    renderSlot("cat");
    const avatarFrame = frame();
    expect(avatarFrame?.dataset.decoration).toBe("cat");
    expect(avatarFrame?.dataset.playback).toBe("playing");
    expect(
      avatarFrame
        ?.querySelector(".pf-avatar-catDecoration img")
        ?.getAttribute("src"),
    ).toMatch(/avatar-ginger-cat-clean-loop\.webp$/);
    const pause = avatarFrame?.querySelector<HTMLButtonElement>(
      "[data-avatar-playback]",
    );
    expect(pause?.hidden).toBe(true);
  });

  it("switches the sidebar when the saved decoration changes", () => {
    renderSlot("hands");
    expect(frame()?.dataset.decoration).toBe("hands");
    expect(frame()?.querySelector(".pf-avatar-decoration")).toBeTruthy();
    expect(frame()?.querySelector(".pf-avatar-catDecoration")).toBeNull();
    act(() => root?.render(<Slot decoration="cat" />));
    expect(frame()?.dataset.decoration).toBe("cat");
  });

  it("offers a retry when the portrait fails and plays around an empty slot", () => {
    renderSlot("cat");
    const image = host?.querySelector<HTMLImageElement>(
      ".pf-avatar-portraitButton img",
    );
    act(() => image?.dispatchEvent(new Event("error")));
    expect(
      host?.querySelector('[aria-label="Retry avatar preview"]'),
    ).toBeTruthy();
    expect(frame()).toBeNull();

    act(() => root?.unmount());
    host?.remove();
    renderSlot("hands", null);
    expect(frame()?.dataset.decoration).toBe("hands");
    expect(frame()?.querySelector(".pf-avatar-portraitButton img")).toBeNull();
  });

  it("follows the draft decoration in the profile editor", () => {
    const draft = completeDraft();
    draft.profile = { ...draft.profile, decorationId: "cat" };
    const store = createStore(() => ({
      working: draft,
      suspended: false,
      error: null as string | null,
      inputs: {},
      pendingImages: {},
    }));
    const controller = {
      scopeKey: "owner/portfolio",
      identity: { ownerId: "owner", portfolioId: "portfolio" },
      store,
      update: vi.fn(),
      edit: vi.fn(),
      clearInput: vi.fn(),
    } as unknown as DraftController;
    host = document.createElement("div");
    document.body.appendChild(host);
    root = createRoot(host);
    act(() => {
      root?.render(<ProfileEditor controller={controller} disabled={false} />);
    });
    const sidebar = host.querySelector(
      '[aria-label="Profile controls"] .pf-avatar-frame',
    );
    expect(sidebar?.getAttribute("data-decoration")).toBe("cat");
    expect(sidebar?.getAttribute("data-playback")).toBe("playing");
  });
});

function Slot({ decoration }: { decoration: "cat" | "hands" }) {
  return (
    <ImageSlot
      label="Avatar"
      purpose="avatar"
      noun="avatar"
      variant="avatar"
      value={avatar}
      description="Illustrated portrait"
      descriptionInvalid={false}
      ownerId="owner"
      disabled={false}
      decoration={decoration}
      onReady={() => {}}
      onRemove={() => {}}
      onDescription={() => {}}
      onPendingChange={() => {}}
    />
  );
}
