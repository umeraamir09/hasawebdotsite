import {
  cleanSkillSvg,
  parseSkillIconId,
  SKILL_ICON_SETS,
  type SkillIconSet,
  skillIconCandidates,
} from "@hasaweb/schema";
import { z } from "zod";

// Skill logos come from four Iconify sets. The owner API matches a skill name
// to an icon, fetches the icon once, cleans it and stores it in D1 with its
// set's license. Publish reads the stored copy and inlines it, so visitors
// never contact Iconify. See docs/architecture.md, "Skill logos".

export type SkillLogoEnv = {
  DB: D1Database;
  APP_ENV: string;
  // A stand-in for Iconify. Read only when APP_ENV is local or test.
  ICONIFY_ORIGIN?: string | undefined;
};

const ICONIFY_ORIGIN = "https://api.iconify.design";
const FETCH_TIMEOUT_MS = 5_000;
// A set's index is about 100 KiB of JSON; a batch of 24 icons is under 200 KiB.
const COLLECTION_MAX_BYTES = 1_048_576;
const ICON_MAX_BYTES = 524_288;
const INDEX_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;
const RETRY_AFTER_FAILURE_MS = 60_000;
// One request fetches at most this many single icons. A rejected icon moves
// the match to the next candidate, which is the only reason for a second.
const MATCH_FETCHES = 2;
export const SEARCH_LIMIT = 24;
const NAME_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const NAME_CHUNK = 1_500;

function origin(env: SkillLogoEnv): string {
  const local = ["local", "test"].includes(env.APP_ENV);
  if (!local || !env.ICONIFY_ORIGIN) return ICONIFY_ORIGIN;
  const url = new URL(env.ICONIFY_ORIGIN);
  if (url.origin !== env.ICONIFY_ORIGIN)
    throw new Error("Invalid ICONIFY_ORIGIN");
  return url.origin;
}

// The one outbound call. https only (a local stand-in may use http), no
// redirects, a 5 second timeout, a byte cap counted while streaming, and a JSON
// content type. Any failure is null: the caller treats it as "not available
// now" and nothing is stored, so the next request tries again.
async function iconify(
  env: SkillLogoEnv,
  path: string,
  maxBytes: number,
): Promise<unknown> {
  const url = new URL(path, `${origin(env)}/`);
  if (url.protocol !== "https:" && !["local", "test"].includes(env.APP_ENV))
    return null;
  let response: Response;
  try {
    response = await fetch(url, {
      redirect: "manual",
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
  } catch {
    return null;
  }
  const type = response.headers.get("Content-Type")?.split(";")[0]?.trim();
  if (
    response.status !== 200 ||
    type !== "application/json" ||
    !response.body
  ) {
    void response.body?.cancel().catch(() => {});
    return null;
  }
  const declared = Number(response.headers.get("Content-Length") ?? 0);
  if (declared > maxBytes) {
    void response.body.cancel().catch(() => {});
    return null;
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: false });
  let bytes = 0;
  let text = "";
  try {
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) break;
      bytes += chunk.value.byteLength;
      if (bytes > maxBytes) {
        void reader.cancel().catch(() => {});
        return null;
      }
      text += decoder.decode(chunk.value, { stream: true });
    }
    return JSON.parse(text + decoder.decode());
  } catch {
    void reader.cancel().catch(() => {});
    return null;
  } finally {
    reader.releaseLock();
  }
}

const collectionSchema = z.object({
  prefix: z.string(),
  title: z.string().max(200).optional(),
  info: z.object({
    name: z.string().max(200),
    author: z.object({
      name: z.string().max(200),
      url: z.string().max(500).optional(),
    }),
    license: z.object({
      title: z.string().max(200),
      spdx: z.string().max(100).optional(),
      url: z.string().max(500).optional(),
    }),
  }),
  uncategorized: z.array(z.string().max(100)).max(20_000).optional(),
  categories: z
    .record(z.string(), z.array(z.string().max(100)).max(20_000))
    .optional(),
  hidden: z.array(z.string().max(100)).max(20_000).optional(),
});
const iconDataSchema = z.object({
  body: z.string().max(ICON_MAX_BYTES),
  width: z.number().finite().positive().optional(),
  height: z.number().finite().positive().optional(),
  left: z.number().finite().optional(),
  top: z.number().finite().optional(),
  // Iconify's transform fields. The assembled SVG does not apply them, so an
  // icon that sets any of them is rejected instead of drawn wrong.
  hFlip: z.undefined().optional(),
  vFlip: z.undefined().optional(),
  rotate: z.undefined().optional(),
});
const iconsSchema = z.object({
  width: z.number().finite().positive().optional(),
  height: z.number().finite().positive().optional(),
  icons: z.record(z.string(), z.unknown()),
  not_found: z.array(z.string()).optional(),
});

