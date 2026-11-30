import { describe, expect, it } from "vitest";
import {
  declaredIcons,
  FAVICON_LIMITS,
  type FaviconDeps,
  FaviconError,
  fetchFavicon,
} from "./favicon";

const PUBLIC = ["93.184.216.34", "2606:2800:220:1:248:1893:25c8:1946"];

function png(side: number, extra = 0) {
  const bytes = new Uint8Array(33 + extra);
  bytes.set([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82]);
  const view = new DataView(bytes.buffer);
  view.setUint32(16, side);
  view.setUint32(20, side);
  return bytes;
}
function ico(sides: number[], encoding: "png" | "bmp" = "png") {
  const images = sides.map((side) =>
    encoding === "png" ? png(side) : new Uint8Array(40),
  );
  const bytes = new Uint8Array(
    6 + images.length * 16 + images.reduce((n, i) => n + i.length, 0),
  );
  const view = new DataView(bytes.buffer);
  view.setUint16(2, 1, true);
  view.setUint16(4, images.length, true);
  let offset = 6 + images.length * 16;
  images.forEach((image, index) => {
    const entry = 6 + index * 16;
    bytes[entry] = sides[index] === 256 ? 0 : (sides[index] ?? 0);
    view.setUint32(entry + 8, image.length, true);
    view.setUint32(entry + 12, offset, true);
    bytes.set(image, offset);
    offset += image.length;
  });
  return bytes;
}
function jpeg(side: number) {
  const bytes = new Uint8Array(24);
  bytes.set([255, 216, 255, 192, 0, 17, 8]);
  const view = new DataView(bytes.buffer);
  view.setUint16(7, side);
  view.setUint16(9, side);
  return bytes;
}
function webp(side: number) {
  const bytes = new Uint8Array(32);
  bytes.set([...Buffer.from("RIFF"), 0, 0, 0, 0, ...Buffer.from("WEBPVP8X")]);
  bytes.set([0, 0, 0, 0, 0, 0, 0, 0, 0, 0], 16);
  const value = side - 1;
  bytes.set([value & 255, value >> 8, 0, value & 255, value >> 8, 0], 24);
  return bytes;
}
const svg =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8"><circle cx="4" cy="4" r="4"/></svg>';

type Route = Response | (() => Response | Promise<Response>);
function deps(
  routes: Record<string, Route>,
  resolve: (host: string, call: number) => string[] = () => PUBLIC,
) {
  const requests: string[] = [];
  const calls = new Map<string, number>();
  const result: FaviconDeps & { requests: string[] } = {
    requests,
    fetch: (async (input: RequestInfo | URL, init?: RequestInit) => {
      expect(init?.redirect).toBe("manual");
      expect(init?.credentials).toBe("omit");
      const url = String(input);
      requests.push(url);
      const route = routes[url];
      if (!route) return new Response(null, { status: 404 });
      if (typeof route === "function") return route();
      // Each request gets its own body, as a real fetch would give it.
      return new Response(await route.clone().arrayBuffer(), {
        status: route.status,
        headers: route.headers,
      });
    }) as typeof fetch,
    resolve: async (host) => {
      const call = (calls.get(host) ?? 0) + 1;
      calls.set(host, call);
      return resolve(host, call);
    },
  };
  return result;
}
const html = (links: string) =>
  new Response(`<html><head>${links}</head></html>`, {
    headers: { "Content-Type": "text/html" },
  });
const image = (bytes: Uint8Array) => new Response(bytes as BodyInit);

