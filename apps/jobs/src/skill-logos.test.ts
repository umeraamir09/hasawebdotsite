import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { sqliteD1 } from "../../../packages/db/test/sqlite-d1";
import {
  ensureSkillIconIndex,
  resolveSkillLogo,
  searchSkillLogos,
  storedSkillLogo,
} from "./skill-logos";

const NOW = Date.UTC(2027, 0, 4, 12);
const DAY = 86_400_000;
const json = (body: unknown, init: ResponseInit = {}) =>
  new Response(JSON.stringify(body), {
    status: 200,
    headers: { "Content-Type": "application/json; charset=utf-8" },
    ...init,
  });
const info = (name: string, license = "MIT") => ({
  name,
  author: { name: "An author", url: "https://example.test/author" },
  license: {
    title: license,
    spdx: license,
    url: "https://example.test/license",
  },
});
const COLLECTIONS: Record<string, string[]> = {
  logos: [
    "react",
    "docker",
    "docker-icon",
    "nextjs-icon",
    "huge-icon",
    "bad-icon",
  ],
  devicon: ["react", "docker", "huge", "bad", "vue"],
  "skill-icons": ["react-dark", "docker"],
  "simple-icons": ["react", "convex"],
};
const SHAPE = (fill: string) => `<path fill="${fill}" d="M0 0h10v10H0z"/>`;
const BODIES: Record<string, string> = {
  "logos:react": SHAPE("#00d8ff"),
  "logos:docker-icon": SHAPE("#2496ed"),
  "logos:nextjs-icon": SHAPE("#000"),
  "logos:huge-icon": `<path d="${"M0 0h1v1z".repeat(5000)}"/>`,
  "logos:bad-icon": "<script>alert(1)</script><text>x</text>",
  "devicon:huge": SHAPE("#123456"),
  "devicon:bad": SHAPE("#654321"),
  "devicon:vue": SHAPE("#42b883"),
  "logos:docker": SHAPE("#0db7ed"),
  "devicon:docker": SHAPE("#1d63ed"),
  "skill-icons:docker": SHAPE("#2496ed"),
  "simple-icons:convex": SHAPE("#f00"),
};

type Call = { url: URL; init: RequestInit | undefined };
function iconify(options: { failIndex?: boolean } = {}) {
  const calls: Call[] = [];
  const fetchMock = vi.fn(
    async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(String(input));
      calls.push({ url, init });
      if (url.pathname === "/collection") {
        if (options.failIndex) return new Response("nope", { status: 503 });
        const prefix = url.searchParams.get("prefix") ?? "";
        return json({
          prefix,
          info: info(prefix, prefix === "simple-icons" ? "CC0-1.0" : "MIT"),
          uncategorized: COLLECTIONS[prefix] ?? [],
          hidden: [],
        });
      }
      const prefix = url.pathname.replace(/^\/|\.json$/g, "");
      const icons: Record<string, unknown> = {};
      const notFound: string[] = [];
      for (const name of (url.searchParams.get("icons") ?? "").split(",")) {
        const body = BODIES[`${prefix}:${name}`];
        if (body) icons[name] = { body };
        else notFound.push(name);
      }
      return json({
        prefix,
        width: 24,
        height: 24,
        icons,
        not_found: notFound,
      });
    },
  );
  vi.stubGlobal("fetch", fetchMock);
  return { calls, fetchMock };
}
function world() {
  const db = sqliteD1();
  const env = {
    DB: db,
    APP_ENV: "test",
    ICONIFY_ORIGIN: "http://iconify.test",
  };
  return { db, env, rows: (query: string) => db.sqlite.prepare(query).all() };
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("skill icon index", () => {
  it("loads each set once with its license and names", async () => {
    const { env, rows } = world();
    const { calls } = iconify();
    await ensureSkillIconIndex(env, NOW);
    expect(
      calls.map((call) => call.url.searchParams.get("prefix")).sort(),
    ).toEqual(["devicon", "logos", "simple-icons", "skill-icons"]);
    expect(
      rows(
        "SELECT prefix, license_spdx, author, icon_count FROM skill_icon_set ORDER BY prefix",
      ),
    ).toEqual([
      {
        prefix: "devicon",
        license_spdx: "MIT",
        author: "An author",
        icon_count: 5,
      },
      {
        prefix: "logos",
        license_spdx: "MIT",
        author: "An author",
        icon_count: 6,
      },
      {
        prefix: "simple-icons",
        license_spdx: "CC0-1.0",
        author: "An author",
        icon_count: 2,
      },
      {
        prefix: "skill-icons",
        license_spdx: "MIT",
        author: "An author",
        icon_count: 2,
      },
    ]);
    await ensureSkillIconIndex(env, NOW + 29 * DAY);
    expect(calls).toHaveLength(4);
    await ensureSkillIconIndex(env, NOW + 31 * DAY);
    expect(calls).toHaveLength(8);
  });

  it("keeps the old index when a refresh fails", async () => {
    const { env, rows } = world();
    iconify();
    await ensureSkillIconIndex(env, NOW);
    iconify({ failIndex: true });
    await ensureSkillIconIndex(env, NOW + 31 * DAY);
    expect(rows("SELECT count(*) AS n FROM skill_icon_name")).toEqual([
      { n: 15 },
    ]);
  });

  it("sends only https-or-fixture requests without redirects or credentials", async () => {
    const { env } = world();
    const { calls } = iconify();
    await ensureSkillIconIndex(env, NOW);
    for (const { url, init } of calls) {
      expect(url.origin).toBe("http://iconify.test");
      expect(init?.redirect).toBe("manual");
      expect(init?.signal).toBeInstanceOf(AbortSignal);
      expect(init?.headers).toEqual({ Accept: "application/json" });
    }
  });

  it("ignores the fixture origin outside local and test", async () => {
    const { db } = world();
    const { calls } = iconify();
    await ensureSkillIconIndex(
      { DB: db, APP_ENV: "production", ICONIFY_ORIGIN: "http://iconify.test" },
      NOW,
    );
    expect(
      calls.every((call) => call.url.origin === "https://api.iconify.design"),
    ).toBe(true);
  });

  it.each([
    [
      "a redirect",
      () =>
        new Response(null, {
          status: 302,
          headers: { Location: "https://evil.test/" },
        }),
    ],
    [
      "a non-JSON body",
      () =>
        new Response("<html>", {
          status: 200,
          headers: { "Content-Type": "text/html" },
        }),
    ],
    [
      "an error status",
      () =>
        new Response("{}", {
          status: 500,
          headers: { "Content-Type": "application/json" },
        }),
    ],
    [
      "a declared size over the cap",
      () =>
        new Response("{}", {
          status: 200,
          headers: {
            "Content-Type": "application/json",
            "Content-Length": "9999999",
          },
        }),
    ],
    [
      "a body over the cap without a length",
      () =>
        new Response(`{"x":"${"a".repeat(1_100_000)}"}`, {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
    ],
    [
      "invalid JSON",
      () =>
        new Response("{", {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
    ],
    ["an invalid shape", () => json({ prefix: "logos" })],
  ])("stores nothing for %s", async (_label, respond) => {
    const { env, rows } = world();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => respond()),
    );
    await ensureSkillIconIndex(env, NOW);
    expect(rows("SELECT count(*) AS n FROM skill_icon_set")).toEqual([
      { n: 0 },
    ]);
  });

  it("stops at the timeout", async () => {
    const { env, rows } = world();
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: unknown, init?: RequestInit) => {
        init?.signal?.throwIfAborted();
        throw new DOMException("The operation timed out", "TimeoutError");
      }),
    );
    await ensureSkillIconIndex(env, NOW);
    expect(rows("SELECT count(*) AS n FROM skill_icon_set")).toEqual([
      { n: 0 },
    ]);
  });
});

