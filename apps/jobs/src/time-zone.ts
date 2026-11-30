import { privateJson, SaveError } from "@hasaweb/db";
import { timeZoneSchema } from "@hasaweb/schema";
import type { Hono } from "hono";
import { z } from "zod";
import { readBody } from "./draft-routes";
import type { OwnerBindings } from "./owner-api";

export const GEOCODING_ORIGIN = "https://geocoding-api.open-meteo.com";
export const GEOCODING_TIMEOUT_MS = 3000;
// One result is a few hundred bytes. Anything far larger is not a search.
export const GEOCODING_MAX_BYTES = 32 * 1024;
export const LOCATION_QUERY_MAX = 100;

export type GeocodingBindings = {
  APP_ENV?: string;
  // A local stand-in for tests. Deployed Workers always call Open-Meteo.
  GEOCODING_ORIGIN?: string;
};
export type Fetcher = (url: string, init: RequestInit) => Promise<Response>;

const requestSchema = z.strictObject({
  location: z.string().max(4096),
});
const responseSchema = z.object({
  results: z
    .array(z.object({ timezone: z.string().optional() }))
    .max(10)
    .optional(),
});

export class GeocodingUnavailable extends Error {}

// Deployed Workers only ever call the fixed https origin.
function origin(env: GeocodingBindings) {
  return ["local", "test"].includes(env.APP_ENV ?? "") && env.GEOCODING_ORIGIN
    ? env.GEOCODING_ORIGIN
    : GEOCODING_ORIGIN;
}

// Reads at most `limit` bytes. A longer body is cancelled and rejected.
async function cappedText(response: Response, limit: number) {
  if (Number(response.headers.get("Content-Length") ?? 0) > limit) {
    void response.body?.cancel().catch(() => {});
    throw new GeocodingUnavailable("Geocoding response too large");
  }
  if (!response.body) return "";
  const reader = response.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: false });
  let bytes = 0;
  let text = "";
  try {
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) break;
      bytes += chunk.value.byteLength;
      if (bytes > limit) {
        void reader.cancel().catch(() => {});
        throw new GeocodingUnavailable("Geocoding response too large");
      }
      text += decoder.decode(chunk.value, { stream: true });
    }
    return text + decoder.decode();
  } finally {
    reader.releaseLock();
  }
}

// A zone this runtime can format. The schema only checks the name's shape.
function knownZone(value: string | undefined): string | null {
  const parsed = timeZoneSchema.safeParse(value);
  if (!parsed.success) return null;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: parsed.data });
    return parsed.data;
  } catch {
    return null;
  }
}

async function search(
  env: GeocodingBindings,
  fetcher: Fetcher,
  name: string,
): Promise<string | null> {
  const url = new URL("/v1/search", origin(env));
  url.search = new URLSearchParams({
    name,
    count: "1",
    language: "en",
    format: "json",
  }).toString();
  let response: Response;
  try {
    response = await fetcher(url.toString(), {
      method: "GET",
      // A redirect is not an answer. Workers reject "error", so a redirect
      // response arrives here and fails the status check.
      redirect: "manual",
      signal: AbortSignal.timeout(GEOCODING_TIMEOUT_MS),
      headers: { Accept: "application/json", "User-Agent": "hasaweb" },
    });
  } catch {
    throw new GeocodingUnavailable("Geocoding request failed");
  }
  if (response.status !== 200) {
    void response.body?.cancel().catch(() => {});
    throw new GeocodingUnavailable(`Geocoding status ${response.status}`);
  }
  let body: unknown;
  try {
    body = JSON.parse(await cappedText(response, GEOCODING_MAX_BYTES));
  } catch (error) {
    if (error instanceof GeocodingUnavailable) throw error;
    throw new GeocodingUnavailable("Geocoding response is not JSON");
  }
  const parsed = responseSchema.safeParse(body);
  if (!parsed.success)
    throw new GeocodingUnavailable("Geocoding response shape");
  return knownZone(parsed.data.results?.[0]?.timezone);
}

/**
 * The IANA zone for a free-text location, or null when nothing matches.
 * Open-Meteo matches place names, so "Lahore, Pakistan" falls back to
 * "Lahore" when the whole text finds nothing.
 */
export async function suggestTimeZone(
  env: GeocodingBindings,
  location: string,
  fetcher: Fetcher = (url, init) => fetch(url, init),
): Promise<string | null> {
  const text = location.trim().replace(/\s+/g, " ");
  if (text.length < 2) return null;
  const names = [text.slice(0, LOCATION_QUERY_MAX).trim()];
  const first = text.split(",")[0]?.trim().slice(0, LOCATION_QUERY_MAX) ?? "";
  if (text.includes(",") && first.length >= 2 && first !== names[0])
    names.push(first);
  for (const name of names) {
    const zone = await search(env, fetcher, name);
    if (zone) return zone;
  }
  return null;
}

// The editor asks here so the owner's location never leaves their browser for
// a third party. The route returns a suggestion only; the draft is unchanged.
export function addTimeZoneRoutes(app: Hono<OwnerBindings>) {
  app.post("/api/owner/time-zone", async (c) => {
    let location: string;
    try {
      location = requestSchema.parse(
        await readBody(c.req.raw, 8 * 1024),
      ).location;
    } catch (error) {
      if (error instanceof z.ZodError || error instanceof SaveError)
        return privateJson({ error: "invalid_input" }, 422);
      throw error;
    }
    try {
      return privateJson({ timeZone: await suggestTimeZone(c.env, location) });
    } catch (error) {
      if (!(error instanceof GeocodingUnavailable)) throw error;
      console.error("time zone lookup failed", error.message);
      return privateJson({ error: "unavailable" }, 503);
    }
  });
  app.all("/api/owner/time-zone", () =>
    privateJson({ error: "invalid_input" }, 405),
  );
}
