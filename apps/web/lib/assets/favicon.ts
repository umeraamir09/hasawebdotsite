import { type Icon, iconRank, inspectIcon } from "./icon-image";
import { isPublicAddress, publicHttpsUrl } from "./public-address";

export const FAVICON_LIMITS = {
  redirects: 3,
  timeoutMs: 5_000,
  bytes: 1_048_576,
  candidates: 5,
} as const;

/** Looks up the A and AAAA addresses of a host. An empty list means none. */
export type Resolver = (host: string, signal: AbortSignal) => Promise<string[]>;
export type FaviconDeps = {
  fetch: typeof fetch;
  resolve: Resolver;
};

export class FaviconError extends Error {
  constructor(
    readonly reason:
      | "blocked"
      | "redirects"
      | "too_large"
      | "timeout"
      | "failed",
  ) {
    super(`Favicon fetch stopped: ${reason}`);
  }
}

// DNS over HTTPS through Cloudflare, the network the Worker runs on. The
// Worker cannot pick the address its own fetch connects to, so it resolves the
// name first, refuses private answers, and resolves again after the response.
export const resolveOverHttps: Resolver = async (host, signal) => {
  const answers = await Promise.all(
    (["A", "AAAA"] as const).map(async (type) => {
      const response = await fetch(
        `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(host)}&type=${type}`,
        { headers: { Accept: "application/dns-json" }, signal },
      );
      if (!response.ok) throw new FaviconError("failed");
      const body: unknown = await response.json();
      const list =
        typeof body === "object" && body !== null && "Answer" in body
          ? (body as { Answer: unknown }).Answer
          : [];
      if (!Array.isArray(list)) return [];
      return list.flatMap((record: unknown) => {
        if (typeof record !== "object" || record === null) return [];
        const { type: recordType, data } = record as {
          type?: unknown;
          data?: unknown;
        };
        return (recordType === 1 || recordType === 28) &&
          typeof data === "string"
          ? [data]
          : [];
      });
    }),
  );
  return answers.flat();
};

// Every address of the host must be public. One private answer refuses the
// host, because the connection could use it.
async function assertPublicHost(
  host: string,
  deps: FaviconDeps,
  signal: AbortSignal,
) {
  const addresses = await deps.resolve(host, signal);
  if (!addresses.length || !addresses.every(isPublicAddress))
    throw new FaviconError("blocked");
}

async function readCapped(response: Response, limit: number) {
  const declared = response.headers.get("Content-Length");
  if (declared && Number(declared) > limit) {
    void response.body?.cancel().catch(() => {});
    throw new FaviconError("too_large");
  }
  const reader = response.body?.getReader();
  if (!reader) return new Uint8Array(0) as Uint8Array<ArrayBuffer>;
  const parts: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const next = await reader.read();
      if (next.done) break;
      total += next.value.byteLength;
      if (total > limit) throw new FaviconError("too_large");
      parts.push(next.value);
    }
  } finally {
    void reader.cancel().catch(() => {});
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    bytes.set(part, offset);
    offset += part.byteLength;
  }
  return bytes;
}

type Fetched = { url: URL; bytes: Uint8Array<ArrayBuffer> };

/**
 * One request to a public https URL. Redirects are followed by hand, up to
 * three, and every hop passes the same checks as the first request. The body
 * stops at 1 MiB. The host resolves before the request and again after the
 * body, so a name that switches to a private address in between is refused.
 */
async function guardedGet(
  start: URL,
  accept: string,
  deps: FaviconDeps,
  signal: AbortSignal,
): Promise<Fetched | null> {
  let url = start;
  for (let hop = 0; hop <= FAVICON_LIMITS.redirects; hop++) {
    await assertPublicHost(url.hostname, deps, signal);
    const response = await deps.fetch(url, {
      redirect: "manual",
      credentials: "omit",
      headers: { Accept: accept },
      signal,
    });
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("Location");
      void response.body?.cancel().catch(() => {});
      if (!location) return null;
      const next = publicHttpsUrl(location, url.href);
      if (!next) throw new FaviconError("blocked");
      url = next;
      continue;
    }
    if (response.status !== 200) {
      void response.body?.cancel().catch(() => {});
      return null;
    }
    const bytes = await readCapped(response, FAVICON_LIMITS.bytes);
    await assertPublicHost(url.hostname, deps, signal);
    return { url, bytes };
  }
  throw new FaviconError("redirects");
}

