import {
  type DraftDoc,
  isCleanSkillSvg,
  skillIconIdSchema,
  skillLogoKey,
} from "@hasaweb/schema";
import { z } from "zod";

// Browser adapter for the owner API's skill logo routes. The server matches a
// skill name to a logo in four Iconify sets, fetches and cleans it, and keeps
// it in its own cache, so this browser never contacts Iconify. Every response
// is parsed strictly and the SVG is checked again before it is drawn.

const logoSchema = z.strictObject({
  iconId: skillIconIdSchema,
  svg: z.string().refine(isCleanSkillSvg),
});
export type SkillLogo = z.infer<typeof logoSchema>;
const resolveSchema = z.strictObject({ logo: logoSchema.nullable() });
const searchSchema = z.strictObject({ logos: z.array(logoSchema).max(24) });

type Entry = { name: string; iconId?: string | undefined };

// What the server said for one logo key. A logo is kept for the page's life.
// A null (no logo) is kept for a minute: the server also answers null while
// Iconify is unreachable, and the skill should get another try after that. A
// failed request is not kept at all.
const answers = new Map<string, { logo: SkillLogo | null; at: number }>();
const NONE_MS = 60_000;
function known(memory: string): SkillLogo | null | undefined {
  const answer = answers.get(memory);
  if (!answer) return undefined;
  if (answer.logo === null && Date.now() - answer.at > NONE_MS) {
    answers.delete(memory);
    return undefined;
  }
  return answer.logo;
}
// A pass asks for at most this many new keys, so a pasted list of skills
// cannot start hundreds of requests. The rest resolve on the next pass.
const LOOKUPS_PER_PASS = 24;
const CONCURRENCY = 4;

async function call(
  ownerId: string,
  path: string,
  init: RequestInit,
  signal: AbortSignal,
) {
  const response = await fetch(`/api/owner/skill-logos/${path}`, {
    ...init,
    cache: "no-store",
    credentials: "same-origin",
    headers: {
      "X-Expected-Owner-Id": ownerId,
      ...(init.body === undefined
        ? {}
        : { "Content-Type": "application/json" }),
    },
    signal,
  });
  if (!response.ok) throw new Error("Skill logos unavailable");
  return response.json();
}

/**
 * The answer this page already has for a skill: a logo, null for none, or
 * undefined when it has not asked yet.
 */
export function rememberedSkillLogo(
  ownerId: string,
  entry: Entry,
): SkillLogo | null | undefined {
  const key = skillLogoKey(entry);
  return key === null ? null : known(`${ownerId}\n${key}`);
}

// Lookups in flight, keyed like `answers`. Every caller for one key shares a
// request, and the request is dropped once no caller is waiting for it.
const inFlight = new Map<
  string,
  { result: Promise<SkillLogo | null>; abort: AbortController; waiting: number }
>();
// At most CONCURRENCY lookups run at once across the page; the rest queue.
let running = 0;
const queued: Array<() => void> = [];
async function gated<T>(signal: AbortSignal, work: () => Promise<T>) {
  if (running >= CONCURRENCY)
    await new Promise<void>((resolve) => queued.push(resolve));
  running++;
  try {
    signal.throwIfAborted();
    return await work();
  } finally {
    running--;
    queued.shift()?.();
  }
}

/** The logo the server would draw for this skill, or null for none. */
export async function resolveSkillLogo(
  ownerId: string,
  entry: Entry,
  signal: AbortSignal,
): Promise<SkillLogo | null> {
  const key = skillLogoKey(entry);
  if (key === null) return null;
  const memory = `${ownerId}\n${key}`;
  const remembered = known(memory);
  if (remembered !== undefined) return remembered;
  signal.throwIfAborted();
  let lookup = inFlight.get(memory);
  if (!lookup) {
    const abort = new AbortController();
    const body = {
      name: entry.name,
      ...(entry.iconId ? { iconId: entry.iconId } : {}),
    };
    const result = gated(abort.signal, async () => {
      const logo = resolveSchema.parse(
        await call(
          ownerId,
          "resolve",
          { method: "POST", body: JSON.stringify(body) },
          abort.signal,
        ),
      ).logo;
      answers.set(memory, { logo, at: Date.now() });
      return logo;
    }).finally(() => {
      if (inFlight.get(memory)?.abort === abort) inFlight.delete(memory);
    });
    lookup = { result, abort, waiting: 0 };
    inFlight.set(memory, lookup);
  }
  const shared = lookup;
  shared.waiting++;
  return new Promise((resolve, reject) => {
    let left = false;
    const leave = () => {
      if (left) return false;
      left = true;
      signal.removeEventListener("abort", stop);
      shared.waiting--;
      return true;
    };
    const stop = () => {
      if (!leave()) return;
      if (shared.waiting === 0) {
        shared.abort.abort();
        inFlight.delete(memory);
      }
      reject(signal.reason);
    };
    signal.addEventListener("abort", stop, { once: true });
    shared.result.then(
      (logo) => {
        if (leave()) resolve(logo);
      },
      (cause: unknown) => {
        if (leave()) reject(cause);
      },
    );
  });
}

/** Icons whose name contains the query, best match first. */
export async function searchSkillLogos(
  ownerId: string,
  query: string,
  signal: AbortSignal,
): Promise<SkillLogo[]> {
  const found = await call(
    ownerId,
    `search?q=${encodeURIComponent(query)}`,
    { method: "GET" },
    signal,
  );
  return searchSchema.parse(found).logos;
}

/**
 * The logos for every skill in a draft, keyed by `skillLogoKey`, for the
 * preview to project with. A skill whose lookup fails shows its name alone.
 */
export async function resolveDraftSkillLogos(
  ownerId: string,
  draft: DraftDoc,
  signal: AbortSignal,
): Promise<Map<string, string>> {
  const logos = new Map<string, string>();
  const missing = new Map<string, Entry>();
  for (const component of draft.components) {
    if (component.type !== "skills") continue;
    for (const entry of component.data.entries) {
      const key = skillLogoKey(entry);
      if (key === null) continue;
      const remembered = known(`${ownerId}\n${key}`);
      if (remembered) logos.set(key, remembered.svg);
      else if (remembered === undefined && missing.size < LOOKUPS_PER_PASS)
        missing.set(key, entry);
    }
  }
  const queue = [...missing];
  await Promise.all(
    Array.from({ length: Math.min(CONCURRENCY, queue.length) }, async () => {
      for (let next = queue.shift(); next; next = queue.shift()) {
        const [key, entry] = next;
        try {
          const logo = await resolveSkillLogo(ownerId, entry, signal);
          if (logo) logos.set(key, logo.svg);
        } catch {
          // The skill shows its name alone until a later pass succeeds.
          signal.throwIfAborted();
        }
      }
    }),
  );
  return logos;
}

// An image cannot read the page's styles, so the picker's thumbnails carry the
// two neutral colors themselves. They sit on a fixed light chip.
const THUMBNAIL_STYLE =
  "<style>.sl-fill-ink{fill:#20241e}.sl-fill-page{fill:#fff}.sl-stroke-ink{stroke:#20241e}.sl-stroke-page{stroke:#fff}</style>";

/** A data URL for an <img>, so the picker never injects markup into the page. */
export function skillLogoImage(svg: string): string {
  const open = svg.indexOf(">") + 1;
  const themed = `${svg.slice(0, open)}${THUMBNAIL_STYLE}${svg.slice(open)}`;
  return `data:image/svg+xml,${encodeURIComponent(themed)}`;
}