// When each database's index may be refreshed again after a failed request.
const pausedUntil = new WeakMap<D1Database, number>();
// The refresh in progress, so requests that arrive together share one.
const refreshing = new WeakMap<D1Database, Promise<void>>();

/**
 * Loads the index of any set that is missing or older than 30 days: at most
 * four requests, and none while every set is fresh. A failed request leaves
 * that set as it was and pauses refreshing for a minute in this isolate.
 */
export function ensureSkillIconIndex(
  env: SkillLogoEnv,
  now = Date.now(),
): Promise<void> {
  const running = refreshing.get(env.DB);
  if (running) return running;
  const work = refreshIndex(env, now).finally(() => refreshing.delete(env.DB));
  refreshing.set(env.DB, work);
  return work;
}

async function refreshIndex(env: SkillLogoEnv, now: number): Promise<void> {
  const known = await env.DB.prepare(
    "SELECT prefix, fetched_at FROM skill_icon_set",
  ).all<{ prefix: string; fetched_at: number }>();
  const fetched = new Map(
    known.results.map((row) => [row.prefix, row.fetched_at]),
  );
  const due = SKILL_ICON_SETS.filter(
    (set) => now - (fetched.get(set) ?? 0) > INDEX_MAX_AGE_MS,
  );
  if (!due.length || now < (pausedUntil.get(env.DB) ?? 0)) return;
  const loaded = await Promise.all(
    due.map(async (set) => {
      const body = await iconify(
        env,
        `/collection?prefix=${set}&info=true`,
        COLLECTION_MAX_BYTES,
      );
      const parsed = collectionSchema.safeParse(body);
      return parsed.success && parsed.data.prefix === set
        ? { set, collection: parsed.data }
        : null;
    }),
  );
  if (loaded.some((entry) => entry === null))
    pausedUntil.set(env.DB, now + RETRY_AFTER_FAILURE_MS);
  const statements: D1PreparedStatement[] = [];
  for (const entry of loaded) {
    if (!entry) continue;
    const { set, collection } = entry;
    const hidden = new Set(collection.hidden ?? []);
    const names = [
      ...new Set([
        ...(collection.uncategorized ?? []),
        ...Object.values(collection.categories ?? {}).flat(),
      ]),
    ].filter((name) => NAME_PATTERN.test(name) && !hidden.has(name));
    if (!names.length) continue;
    const { info } = collection;
    statements.push(
      env.DB.prepare(
        `INSERT INTO skill_icon_set (prefix, title, license_title, license_spdx, license_url, author, author_url, icon_count, fetched_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(prefix) DO UPDATE SET title = excluded.title, license_title = excluded.license_title,
           license_spdx = excluded.license_spdx, license_url = excluded.license_url, author = excluded.author,
           author_url = excluded.author_url, icon_count = excluded.icon_count, fetched_at = excluded.fetched_at`,
      ).bind(
        set,
        info.name,
        info.license.title,
        info.license.spdx ?? null,
        info.license.url ?? null,
        info.author.name,
        info.author.url ?? null,
        names.length,
        now,
      ),
      env.DB.prepare("DELETE FROM skill_icon_name WHERE prefix = ?").bind(set),
    );
    for (let at = 0; at < names.length; at += NAME_CHUNK)
      statements.push(
        env.DB.prepare(
          "INSERT INTO skill_icon_name (prefix, name) SELECT ?, value FROM json_each(?)",
        ).bind(set, JSON.stringify(names.slice(at, at + NAME_CHUNK))),
      );
  }
  if (statements.length) await env.DB.batch(statements);
}

