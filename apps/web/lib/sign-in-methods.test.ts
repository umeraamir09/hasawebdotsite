import { afterEach, describe, expect, it, vi } from "vitest";
import {
  connectSignInMethod,
  disconnectSignInMethod,
  linkReturnNotice,
  linkReturnSearch,
} from "./sign-in-methods";

describe("connected sign-in methods", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("returns account links to Settings and graph links to the editor", async () => {
    const assign = vi.fn();
    vi.stubGlobal("window", {
      location: { origin: "https://hasaweb.site", assign },
    });
    const bodies: unknown[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init: RequestInit) => {
        bodies.push(JSON.parse(String(init.body)));
        return Response.json({ url: "https://github.com/login/oauth" });
      }),
    );
    await connectSignInMethod("github");
    await connectSignInMethod("github", "graph");
    expect(bodies).toEqual([
      {
        provider: "github",
        callbackURL: "https://hasaweb.site/editor/settings?account=connected",
        errorCallbackURL:
          "https://hasaweb.site/editor/settings?account=not-connected",
      },
      {
        provider: "github",
        callbackURL:
          "https://hasaweb.site/editor?account=connected&github=link",
        errorCallbackURL:
          "https://hasaweb.site/editor?account=not-connected&github=link",
      },
    ]);
    expect(assign).toHaveBeenCalledTimes(2);
  });

  it("reads only the fixed link outcome and known error codes", () => {
    expect(linkReturnNotice("")).toBe(null);
    expect(linkReturnNotice("?github=consent")).toBe(null);
    expect(linkReturnNotice("?account=connected")?.kind).toBe("success");
    expect(
      linkReturnNotice("?account=not-connected&error=access_denied")?.text,
    ).toMatch(/cancelled\. Nothing changed/);
    expect(
      linkReturnNotice(
        "?account=not-connected&error=account_already_linked_to_different_user",
      )?.text,
    ).toBe(
      "This account is already linked to another hasaweb.site account, so it wasn't connected.",
    );
    expect(
      linkReturnNotice(
        "?account=not-connected&error=account_already_linked_to_different_user",
        "GitHub",
      )?.text,
    ).toBe(
      "Your GitHub account is already linked to another hasaweb.site account, so it wasn't connected.",
    );
    expect(
      linkReturnNotice("?account=not-connected&error=email_does_not_match")
        ?.text,
    ).toMatch(/different email address/);
    const reflected = linkReturnNotice(
      "?account=not-connected&error=%3Cb%3Eprovider%3C%2Fb%3E&error_description=secret",
    );
    expect(reflected?.kind).toBe("error");
    expect(reflected?.text).not.toMatch(/provider|secret/);
  });

  it("keeps only the link outcome and error code for the setup guide", () => {
    expect(linkReturnSearch("")).toBe("");
    expect(linkReturnSearch("?github=consent")).toBe("");
    expect(linkReturnSearch("?account=other&error=x")).toBe("");
    expect(linkReturnSearch("?account=connected&error=x")).toBe(
      "?account=connected",
    );
    expect(
      linkReturnSearch(
        "?account=not-connected&error=account_already_linked_to_different_user&error_description=%3Cb%3E",
      ),
    ).toBe(
      "?account=not-connected&error=account_already_linked_to_different_user",
    );
  });

  it("sends the expected owner and maps outcomes", async () => {
    const send = vi.fn(async () => Response.json({ ok: true }));
    expect(await disconnectSignInMethod("owner-1", "github", send)).toBe(
      "disconnected",
    );
    expect(send).toHaveBeenCalledWith(
      "/api/owner/providers/disconnect",
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({ "X-Expected-Owner-Id": "owner-1" }),
        body: JSON.stringify({ provider: "github" }),
      }),
    );
    for (const [status, body, result] of [
      [409, { error: "last_method" }, "last_method"],
      [409, { error: "not_connected" }, "not_connected"],
      [409, { error: "owner_changed" }, "owner_changed"],
      [409, { error: "conflict" }, "failed"],
      [401, null, "signed_out"],
      [503, null, "failed"],
    ] as const)
      expect(
        await disconnectSignInMethod("owner-1", "google", async () =>
          Response.json(body, { status }),
        ),
      ).toBe(result);
    expect(
      await disconnectSignInMethod("owner-1", "google", async () => {
        throw new TypeError("offline");
      }),
    ).toBe("failed");
  });
});
