import { describe, expect, it, vi } from "vitest";
import { forwardOwnerRequestInDev } from "./dev-owner-forward";

function setup(appEnv = "local") {
  const fetch = vi.fn(async (_request: Request) => new Response("ok"));
  const env = {
    APP_ENV: appEnv,
    APP_ORIGIN: "http://127.0.0.1:3000",
    OWNER_API: { fetch } as unknown as Fetcher,
  };
  return { env, fetch };
}

describe("owner forwarding under next dev", () => {
  it("rebuilds the request on APP_ORIGIN and keeps method, headers and body", async () => {
    const { env, fetch } = setup();
    const request = new Request("http://localhost:3000/api/owner/draft?x=1", {
      method: "POST",
      headers: { Cookie: "session", "X-Expected-Owner-Id": "owner-a" },
      body: "draft body",
    });
    const response = await forwardOwnerRequestInDev(request, env);
    expect(response.status).toBe(200);
    const forwarded = fetch.mock.calls[0]?.[0] as Request;
    expect(forwarded.url).toBe("http://127.0.0.1:3000/api/owner/draft?x=1");
    expect(forwarded.method).toBe("POST");
    expect(forwarded.headers.get("Cookie")).toBe("session");
    expect(forwarded.headers.get("X-Expected-Owner-Id")).toBe("owner-a");
    expect(await forwarded.text()).toBe("draft body");
  });

  it("answers 404 without calling jobs outside local loopback", async () => {
    for (const [appEnv, url] of [
      ["production", "http://127.0.0.1:3000/api/owner"],
      ["local", "https://hasaweb.site/api/owner"],
      ["local", "https://ada.hasaweb.site/api/owner"],
    ] as const) {
      const { env, fetch } = setup(appEnv);
      const response = await forwardOwnerRequestInDev(new Request(url), env);
      expect(response.status).toBe(404);
      expect(fetch).not.toHaveBeenCalled();
    }
  });

  it("answers 404 when APP_ORIGIN is missing", async () => {
    const { env, fetch } = setup();
    const { APP_ORIGIN: _omitted, ...withoutOrigin } = env;
    const response = await forwardOwnerRequestInDev(
      new Request("http://127.0.0.1:3000/api/owner"),
      withoutOrigin,
    );
    expect(response.status).toBe(404);
    expect(fetch).not.toHaveBeenCalled();
  });
});