describe("fetchFavicon discovery", () => {
  it("picks the largest declared icon of at least 64 px", async () => {
    const d = deps({
      "https://example.com/": html(
        '<link rel="icon" href="/small.png" sizes="32x32"><link rel="icon" href="/big.png" sizes="192x192"><link rel="apple-touch-icon" href="https://example.com/touch.png">',
      ),
      "https://example.com/small.png": image(png(32)),
      "https://example.com/big.png": image(png(192)),
      "https://example.com/touch.png": image(png(180)),
      "https://example.com/favicon.ico": image(ico([16, 48])),
    });
    const icon = await fetchFavicon("https://example.com", d);
    expect(icon?.contentType).toBe("image/png");
    expect(icon?.side).toBe(192);
  });

  it("falls back to /favicon.ico and extracts the PNG inside", async () => {
    const d = deps({
      "https://example.com/": html(""),
      "https://example.com/favicon.ico": image(ico([16, 32, 128])),
    });
    const icon = await fetchFavicon("https://example.com", d);
    expect(icon?.contentType).toBe("image/png");
    expect(icon?.side).toBe(128);
    expect(icon?.bytes.byteLength).toBe(33);
  });

  it("falls back to /favicon.ico when the homepage fails", async () => {
    const d = deps({
      "https://example.com/": new Response(null, { status: 500 }),
      "https://example.com/favicon.ico": image(ico([64])),
    });
    expect((await fetchFavicon("https://example.com", d))?.side).toBe(64);
  });

  it("accepts JPEG and WebP and reads their sizes", async () => {
    const jpg = await fetchFavicon(
      "https://a.example.com",
      deps({
        "https://a.example.com/": html('<link rel="icon" href="/i.jpg">'),
        "https://a.example.com/i.jpg": image(jpeg(100)),
      }),
    );
    expect(jpg).toMatchObject({ contentType: "image/jpeg", side: 100 });
    const web = await fetchFavicon(
      "https://b.example.com",
      deps({
        "https://b.example.com/": html('<link rel="icon" href="/i.webp">'),
        "https://b.example.com/i.webp": image(webp(96)),
      }),
    );
    expect(web).toMatchObject({ contentType: "image/webp", side: 96 });
  });

  it("returns cleaned SVG and prefers it over a raster", async () => {
    const d = deps({
      "https://example.com/": html(
        '<link rel="icon" href="/i.png" sizes="256x256"><link rel="icon" href="/i.svg">',
      ),
      "https://example.com/i.png": image(png(256)),
      "https://example.com/i.svg": new Response(
        `<?xml version="1.0"?><!-- c -->${svg}`,
      ),
    });
    const icon = await fetchFavicon("https://example.com", d);
    expect(icon?.contentType).toBe("image/svg+xml");
    expect(new TextDecoder().decode(icon?.bytes)).toBe(svg);
  });

  it("returns null when the site has no icon", async () => {
    const d = deps({ "https://example.com/": html("") });
    expect(await fetchFavicon("https://example.com", d)).toBeNull();
  });

  it("reads relative and protocol-relative hrefs and skips non-https ones", () => {
    const found = declaredIcons(
      `<link rel="shortcut icon" href="a.png"><link rel="icon" href="//cdn.example.com/b.png" sizes="48x48 96x96"><link rel="icon" href="http://example.com/c.png"><link rel="mask-icon" href="/m.svg"><link rel="stylesheet" href="/s.css"><link rel="icon" href="data:image/png;base64,AAAA">`,
      new URL("https://example.com/dir/"),
    );
    expect(found).toEqual([
      { href: "https://cdn.example.com/b.png", size: 96 },
      { href: "https://example.com/dir/a.png", size: 1 },
    ]);
  });
});

describe("fetchFavicon icons that are refused", () => {
  it.each([
    ["a PNG of 63 px", png(63)],
    ["a JPEG of 32 px", jpeg(32)],
    ["a WebP of 48 px", webp(48)],
    ["an ICO of 16 and 32 px", ico([16, 32])],
    ["an ICO of BMP images", ico([128], "bmp")],
    ["a PNG over 4096 px", png(5000)],
    ["a GIF", new Uint8Array([71, 73, 70, 56, 57, 97, 0, 0, 0, 0])],
    ["HTML", new TextEncoder().encode("<html><body>hi</body></html>")],
  ])("refuses %s", async (_name, bytes) => {
    const d = deps({
      "https://example.com/": html('<link rel="icon" href="/i">'),
      "https://example.com/i": image(bytes),
    });
    expect(await fetchFavicon("https://example.com", d)).toBeNull();
  });

  it.each([
    [
      "a script",
      '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>',
    ],
    [
      "an event handler",
      '<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"/>',
    ],
    [
      "a remote image",
      '<svg xmlns="http://www.w3.org/2000/svg"><image href="https://evil.test/a.png"/></svg>',
    ],
    [
      "foreignObject",
      '<svg xmlns="http://www.w3.org/2000/svg"><foreignObject/></svg>',
    ],
  ])("refuses an SVG with %s", async (_name, source) => {
    const d = deps({
      "https://example.com/": html('<link rel="icon" href="/i.svg">'),
      "https://example.com/i.svg": new Response(source),
    });
    expect(await fetchFavicon("https://example.com", d)).toBeNull();
  });

  it("believes the bytes, not the Content-Type", async () => {
    const d = deps({
      "https://example.com/": html('<link rel="icon" href="/i.png">'),
      "https://example.com/i.png": new Response("<html></html>", {
        headers: { "Content-Type": "image/png" },
      }),
    });
    expect(await fetchFavicon("https://example.com", d)).toBeNull();
  });
});