type Candidate = {
  id: string;
  indexed: boolean;
  cached: boolean;
  svg: string | null;
};

// Which of a skill's candidate icons the sets list, and which of those are
// stored. One query: both lookups use primary keys.
async function lookup(db: D1Database, ids: string[]): Promise<Candidate[]> {
  const pairs = ids
    .map((id) => parseSkillIconId(id))
    .filter((pair) => pair !== null);
  if (!pairs.length)
    return ids.map((id) => ({ id, indexed: false, cached: false, svg: null }));
  const marks = pairs.map(() => "(?, ?)").join(", ");
  const rows = await db
    .prepare(
      `SELECT n.prefix || ':' || n.name AS id, i.icon_id IS NOT NULL AS cached, i.svg AS svg
       FROM skill_icon_name n
       LEFT JOIN skill_icon i ON i.icon_id = n.prefix || ':' || n.name
       WHERE (n.prefix, n.name) IN (VALUES ${marks})`,
    )
    .bind(...pairs.flatMap((pair) => [pair.set, pair.name]))
    .all<{ id: string; cached: number; svg: string | null }>();
  const byId = new Map(rows.results.map((row) => [row.id, row]));
  return ids.map((id) => {
    const row = byId.get(id);
    return {
      id,
      indexed: row !== undefined,
      cached: row?.cached === 1,
      svg: row?.svg ?? null,
    };
  });
}

function assemble(
  icon: z.infer<typeof iconDataSchema>,
  defaults: { width?: number | undefined; height?: number | undefined },
): string {
  const width = icon.width ?? defaults.width ?? 16;
  const height = icon.height ?? defaults.height ?? 16;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${icon.left ?? 0} ${icon.top ?? 0} ${width} ${height}">${icon.body}</svg>`;
}

// Fetches icons of one set in one request, cleans them and stores each result.
// A rejected icon is stored with no SVG so it is not fetched again. Returns the
// cleaned SVG of each icon the response settled, or null for a rejected one. An
// icon missing from the result had no answer (the request failed) and nothing
// of it was stored.
async function fetchIcons(
  env: SkillLogoEnv,
  set: SkillIconSet,
  names: string[],
  now: number,
): Promise<Map<string, string | null>> {
  const settled = new Map<string, string | null>();
  if (!names.length) return settled;
  const body = await iconify(
    env,
    `/${set}.json?icons=${names.map(encodeURIComponent).join(",")}`,
    ICON_MAX_BYTES,
  );
  const parsed = iconsSchema.safeParse(body);
  if (!parsed.success) return settled;
  const statements: D1PreparedStatement[] = [];
  for (const name of names) {
    const id = `${set}:${name}`;
    const raw = parsed.data.icons[name];
    // No entry and not reported missing: the response did not answer for it.
    if (raw === undefined && !parsed.data.not_found?.includes(name)) continue;
    const icon = iconDataSchema.safeParse(raw);
    const svg = icon.success
      ? cleanSkillSvg(assemble(icon.data, parsed.data), id)
      : null;
    settled.set(id, svg);
    statements.push(
      env.DB.prepare(
        `INSERT INTO skill_icon (icon_id, prefix, svg, license_title, license_spdx, license_url, author, fetched_at)
         SELECT ?, prefix, ?, license_title, license_spdx, license_url, author, ? FROM skill_icon_set WHERE prefix = ?
         ON CONFLICT(icon_id) DO NOTHING`,
      ).bind(id, svg, now, set),
    );
  }
  if (statements.length) await env.DB.batch(statements);
  return settled;
}

export type SkillLogo = { iconId: string; svg: string };

/**
 * The first candidate icon that exists in a set and was not rejected. With
 * `fetches` above zero, an icon that is not stored yet is fetched first. Used
 * by the owner API (which fetches) and by Publish (which only reads), so the
 * two choose the same icon whenever the owner has seen a logo in the editor.
 */