describe("resolving a skill logo", () => {
  it("matches by name, fetches once and stores the cleaned icon with its license", async () => {
    const { env, rows } = world();
    const { calls } = iconify();
    const logo = await resolveSkillLogo(env, { name: "Docker" }, NOW);
    expect(logo?.iconId).toBe("logos:docker-icon");
    expect(logo?.svg).toMatch(
      /^<svg xmlns="http:\/\/www.w3.org\/2000\/svg" viewBox="0 0 24 24"><path fill="#2496ed"/,
    );
    expect(
      rows("SELECT icon_id, license_title, author FROM skill_icon"),
    ).toEqual([
      {
        icon_id: "logos:docker-icon",
        license_title: "MIT",
        author: "An author",
      },
    ]);
    const iconCalls = calls.filter(
      (call) => call.url.pathname !== "/collection",
    );
    expect(iconCalls).toHaveLength(1);
    // The second time costs no request.
    await resolveSkillLogo(env, { name: "docker" }, NOW);
    expect(
      calls.filter((call) => call.url.pathname !== "/collection"),
    ).toHaveLength(1);
  });

  it("takes the set priority and the matcher's aliases", async () => {
    const { env } = world();
    iconify();
    expect(
      (await resolveSkillLogo(env, { name: "React.js" }, NOW))?.iconId,
    ).toBe("logos:react");
    expect((await resolveSkillLogo(env, { name: "Vue.js" }, NOW))?.iconId).toBe(
      "devicon:vue",
    );
    expect((await resolveSkillLogo(env, { name: "Convex" }, NOW))?.iconId).toBe(
      "simple-icons:convex",
    );
  });

  it("returns nothing for an unknown name and sends no icon request", async () => {
    const { env } = world();
    const { calls } = iconify();
    expect(
      await resolveSkillLogo(env, { name: "Underwater basket weaving" }, NOW),
    ).toBeNull();
    expect(
      calls.filter((call) => call.url.pathname !== "/collection"),
    ).toHaveLength(0);
  });

  it("moves to the next candidate when an icon is too large or unsafe", async () => {
    const { env, rows } = world();
    iconify();
    expect((await resolveSkillLogo(env, { name: "Huge" }, NOW))?.iconId).toBe(
      "devicon:huge",
    );
    expect(
      rows(
        "SELECT icon_id, svg IS NULL AS rejected FROM skill_icon ORDER BY icon_id",
      ),
    ).toEqual([
      { icon_id: "devicon:huge", rejected: 0 },
      { icon_id: "logos:huge-icon", rejected: 1 },
    ]);
    const { calls } = iconify();
    expect(await resolveSkillLogo(env, { name: "Huge" }, NOW)).toMatchObject({
      iconId: "devicon:huge",
    });
    expect(
      calls.filter((call) => call.url.pathname !== "/collection"),
    ).toHaveLength(0);
  });

  it("fetches at most two icons for one skill", async () => {
    const { env } = world();
    const { calls } = iconify();
    await resolveSkillLogo(env, { name: "Bad" }, NOW);
    expect(
      calls.filter((call) => call.url.pathname !== "/collection").length,
    ).toBeLessThanOrEqual(2);
  });

  it("honors none and an explicit icon", async () => {
    const { env } = world();
    const { calls } = iconify();
    expect(
      await resolveSkillLogo(env, { name: "Docker", iconId: "none" }, NOW),
    ).toBeNull();
    expect(calls).toHaveLength(0);
    expect(
      (
        await resolveSkillLogo(
          env,
          { name: "Docker", iconId: "devicon:vue" },
          NOW,
        )
      )?.iconId,
    ).toBe("devicon:vue");
    // An icon no set lists is not fetched.
    const before = calls.length;
    expect(
      await resolveSkillLogo(
        env,
        { name: "Docker", iconId: "logos:nope" },
        NOW,
      ),
    ).toBeNull();
    expect(
      calls.filter((call) => call.url.pathname !== "/collection"),
    ).toHaveLength(
      calls
        .slice(0, before)
        .filter((call) => call.url.pathname !== "/collection").length,
    );
  });

  it("does not fetch when the network is down", async () => {
    const { env, rows } = world();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("offline");
      }),
    );
    expect(await resolveSkillLogo(env, { name: "Docker" }, NOW)).toBeNull();
    expect(rows("SELECT count(*) AS n FROM skill_icon")).toEqual([{ n: 0 }]);
  });
});

