import { afterEach, describe, expect, it, vi } from "vitest";
import {
  analyticsKey,
  captureServerEvent,
  captureServerException,
  captureSignUp,
  clientAddress,
  collectTouch,
  exceptionFrames,
  parseTouch,
  proxyPostHog,
  publicAnalyticsConfig,
  readCookie,
  sanitizeAnalyticsUrl,
  serializeTouch,
  trackingAllowed,
  upstreamIngestUrl,
} from "./index";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("product analytics gate", () => {
  it("stays off without a key", () => {
    expect(analyticsKey({})).toBeNull();
    expect(analyticsKey({ POSTHOG_KEY: "  " })).toBeNull();
    expect(publicAnalyticsConfig({})).toEqual({ enabled: false });
  });

  it("honors Do Not Track and the opt-out", () => {
    expect(trackingAllowed({ doNotTrack: "1", optOut: false })).toBe(false);
    expect(trackingAllowed({ doNotTrack: "yes", optOut: false })).toBe(false);
    expect(trackingAllowed({ doNotTrack: null, optOut: true })).toBe(false);
    expect(trackingAllowed({ doNotTrack: "0", optOut: false })).toBe(true);
  });
});

describe("first touch", () => {
  it("keeps campaign parameters and the referring site, without the query", () => {
    const touch = collectTouch(
      new URL(
        "https://hasaweb.site/?utm_source=hn&utm_medium=social&utm_campaign=launch",
      ),
      "https://news.ycombinator.com/item?id=1",
    );
    expect(touch).toEqual({
      utmSource: "hn",
      utmMedium: "social",
      utmCampaign: "launch",
      referringDomain: "news.ycombinator.com",
      referrer: "https://news.ycombinator.com/item",
    });
    expect(parseTouch(serializeTouch(touch))).toEqual(touch);
  });

  it("drops email-like campaign values and this site's own referrer", () => {
    const touch = collectTouch(
      new URL("https://hasaweb.site/?utm_source=ada@example.com"),
      "https://ada.hasaweb.site/resume",
    );
    expect(touch.utmSource).toBeNull();
    expect(touch.referringDomain).toBeNull();
    expect(touch.referrer).toBeNull();
  });

  it("reads one named cookie", () => {
    expect(readCookie("other=1; hw_ft=v%3D1; hw_sp=github", "hw_ft")).toBe(
      "v=1",
    );
    expect(readCookie("hw_sp=github", "hw_sp")).toBe("github");
  });
});

