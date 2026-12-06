// @vitest-environment jsdom
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SignIn } from "./sign-in";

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

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
}));

vi.mock("./landing/sprite", () => ({
  Sprite: () => <span />,
}));

vi.mock("../lib/auth-client", () => ({
  authErrorMessage: () => null,
  providerNames: { github: "GitHub", google: "Google" },
  readOwner: vi.fn(async () => null),
  startSignIn: vi.fn(),
}));

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | undefined;
let host: HTMLElement | undefined;

beforeEach(() => {
  sessionStorage.clear();
});

afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  root = undefined;
  host = undefined;
});

async function render(search: string) {
  window.history.replaceState(null, "", `/sign-in${search}`);
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => {
    root?.render(<SignIn />);
  });
}

describe("sign-in from an unclaimed address", () => {
  it("stores the name and says the address step will start with it", async () => {
    await render("?address=maya");
    expect(sessionStorage.getItem("hasaweb-address-suggestion-v1")).toBe(
      "maya",
    );
    const note = host?.querySelector("[data-prefilled-address]");
    expect(note?.getAttribute("data-prefilled-address")).toBe("maya");
    expect(note?.textContent).toContain("maya.hasaweb.site");
    expect(note?.textContent).toContain("address step");
  });

  it("ignores a reserved or invalid address", async () => {
    await render("?address=admin");
    expect(sessionStorage.length).toBe(0);
    expect(host?.querySelector("[data-prefilled-address]")).toBeNull();
  });
});

describe("sign-in scene", () => {
  it("offers the scene photo only from tablet width up", async () => {
    await render("");
    const source = host?.querySelector(".signin-scene source");
    expect(source?.getAttribute("media")).toBe("(min-width: 721px)");
    expect(source?.getAttribute("srcset")).toBe("/auth/signin-scene.jpg");
    expect(
      host?.querySelector(".signin-scene img")?.getAttribute("src"),
    ).not.toContain("signin-scene");
  });
});
