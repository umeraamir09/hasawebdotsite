import { describe, expect, it } from "vitest";
import { type PublicEnv, servePublic } from "./public-serving";

type Flags = { address_reserved: number; address_taken: number } | null;

function database(flags: Flags, queries: string[]): D1Database {
  return {
    prepare(sql: string) {
      const statement = {
        bind() {
          return statement;
        },
        async first() {
          queries.push(sql);
          if (sql.includes("address_reserved")) return flags;
          return null;
        },
      };
      return statement;
    },
  } as unknown as D1Database;
}

function environment(
  flags: Flags,
  queries: string[],
  origin?: string,
): PublicEnv {
  return {
    DB: database(flags, queries),
    SITES_BUCKET: {} as R2Bucket,
    PUBLIC_ASSETS_BUCKET: {} as R2Bucket,
    ...(origin === undefined ? {} : { APP_ORIGIN: origin }),
  };
}

const free: Flags = { address_reserved: 0, address_taken: 0 };

async function visit(
  url: string,
  flags: Flags = free,
  { method = "GET", origin }: { method?: string; origin?: string } = {},
) {
  const queries: string[] = [];
  const response = await servePublic(
    new Request(url, { method }),
    environment(flags, queries, origin),
  );
  return {
    response,
    queries,
    text: await response.text(),
  };
}

function asked(queries: string[]) {
  return queries.some((sql) => sql.includes("address_reserved"));
}

describe("unclaimed addresses", () => {
  it("offers a free address at the portfolio root", async () => {
    const { response, text } = await visit("https://maya.hasaweb.site/");
    expect(response.status).toBe(404);
    expect(response.headers.get("X-Robots-Tag")).toContain("noindex");
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(response.headers.get("CDN-Cache-Control")).toBe("no-store");
    expect(response.headers.get("Content-Security-Policy")).toContain(
      "script-src 'none'",
    );
    expect(response.headers.get("Content-Security-Policy")).toContain(
      "style-src 'unsafe-inline'",
    );
    expect(text).toContain("maya.hasaweb.site isn't taken yet");
    expect(text).toContain("This address isn't taken yet");
    expect(text).toContain("It could be yours.");
    expect(text).toContain('id="claim-address"');
    expect(text).toContain('data-cta="claim-address"');
    expect(text).toContain('data-address="maya"');
    expect(text).toContain('href="https://hasaweb.site/sign-in?address=maya"');
    expect(text).toContain('content="noindex, nofollow"');
    expect(text).toContain('property="og:title"');
    expect(text).toContain('property="og:description"');
    expect(text).not.toContain("<script");
    expect(text).not.toContain("Portfolio unavailable");
  });

  it("keeps the same headers and an empty body for HEAD", async () => {
    const { response, text } = await visit("https://maya.hasaweb.site/", free, {
      method: "HEAD",
    });
    expect(response.status).toBe(404);
    expect(response.headers.get("X-Robots-Tag")).toContain("noindex");
    expect(text).toBe("");
  });

  it("lowercases the host and ignores the query string", async () => {
    const { text } = await visit(
      "https://Maya.hasaweb.site/?next=<script>alert(1)</script>",
    );
    expect(text).toContain('data-address="maya"');
    expect(text).not.toContain("<script>");
    expect(text).not.toContain("alert");
  });

  it("sends the sign-in link to a loopback app and otherwise to the apex", async () => {
    const local = await visit("https://maya.hasaweb.site/", free, {
      origin: "http://127.0.0.1:8787",
    });
    expect(local.text).toContain(
      'href="http://127.0.0.1:8787/sign-in?address=maya"',
    );
    const hostile = await visit("https://maya.hasaweb.site/", free, {
      origin: "https://evil.test",
    });
    expect(hostile.text).toContain(
      'href="https://hasaweb.site/sign-in?address=maya"',
    );
    const path = await visit("https://maya.hasaweb.site/", free, {
      origin: "https://hasaweb.site/sign-in",
    });
    expect(path.text).toContain(
      'href="https://hasaweb.site/sign-in?address=maya"',
    );
  });

  it("keeps reserved names on the generic page without a claim lookup", async () => {
    for (const host of ["www", "admin", "demo", "assets"]) {
      const { response, text, queries } = await visit(
        `https://${host}.hasaweb.site/`,
      );
      expect(response.status).toBe(404);
      expect(text).toContain("Portfolio unavailable");
      expect(text).not.toContain("could be yours");
      expect(asked(queries)).toBe(false);
    }
  });

  it("keeps invalid names on the generic page", async () => {
    for (const host of ["ab", "-maya", "maya-", "my_site", "a.b"]) {
      const url = `https://${host}.hasaweb.site/`;
      const { response, text, queries } = await visit(url);
      expect(response.status, url).toBe(404);
      expect(text).toContain("Portfolio unavailable");
      expect(text).not.toContain("could be yours");
      expect(asked(queries)).toBe(false);
    }
    const long = "a".repeat(31);
    const { text } = await visit(`https://${long}.hasaweb.site/`);
    expect(text).toContain("Portfolio unavailable");
    expect(text).not.toContain("could be yours");
  });

  it("does not offer a deny-listed or owned address", async () => {
    for (const flags of [
      { address_reserved: 1, address_taken: 0 },
      { address_reserved: 0, address_taken: 1 },
    ]) {
      const { response, text, queries } = await visit(
        "https://brandname.hasaweb.site/",
        flags,
      );
      expect(response.status).toBe(404);
      expect(text).toContain("Portfolio unavailable");
      expect(text).not.toContain("could be yours");
      expect(text).not.toContain("claim-address");
      expect(asked(queries)).toBe(true);
    }
  });

  it("fails closed when the claim lookup returns nothing", async () => {
    const { text } = await visit("https://maya.hasaweb.site/", null);
    expect(text).toContain("Portfolio unavailable");
    expect(text).not.toContain("could be yours");
  });

  it("keeps other paths on the generic page even when the name is free", async () => {
    for (const path of [
      "/resume",
      "/projects/x",
      "/not-a-page",
      "/robots.txt",
    ]) {
      const { response, text, queries } = await visit(
        `https://maya.hasaweb.site${path}`,
      );
      expect(response.status, path).toBe(404);
      expect(text).toContain("Portfolio unavailable");
      expect(text).not.toContain("could be yours");
      expect(asked(queries), path).toBe(false);
    }
  });

  it("does not offer the asset host, another site, or a POST", async () => {
    const asset = await visit("https://assets.hasaweb.site/");
    expect(asset.text).toContain("Portfolio unavailable");
    expect(asset.text).not.toContain("could be yours");
    const other = await visit("https://maya.example/");
    expect(other.text).not.toContain("could be yours");
    const posted = await visit("https://maya.hasaweb.site/", free, {
      method: "POST",
    });
    expect(posted.response.status).toBe(404);
    expect(posted.text).toContain("Portfolio unavailable");
    expect(asked(posted.queries)).toBe(false);
  });

  it("leaves contact on an unknown host unavailable", async () => {
    const { response, text } = await visit(
      "https://maya.hasaweb.site/_/contact",
    );
    expect(response.status).toBe(404);
    expect(text).not.toContain("could be yours");
  });
});