describe("server capture", () => {
  it("does nothing when the key is missing", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    await captureServerEvent(
      { POSTHOG_KEY: "" },
      {
        event: "signed_up",
        distinctId: "user_1",
      },
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("sends the account id and first touch, and the IP only as a header", async () => {
    const fetchMock = vi.fn(async () => new Response(null, { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const request = new Request(
      "https://hasaweb.site/api/auth/callback/github",
      {
        headers: {
          cookie: `hw_ft=${encodeURIComponent(serializeTouch(collectTouch(new URL("https://hasaweb.site/?utm_source=hn"), "https://news.ycombinator.com/")))}; hw_sp=github`,
          "CF-Connecting-IP": "203.0.113.8",
        },
      },
    );
    await captureSignUp({ POSTHOG_KEY: "phc_test" }, "user_1", request);
    expect(fetchMock).toHaveBeenCalledOnce();
    const [url, init] = fetchMock.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(url).toBe("https://eu.i.posthog.com/capture/");
    expect(new Headers(init.headers).get("X-Forwarded-For")).toBe(
      "203.0.113.8",
    );
    const body = JSON.parse(String(init.body)) as {
      distinct_id: string;
      event: string;
      properties: Record<string, unknown>;
    };
    expect(body.event).toBe("signed_up");
    expect(body.distinct_id).toBe("user_1");
    expect(body.properties.sign_in_provider).toBe("github");
    expect(body.properties.first_touch_utm_source).toBe("hn");
    expect(JSON.stringify(body)).not.toContain("203.0.113.8");
    expect(JSON.stringify(body)).not.toContain("@");
  });

  it("refuses an id that could be an email", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    await captureSignUp({ POSTHOG_KEY: "phc_test" }, "ada@example.com", null);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("worker exceptions", () => {
  it("sends a scrubbed stack and no person profile", async () => {
    const fetchMock = vi.fn(async () => new Response(null, { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const error = new Error("mail ada@example.com from 203.0.113.9");
    error.stack = [
      "Error: mail ada@example.com from 203.0.113.9",
      "    at fail (https://hasaweb.site/jobs.js:12:4)",
      "    at run (https://hasaweb.site/jobs.js:40:2)",
    ].join("\n");
    await captureServerException({ POSTHOG_KEY: "phc_test" }, error, {
      worker: "jobs",
      handler: "publication sweep failed",
    });
    const call = fetchMock.mock.calls[0] as unknown as
      | [string, RequestInit]
      | undefined;
    const init = call?.[1];
    if (!init?.body) throw new Error("missing capture body");
    const body = JSON.parse(String(init.body)) as {
      distinct_id: string;
      properties: {
        $process_person_profile: boolean;
        $exception_list: Array<{
          value: string;
          stacktrace: { frames: Array<{ function: string }> };
        }>;
      };
    };
    expect(body.distinct_id).toBe("worker-jobs");
    expect(body.properties.$process_person_profile).toBe(false);
    expect(body.properties.$exception_list[0]?.value).toBe(
      "mail [email] from [ip]",
    );
    expect(
      body.properties.$exception_list[0]?.stacktrace.frames.at(-1)?.function,
    ).toBe("fail");
    expect(exceptionFrames(error.stack)[0]?.function).toBe("run");
  });
});

describe("ingest proxy", () => {
  it("routes static files to the asset host and events to ingest", () => {
    expect(
      upstreamIngestUrl(
        "https://hasaweb.site/ingest/static/array.js",
        undefined,
      ),
    ).toBe("https://eu-assets.i.posthog.com/static/array.js");
    expect(
      upstreamIngestUrl("https://hasaweb.site/ingest/e/?ip=1", undefined),
    ).toBe("https://eu.i.posthog.com/e/?ip=1");
    expect(
      upstreamIngestUrl("https://hasaweb.site/editor", undefined),
    ).toBeNull();
  });

  it("answers 204 when analytics is off", async () => {
    const response = await proxyPostHog(
      new Request("https://hasaweb.site/ingest/e"),
      {},
    );
    expect(response?.status).toBe(204);
  });

  it("forwards the body without cookies and keeps the IP out of the URL", async () => {
    const fetchMock = vi.fn(
      async () =>
        new Response("ok", {
          status: 200,
          headers: { "content-type": "application/json", "set-cookie": "a=b" },
        }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const response = await proxyPostHog(
      new Request("https://hasaweb.site/ingest/e", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          cookie: "session=secret",
          "CF-Connecting-IP": "203.0.113.8",
        },
        body: '{"event":"pageview"}',
      }),
      { POSTHOG_KEY: "phc_test" },
    );
    const [url, init] = fetchMock.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(url).toBe("https://eu.i.posthog.com/e");
    expect(url).not.toContain("203.0.113.8");
    const headers = new Headers(init.headers);
    expect(headers.get("cookie")).toBeNull();
    expect(headers.get("X-Forwarded-For")).toBe("203.0.113.8");
    expect(response?.headers.get("set-cookie")).toBeNull();
    expect(response?.status).toBe(200);
  });
});

describe("url cleanup", () => {
  it("drops the fragment and sensitive query keys", () => {
    expect(
      sanitizeAnalyticsUrl(
        "https://hasaweb.site/settings/contact/verify?utm_source=mail#token=abc",
      ),
    ).toBe("https://hasaweb.site/settings/contact/verify?utm_source=mail");
    expect(sanitizeAnalyticsUrl("/editor?code=secret&utm_medium=cpc")).toBe(
      "/editor?utm_medium=cpc",
    );
  });

  it("rejects a header that is not an address", () => {
    expect(clientAddress("203.0.113.8")).toBe("203.0.113.8");
    expect(clientAddress("ada@example.com")).toBeNull();
  });
});