describe("Publish reads", () => {
  it("returns the stored icon without any request", async () => {
    const { env, db } = world();
    iconify();
    const shown = await resolveSkillLogo(env, { name: "Docker" }, NOW);
    const { fetchMock } = iconify();
    expect(await storedSkillLogo(db, { name: "Docker" })).toBe(shown?.svg);
    expect(
      await storedSkillLogo(db, {
        name: "docker",
        iconId: "logos:docker-icon",
      }),
    ).toBe(shown?.svg);
    expect(
      await storedSkillLogo(db, { name: "Docker", iconId: "none" }),
    ).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("gives no logo for an icon that was never stored", async () => {
    const { env, db } = world();
    iconify();
    await ensureSkillIconIndex(env, NOW);
    const { fetchMock } = iconify();
    expect(await storedSkillLogo(db, { name: "Docker" })).toBeNull();
    expect(
      await storedSkillLogo(db, { name: "x", iconId: "logos:react" }),
    ).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("skips a rejected icon the way the editor does", async () => {
    const { env, db } = world();
    iconify();
    const shown = await resolveSkillLogo(env, { name: "Huge" }, NOW);
    expect(await storedSkillLogo(db, { name: "Huge" })).toBe(shown?.svg);
  });
});

describe("index refresh", () => {
  it("shares one refresh between requests that arrive together", async () => {
    const { env } = world();
    const { calls } = iconify();
    await Promise.all([
      ensureSkillIconIndex(env, NOW),
      ensureSkillIconIndex(env, NOW),
      resolveSkillLogo(env, { name: "Docker" }, NOW),
    ]);
    expect(
      calls.filter((call) => call.url.pathname === "/collection"),
    ).toHaveLength(4);
  });
});

describe("searching", () => {
  it("lists matching icons, best first, and stores what it fetched", async () => {
    const { env, rows } = world();
    const { calls } = iconify();
    const found = await searchSkillLogos(env, "docker", NOW);
    expect(found.map((logo) => logo.iconId)).toEqual([
      "logos:docker",
      "devicon:docker",
      "skill-icons:docker",
      "logos:docker-icon",
    ]);
    // One request per set, four at most.
    const iconCalls = calls.filter(
      (call) => call.url.pathname !== "/collection",
    );
    expect(iconCalls.length).toBeLessThanOrEqual(4);
    expect(rows("SELECT count(*) AS n FROM skill_icon")).toEqual([{ n: 4 }]);
    const again = calls.length;
    await searchSkillLogos(env, "docker", NOW);
    expect(calls).toHaveLength(again);
  });

  it("returns nothing for an empty query and never searches wordmarks", async () => {
    const { env } = world();
    iconify();
    expect(await searchSkillLogos(env, "  ", NOW)).toEqual([]);
    expect(
      await searchSkillLogos(env, "%_'\"; DROP TABLE skill_icon", NOW),
    ).toEqual([]);
  });
});