type Candidate = { href: string; size: number };

const LINK = /<link\b([^>]*)>/gi;
const ATTRIBUTE = /([^\s=/>"']+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/g;
const SIZE = /(\d+)x(\d+)/gi;

// Icons the page declares, largest declared size first. An icon without a
// size follows the sized ones, and the apple-touch-icon files rank high
// because they are usually 180 px.
export function declaredIcons(html: string, base: URL): Candidate[] {
  const found: Candidate[] = [];
  for (const link of html.matchAll(LINK)) {
    const attributes = new Map<string, string>();
    for (const attribute of (link[1] ?? "").matchAll(ATTRIBUTE))
      attributes.set(
        (attribute[1] ?? "").toLowerCase(),
        attribute[2] ?? attribute[3] ?? attribute[4] ?? "",
      );
    const rel = (attributes.get("rel") ?? "").toLowerCase().split(/\s+/);
    const touch = rel.some((token) => token.startsWith("apple-touch-icon"));
    if (!touch && !rel.includes("icon")) continue;
    const href = attributes.get("href")?.trim();
    const target = href ? publicHttpsUrl(href, base.href) : null;
    if (!target) continue;
    const sizes = attributes.get("sizes") ?? "";
    const declared = Math.max(
      0,
      ...[...sizes.matchAll(SIZE)].map((match) =>
        Math.min(Number(match[1]), Number(match[2])),
      ),
    );
    found.push({ href: target.href, size: declared || (touch ? 180 : 1) });
  }
  return found.sort((a, b) => b.size - a.size);
}

/**
 * Finds the best icon of the site at `site`: the largest declared icon of the
 * homepage and `/favicon.ico`, at least 64 px on each side, in PNG, ICO,
 * JPEG, WebP or cleaned SVG. Returns null when the site has none. Throws a
 * FaviconError when a limit stops the lookup.
 */
export async function fetchFavicon(
  site: string,
  deps: FaviconDeps,
): Promise<Icon | null> {
  const home = publicHttpsUrl(site);
  if (!home) throw new FaviconError("blocked");
  const signal = AbortSignal.timeout(FAVICON_LIMITS.timeoutMs);
  try {
    const page = await guardedGet(home, "text/html", deps, signal).catch(
      (error: unknown) => {
        // A homepage that fails still leaves /favicon.ico to try. A blocked
        // host never reaches that fallback.
        if (error instanceof FaviconError && error.reason === "blocked")
          throw error;
        if (signal.aborted) throw error;
        return null;
      },
    );
    const origin = page?.url ?? home;
    const html = page ? new TextDecoder().decode(page.bytes) : "";
    const hrefs = [
      ...declaredIcons(html, origin).map((candidate) => candidate.href),
      new URL("/favicon.ico", origin).href,
    ];
    const unique = [...new Set(hrefs)].slice(0, FAVICON_LIMITS.candidates);
    let blocked = false;
    const icons = await Promise.all(
      unique.map(async (href) => {
        const target = publicHttpsUrl(href);
        if (!target) return null;
        try {
          const file = await guardedGet(target, "image/*", deps, signal);
          return file ? inspectIcon(file.bytes) : null;
        } catch (error) {
          // One bad candidate does not stop the others, except a host that
          // resolved to a private address.
          if (error instanceof FaviconError && error.reason === "blocked")
            blocked = true;
          if (signal.aborted) throw error;
          return null;
        }
      }),
    );
    let best: Icon | null = null;
    for (const icon of icons)
      if (icon && (!best || iconRank(icon) > iconRank(best))) best = icon;
    if (!best && blocked) throw new FaviconError("blocked");
    return best;
  } catch (error) {
    if (error instanceof FaviconError) throw error;
    throw new FaviconError(signal.aborted ? "timeout" : "failed");
  }
}