describe("fetchFavicon addresses", () => {
  it.each([
    ["a private IPv4 address", ["10.0.0.5"]],
    ["loopback", ["127.0.0.1"]],
    ["cloud metadata", ["169.254.169.254"]],
    ["IPv6 loopback", ["::1"]],
    ["IPv6 unique local", ["fd12:3456::1"]],
    ["IPv6 link-local", ["fe80::1"]],
    ["an IPv4-mapped private address", ["::ffff:192.168.1.1"]],
    ["a public address mixed with a private one", [...PUBLIC, "10.0.0.5"]],
    ["no address at all", []],
  ])("refuses a host that resolves to %s", async (_name, addresses) => {
    const d = deps({ "https://example.com/": html("") }, () => addresses);
    await expect(fetchFavicon("https://example.com", d)).rejects.toMatchObject({
      reason: "blocked",
    });
    expect(d.requests).toEqual([]);
  });

  it.each([
    "http://example.com",
    "https://127.0.0.1",
    "https://[::1]",
    "https://localhost",
    "https://example.com:8443",
    "https://user@example.com",
  ])("refuses the organization link %s before any lookup", async (site) => {
    const d = deps({});
    await expect(fetchFavicon(site, d)).rejects.toMatchObject({
      reason: "blocked",
    });
    expect(d.requests).toEqual([]);
  });

  it("refuses a name that rebinds to a private address after the response", async () => {
    const d = deps(
      {
        "https://rebind.example.com/": html(
          '<link rel="icon" href="/i.png"><link rel="icon" href="/j.png">',
        ),
        "https://rebind.example.com/i.png": image(png(128)),
        "https://rebind.example.com/j.png": image(png(256)),
      },
      (_host, call) => (call <= 2 ? PUBLIC : ["127.0.0.1"]),
    );
    await expect(
      fetchFavicon("https://rebind.example.com", d),
    ).rejects.toMatchObject({ reason: "blocked" });
  });

  it("refuses a name that rebinds between two requests of one lookup", async () => {
    const d = deps(
      {
        "https://example.com/": html('<link rel="icon" href="/i.png">'),
        "https://example.com/i.png": image(png(128)),
      },
      (_host, call) => (call === 1 ? PUBLIC : ["192.168.0.10"]),
    );
    await expect(fetchFavicon("https://example.com", d)).rejects.toBeInstanceOf(
      FaviconError,
    );
  });

  it("refuses an icon host that resolves to a private address", async () => {
    const d = deps(
      {
        "https://example.com/": html(
          '<link rel="icon" href="https://cdn.example.net/i.png">',
        ),
        "https://cdn.example.net/i.png": image(png(128)),
      },
      (host) => (host === "cdn.example.net" ? ["10.1.1.1"] : PUBLIC),
    );
    // No icon remains and one host resolved privately, so the lookup reports
    // it as blocked instead of "no icon".
    await expect(fetchFavicon("https://example.com", d)).rejects.toMatchObject({
      reason: "blocked",
    });
    expect(d.requests).not.toContain("https://cdn.example.net/i.png");
  });
});