async function matchAutomatic(
  db: D1Database,
  name: string,
  fetcher?: { env: SkillLogoEnv; now: number },
): Promise<SkillLogo | null> {
  const candidates = await lookup(db, skillIconCandidates(name));
  let remaining = fetcher ? MATCH_FETCHES : 0;
  for (const candidate of candidates) {
    if (!candidate.indexed) continue;
    if (candidate.cached) {
      if (candidate.svg !== null)
        return { iconId: candidate.id, svg: candidate.svg };
      continue;
    }
    if (remaining === 0) return null;
    remaining--;
    const parsed = parseSkillIconId(candidate.id);
    if (!parsed) continue;
    if (!fetcher) return null;
    const settled = await fetchIcons(
      fetcher.env,
      parsed.set,
      [parsed.name],
      fetcher.now,
    );
    if (!settled.has(candidate.id)) return null;
    const svg = settled.get(candidate.id);
    if (svg) return { iconId: candidate.id, svg };
  }
  return null;
}

/**
 * Resolves one skill entry for the editor: the explicit icon, or the automatic
 * match. Fetches at most two icons, and the index only when it is due.
 */
export async function resolveSkillLogo(
  env: SkillLogoEnv,
  entry: { name: string; iconId?: string | undefined },
  now = Date.now(),
): Promise<SkillLogo | null> {
  if (entry.iconId === "none") return null;
  await ensureSkillIconIndex(env, now);
  if (entry.iconId === undefined)
    return matchAutomatic(env.DB, entry.name, { env, now });
  const [candidate] = await lookup(env.DB, [entry.iconId]);
  if (!candidate?.indexed) return null;
  if (candidate.cached)
    return candidate.svg === null
      ? null
      : { iconId: candidate.id, svg: candidate.svg };
  const parsed = parseSkillIconId(candidate.id);
  if (!parsed) return null;
  const svg = (await fetchIcons(env, parsed.set, [parsed.name], now)).get(
    candidate.id,
  );
  return svg ? { iconId: candidate.id, svg } : null;
}

/**
 * The stored logo for Publish: reads only, never fetches. An entry whose icon
 * was never shown in the editor and is not stored gets no logo.
 */
export async function storedSkillLogo(
  db: D1Database,
  entry: { name: string; iconId?: string | undefined },
): Promise<string | null> {
  if (entry.iconId === "none") return null;
  if (entry.iconId === undefined)
    return (await matchAutomatic(db, entry.name))?.svg ?? null;
  const [candidate] = await lookup(db, [entry.iconId]);
  return candidate?.indexed ? candidate.svg : null;
}

const WORDMARK = "-wordmark";
/**
 * Icons whose name contains the query, best match first: the exact name, then
 * names that start with it, then the sets in priority order. Fetches the icons
 * it returns that are not stored yet, one request per set (at most four).
 */
export async function searchSkillLogos(
  env: SkillLogoEnv,
  query: string,
  now = Date.now(),
): Promise<SkillLogo[]> {
  const needle = query
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  if (!needle) return [];
  await ensureSkillIconIndex(env, now);
  const priority = SKILL_ICON_SETS.map(
    (set, index) => `WHEN '${set}' THEN ${index}`,
  ).join(" ");
  const found = await env.DB.prepare(
    `SELECT prefix, name FROM skill_icon_name
     WHERE instr(name, ?) > 0 AND substr(name, -9) != ?
     ORDER BY name = ? DESC, instr(name, ?) = 1 DESC, CASE prefix ${priority} END, length(name), name
     LIMIT ${SEARCH_LIMIT}`,
  )
    .bind(needle, WORDMARK, needle, needle)
    .all<{ prefix: SkillIconSet; name: string }>();
  const ids = found.results.map((row) => `${row.prefix}:${row.name}`);
  const stored = await lookup(env.DB, ids);
  const svgs = new Map(
    stored.filter((item) => item.cached).map((item) => [item.id, item.svg]),
  );
  const missing = new Map<SkillIconSet, string[]>();
  for (const row of found.results)
    if (!svgs.has(`${row.prefix}:${row.name}`))
      missing.set(row.prefix, [...(missing.get(row.prefix) ?? []), row.name]);
  const fetched = await Promise.all(
    [...missing].map(([set, names]) => fetchIcons(env, set, names, now)),
  );
  for (const settled of fetched)
    for (const [id, svg] of settled) svgs.set(id, svg);
  return ids.flatMap((id) => {
    const svg = svgs.get(id);
    return svg ? [{ iconId: id, svg }] : [];
  });
}
