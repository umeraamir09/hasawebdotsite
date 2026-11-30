import { beforeEach, describe, expect, it, vi } from "vitest";

const owner = vi.hoisted(() => ({ current: true }));
vi.mock("@hasaweb/auth", () => ({
  authSettings: () => ({ origin: "https://hasaweb.site" }),
  currentOwner: async () =>
    owner.current
      ? { identity: { user: { id: "owner-1" }, session: { id: "s" } } }
      : null,
}));

import { createOwnerRouter } from "./owner-api";
import {
  type Fetcher,
  GEOCODING_MAX_BYTES,
  GEOCODING_TIMEOUT_MS,
  suggestTimeZone,
} from "./time-zone";

const json = (value: unknown, init: ResponseInit = {}) =>
  new Response(JSON.stringify(value), {
    status: 200,
    headers: { "Content-Type": "application/json" },
    ...init,
  });
function recording(...responses: (Response | Error)[]) {
  const calls: { url: URL; init: RequestInit }[] = [];
  const fetcher: Fetcher = async (url, init) => {
    calls.push({ url: new URL(url), init });
    const next = responses.shift();
    if (!next) throw new Error("unexpected request");
    if (next instanceof Error) throw next;
    return next;
  };
  return { calls, fetcher };
}
const production = { APP_ENV: "production" };

describe("suggestTimeZone", () => {
  it("asks Open-Meteo over https with a timeout and no redirects", async () => {
    const { calls, fetcher } = recording(
      json({ results: [{ name: "Lahore", timezone: "Asia/Karachi" }] }),
    );
    const timeout = vi.spyOn(AbortSignal, "timeout");
    await expect(suggestTimeZone(production, "Lahore", fetcher)).resolves.toBe(
      "Asia/Karachi",
    );
    expect(calls).toHaveLength(1);
    const [call] = calls;
    expect(call?.url.origin).toBe("https://geocoding-api.open-meteo.com");
    expect(call?.url.pathname).toBe("/v1/search");
    expect(call?.url.searchParams.get("name")).toBe("Lahore");
    expect(call?.url.searchParams.get("count")).toBe("1");
    expect(call?.init.redirect).toBe("manual");
    expect(call?.init.signal).toBeInstanceOf(AbortSignal);
    expect(timeout).toHaveBeenCalledWith(GEOCODING_TIMEOUT_MS);
    timeout.mockRestore();
  });

  it("falls back to the text before the first comma", async () => {
    const { calls, fetcher } = recording(
      json({}),
      json({ results: [{ timezone: "Asia/Karachi" }] }),
    );
    await expect(
      suggestTimeZone(production, "  Lahore,   Pakistan ", fetcher),
    ).resolves.toBe("Asia/Karachi");
    expect(calls.map((call) => call.url.searchParams.get("name"))).toEqual([
      "Lahore, Pakistan",
      "Lahore",
    ]);
  });

  it("returns null without asking for text too short to search", async () => {
    const { calls, fetcher } = recording();
    await expect(suggestTimeZone(production, " a ", fetcher)).resolves.toBe(
      null,
    );
    expect(calls).toHaveLength(0);
  });

  it("returns null when nothing matches", async () => {
    const { fetcher } = recording(json({ generationtime_ms: 0.4 }));
    await expect(
      suggestTimeZone(production, "Nowhere", fetcher),
    ).resolves.toBeNull();
  });

  it("sends at most 100 characters of the location", async () => {
    const { calls, fetcher } = recording(json({}));
    await suggestTimeZone(production, "x".repeat(500), fetcher);
    expect(calls[0]?.url.searchParams.get("name")).toHaveLength(100);
  });

  it("rejects a zone name of the wrong shape or one the runtime lacks", async () => {
    for (const timezone of ["../../etc", "Mars/Olympus_Mons", 7]) {
      const { fetcher } = recording(json({ results: [{ timezone }] }));
      const result = suggestTimeZone(production, "Mars", fetcher);
      if (typeof timezone === "number")
        await expect(result).rejects.toThrow("shape");
      else await expect(result).resolves.toBeNull();
    }
  });

  it("treats redirects and errors as unavailable", async () => {
    for (const response of [
      new Response(null, {
        status: 302,
        headers: { Location: "http://example.com" },
      }),
      new Response("busy", { status: 503 }),
      new TypeError("network"),
    ]) {
      const { fetcher } = recording(response);
      await expect(
        suggestTimeZone(production, "Lahore", fetcher),
      ).rejects.toThrow(/Geocoding/);
    }
  });

  it("rejects a response over the size cap", async () => {
    const large = JSON.stringify({
      results: [{ timezone: "UTC", pad: "x".repeat(GEOCODING_MAX_BYTES) }],
    });
    // Declared length, then a streamed body with no length.
    const declared = recording(
      new Response(large, { headers: { "Content-Length": `${large.length}` } }),
    );
    await expect(
      suggestTimeZone(production, "Lahore", declared.fetcher),
    ).rejects.toThrow("too large");
    const encoded = new TextEncoder().encode(large);
    const streamed = recording(
      new Response(
        new ReadableStream({
          start(controller) {
            for (let at = 0; at < encoded.length; at += 4096)
              controller.enqueue(encoded.subarray(at, at + 4096));
            controller.close();
          },
        }),
      ),
    );
    await expect(
      suggestTimeZone(production, "Lahore", streamed.fetcher),
    ).rejects.toThrow("too large");
  });

  it("rejects a body that is not JSON", async () => {
    const { fetcher } = recording(new Response("<html>"));
    await expect(
      suggestTimeZone(production, "Lahore", fetcher),
    ).rejects.toThrow("not JSON");
  });

  it("uses the local stand-in only in local and test environments", async () => {
    const stand = "http://127.0.0.1:9";
    for (const [APP_ENV, origin] of [
      ["test", stand],
      ["local", stand],
      ["production", "https://geocoding-api.open-meteo.com"],
    ] as const) {
      const { calls, fetcher } = recording(json({}));
      await suggestTimeZone(
        { APP_ENV, GEOCODING_ORIGIN: stand },
        "Lahore",
        fetcher,
      );
      expect(calls[0]?.url.origin).toBe(origin);
    }
  });
});