describe("fetchFavicon redirects", () => {
  const redirect = (to: string) =>
    new Response(null, { status: 302, headers: { Location: to } });

  it("follows up to three redirects", async () => {
    const d = deps({
      "https://example.com/": redirect("https://www.example.com/"),
      "https://www.example.com/": redirect("https://www.example.com/home"),
      "https://www.example.com/home": redirect("https://www.example.com/en"),
      "https://www.example.com/en": html('<link rel="icon" href="/i.png">'),
      "https://www.example.com/i.png": image(png(128)),
    });
    expect((await fetchFavicon("https://example.com", d))?.side).toBe(128);
  });

  it("resolves relative icon links against the final page", async () => {
    const d = deps({
      "https://example.com/": redirect("https://www.example.org/start/"),
      "https://www.example.org/start/": html('<link rel="icon" href="i.png">'),
      "https://www.example.org/start/i.png": image(png(128)),
    });
    expect((await fetchFavicon("https://example.com", d))?.side).toBe(128);
  });

  it("stops after the fourth redirect", async () => {
    const routes: Record<string, Route> = {};
    for (let hop = 0; hop < 6; hop++)
      routes[`https://example.com/${hop === 0 ? "" : hop}`] = redirect(
        `https://example.com/${hop + 1}`,
      );
    const d = deps({
      ...routes,
      "https://example.com/favicon.ico": image(png(128)),
    });
    // The homepage chain exceeds three redirects, so only /favicon.ico counts.
    const icon = await fetchFavicon("https://example.com", d);
    expect(icon?.side).toBe(128);
    expect(
      d.requests.filter((url) => /example\.com\/\d$/.test(url)).length,
    ).toBe(FAVICON_LIMITS.redirects);
  });

  it("reports a redirect loop on the icon request", async () => {
    const d = deps({
      "https://example.com/": html('<link rel="icon" href="/loop">'),
      "https://example.com/loop": redirect("https://example.com/loop"),
      "https://example.com/favicon.ico": redirect("https://example.com/loop"),
    });
    expect(await fetchFavicon("https://example.com", d)).toBeNull();
    expect(
      d.requests.filter((url) => url.endsWith("/loop")).length,
    ).toBeLessThanOrEqual(FAVICON_LIMITS.redirects * 2 + 2);
  });

  it.each([
    ["to http", "http://example.com/i.png"],
    ["to a loopback address", "https://127.0.0.1/i.png"],
    ["to localhost", "https://localhost/i.png"],
    ["to another port", "https://example.com:8443/i.png"],
    ["to a data URL", "data:image/png;base64,AAAA"],
  ])("refuses a redirect %s", async (_name, target) => {
    const d = deps({
      "https://example.com/": redirect(target),
      "https://example.com/favicon.ico": redirect(target),
    });
    await expect(fetchFavicon("https://example.com", d)).rejects.toMatchObject({
      reason: "blocked",
    });
  });

  it("refuses a redirect to a host that resolves privately", async () => {
    const d = deps(
      { "https://example.com/": redirect("https://evil.example.net/") },
      (host) => (host === "evil.example.net" ? ["10.0.0.9"] : PUBLIC),
    );
    await expect(fetchFavicon("https://example.com", d)).rejects.toMatchObject({
      reason: "blocked",
    });
    expect(d.requests).toEqual(["https://example.com/"]);
  });
});

describe("fetchFavicon size and time limits", () => {
  it("refuses an icon over 1 MiB by its declared length", async () => {
    const d = deps({
      "https://example.com/": html('<link rel="icon" href="/i.png">'),
      "https://example.com/i.png": new Response(png(128), {
        headers: { "Content-Length": String(FAVICON_LIMITS.bytes + 1) },
      }),
    });
    expect(await fetchFavicon("https://example.com", d)).toBeNull();
  });

  it("stops reading a body that grows past 1 MiB without declaring it", async () => {
    let pulled = 0;
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        pulled += 64 * 1024;
        controller.enqueue(new Uint8Array(64 * 1024));
        if (pulled > 8 * 1024 * 1024) controller.close();
      },
    });
    const d = deps({
      "https://example.com/": html('<link rel="icon" href="/i.png">'),
      "https://example.com/i.png": () => new Response(body),
    });
    expect(await fetchFavicon("https://example.com", d)).toBeNull();
    expect(pulled).toBeLessThan(2 * 1024 * 1024);
  });

  it("accepts an icon just under 1 MiB", async () => {
    const d = deps({
      "https://example.com/": html('<link rel="icon" href="/i.png">'),
      "https://example.com/i.png": image(png(128, FAVICON_LIMITS.bytes - 33)),
    });
    expect((await fetchFavicon("https://example.com", d))?.side).toBe(128);
  });

  it("refuses a homepage over 1 MiB and tries /favicon.ico", async () => {
    const d = deps({
      "https://example.com/": new Response(
        `${" ".repeat(FAVICON_LIMITS.bytes)}<link rel="icon" href="/i.png">`,
      ),
      "https://example.com/i.png": image(png(256)),
      "https://example.com/favicon.ico": image(png(64)),
    });
    expect((await fetchFavicon("https://example.com", d))?.side).toBe(64);
  });

  it("gives up after five seconds", async () => {
    const d = deps({});
    d.fetch = ((_url: RequestInfo | URL, init?: RequestInit) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () =>
          reject(init.signal?.reason),
        );
      })) as typeof fetch;
    const started = Date.now();
    await expect(fetchFavicon("https://example.com", d)).rejects.toMatchObject({
      reason: "timeout",
    });
    expect(Date.now() - started).toBeLessThan(FAVICON_LIMITS.timeoutMs + 1500);
  }, 10_000);
});
