// @vitest-environment jsdom
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LandingFooterAccount } from "./landing-footer-account";
import { LandingNav } from "./landing-nav";
import { LandingSession } from "./landing-session";

const { readOwner } = vi.hoisted(() => ({ readOwner: vi.fn() }));

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...props
  }: {
    href: string;
    children?: ReactNode;
  }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

vi.mock("./sprite", () => ({
  Sprite: () => <span />,
}));

vi.mock("../../lib/auth-client", () => ({
  readOwner,
}));

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | undefined;
let host: HTMLElement | undefined;

beforeEach(() => {
  readOwner.mockReset();
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      observe() {
        return;
      }
      unobserve() {
        return;
      }
      disconnect() {
        return;
      }
    },
  );
});

afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  root = undefined;
  host = undefined;
  vi.unstubAllGlobals();
});

function render() {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  act(() => {
    root?.render(
      <LandingSession>
        <LandingNav />
        <LandingFooterAccount />
      </LandingSession>,
    );
  });
}

function editorLinks() {
  return host?.querySelectorAll('a[href="/editor"]') ?? [];
}

describe("signed-in entry links", () => {
  it("keeps sign in and start building until a session is known", async () => {
    let resolve: (owner: unknown) => void = () => {};
    readOwner.mockReturnValue(
      new Promise((done) => {
        resolve = done;
      }),
    );
    render();
    expect(editorLinks()).toHaveLength(0);
    expect(host?.textContent).toContain("sign in");
    expect(host?.textContent).toContain("start building");
    await act(async () => {
      resolve(null);
    });
    expect(editorLinks()).toHaveLength(0);
    expect(host?.querySelectorAll('a[href="/sign-in"]').length).toBeGreaterThan(
      0,
    );
  });

  it("replaces the header and footer with go to editor for a signed-in visitor", async () => {
    let resolve: (owner: unknown) => void = () => {};
    readOwner.mockReturnValue(
      new Promise((done) => {
        resolve = done;
      }),
    );
    render();
    await act(async () => {
      resolve({
        user: { id: "owner", name: "Ada" },
        portfolio: { id: "portfolio" },
      });
    });
    expect(editorLinks()).toHaveLength(3);
    expect(
      [...(host?.querySelectorAll('a[href="/editor"]') ?? [])].map(
        (link) => link.textContent,
      ),
    ).toEqual(["go to editor", "go to editor", "go to editor"]);
    expect(host?.textContent).not.toContain("sign in");
    expect(host?.textContent).not.toContain("start building");
    expect(readOwner).toHaveBeenCalledTimes(1);
  });

  it("stays on the public links when the session check fails", async () => {
    readOwner.mockRejectedValue(new Error("offline"));
    await act(async () => {
      render();
      await Promise.resolve();
    });
    expect(editorLinks()).toHaveLength(0);
    expect(host?.textContent).toContain("sign in");
    expect(host?.textContent).toContain("start building");
  });
});
