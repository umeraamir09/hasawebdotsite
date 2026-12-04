// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AccountSettings } from "./account-settings";

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const owner = { ownerId: "owner-1", portfolioId: "portfolio-1" };
let root: Root | undefined;
let host: HTMLElement | undefined;
afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  root = undefined;
  host = undefined;
  vi.unstubAllGlobals();
  history.replaceState(null, "", "/");
});

type Call = {
  url: string;
  method: string;
  owner: string | null;
  body: unknown;
};
function stubOwnerApi() {
  const calls: Call[] = [];
  const replies: Record<string, unknown> = {
    "GET /api/owner/providers": {
      providers: [
        { provider: "github", connected: true },
        { provider: "google", connected: true },
      ],
    },
    "POST /api/owner/providers/disconnect": { ok: true },
    "GET /api/owner/contact/recipient": {
      recipient: { email: "inbox@example.test", state: "verified" },
      accountEmail: "owner@example.test",
    },
    "GET /api/owner/contact/delivery": {
      delivering: 0,
      test: null,
      failures: [],
    },
    "GET /api/owner/draft": {
      portfolioId: owner.portfolioId,
      draft: { requestedSubdomain: "held-name" },
    },
    "POST /api/owner/publication/site": {
      portfolioId: owner.portfolioId,
      status: "draft",
      url: null,
      withdrawal: null,
    },
    "POST /api/owner/account/delete": { ok: true },
  };
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: RequestInit = {}) => {
      const method = init.method ?? "GET";
      const headers = new Headers(init.headers);
      calls.push({
        url,
        method,
        owner: headers.get("X-Expected-Owner-Id"),
        body: init.body ? JSON.parse(String(init.body)) : null,
      });
      const reply = replies[`${method} ${url}`];
      return reply === undefined
        ? Response.json(null, { status: 404 })
        : Response.json(reply);
    }),
  );
  return calls;
}

async function render() {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => {
    root?.render(<AccountSettings owner={owner} />);
  });
  await act(async () => {});
}
function button(name: string) {
  const found = [...document.querySelectorAll("button")].find(
    (item) =>
      item.getAttribute("aria-label") === name ||
      item.textContent?.trim() === name,
  );
  if (!found) throw new Error(`No button ${name}`);
  return found;
}
async function click(name: string) {
  await act(async () => {
    button(name).click();
  });
  await act(async () => {});
}

describe("Settings", () => {
  it("shows Connections, Contact inbox and Danger zone for the owner", async () => {
    const calls = stubOwnerApi();
    await render();
    expect(
      [...document.querySelectorAll("h2")].map((item) => item.textContent),
    ).toEqual(["Connections", "Contact inbox", "Danger zone"]);
    expect(document.querySelector('a[href="/editor"]')?.textContent).toContain(
      "Back to editor",
    );
    expect(document.body.textContent).toContain("inbox@example.test");
    // Each control sends the owner it was given, not a draft controller's.
    const reads = calls.filter((call) => call.url.includes("/contact/"));
    expect(reads.length).toBeGreaterThan(0);
    for (const call of reads) expect(call.owner).toBe(owner.ownerId);

    await click("Disconnect Google");
    await click("Disconnect Google now");
    const disconnect = calls.find((call) =>
      call.url.endsWith("/providers/disconnect"),
    );
    expect(disconnect).toMatchObject({
      owner: owner.ownerId,
      body: { provider: "google" },
    });
  });

  it("shows a link return's notice in Connections and clears it", async () => {
    stubOwnerApi();
    history.replaceState(
      null,
      "",
      "/editor/settings?account=not-connected&error=access_denied",
    );
    await render();
    const connections = document.querySelector(
      '[aria-label="Connected sign-in methods"]',
    );
    expect(connections?.querySelector('[role="alert"]')?.textContent).toMatch(
      /cancelled\. Nothing changed/,
    );
    expect(location.search).toBe("");
  });

  it("leaves a graph link return to the editor", async () => {
    stubOwnerApi();
    history.replaceState(
      null,
      "",
      "/editor/settings?account=connected&github=link",
    );
    await render();
    expect(document.querySelector(".account-notice")).toBe(null);
  });

  it("deletes the account from the danger zone", async () => {
    const calls = stubOwnerApi();
    await render();
    await click("Delete account");
    const dialog = document.querySelector('[role="dialog"]');
    expect(dialog?.textContent).toContain("Delete this account?");
    // The saved address is named while no site was ever claimed.
    expect(dialog?.textContent).toContain(
      "Your reserved address held-name.hasaweb.site is released",
    );
    expect(calls.find((call) => call.url === "/api/owner/draft")?.owner).toBe(
      owner.ownerId,
    );
    expect(
      calls.find((call) => call.url === "/api/owner/publication/site"),
    ).toMatchObject({
      owner: owner.ownerId,
      body: { portfolioId: owner.portfolioId },
    });
    await click("Delete permanently");
    expect(
      calls.find((call) => call.url === "/api/owner/account/delete"),
    ).toMatchObject({ owner: owner.ownerId });
    expect(document.querySelector("h1")?.textContent).toBe(
      "Your account was deleted",
    );
  });
});