describe("POST /api/owner/time-zone", () => {
  const env = { APP_ENV: "production" } as never;
  const post = (body: string, headers: Record<string, string> = {}) =>
    createOwnerRouter().fetch(
      new Request("https://hasaweb.site/api/owner/time-zone", {
        method: "POST",
        headers: {
          Origin: "https://hasaweb.site",
          "Content-Type": "application/json",
          ...headers,
        },
        body,
      }),
      env,
    );
  const realFetch = globalThis.fetch;
  beforeEach(() => {
    owner.current = true;
    globalThis.fetch = realFetch;
  });

  it("returns the suggestion privately", async () => {
    globalThis.fetch = vi.fn(async () =>
      json({ results: [{ timezone: "Europe/Berlin" }] }),
    );
    const response = await post(JSON.stringify({ location: "Berlin" }));
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    await expect(response.json()).resolves.toEqual({
      timeZone: "Europe/Berlin",
    });
    globalThis.fetch = realFetch;
  });

  it("answers 503 when the lookup fails", async () => {
    globalThis.fetch = vi.fn(async () => new Response("", { status: 500 }));
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const response = await post(JSON.stringify({ location: "Berlin" }));
    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toEqual({ error: "unavailable" });
    error.mockRestore();
    globalThis.fetch = realFetch;
  });

  it("rejects bad input and signed-out callers without a lookup", async () => {
    const lookup = vi.fn();
    globalThis.fetch = lookup;
    expect((await post(JSON.stringify({ place: "Berlin" }))).status).toBe(422);
    expect((await post("{")).status).toBe(422);
    owner.current = false;
    expect((await post(JSON.stringify({ location: "Berlin" }))).status).toBe(
      401,
    );
    expect(lookup).not.toHaveBeenCalled();
    globalThis.fetch = realFetch;
  });
});
