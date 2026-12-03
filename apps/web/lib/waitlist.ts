import { z } from "zod";

export interface WaitlistEnvironment {
  LANDING_MODE?: string;
  WAITLIST_DB: D1Database;
  WAITLIST_LIMITER?: {
    limit(options: { key: string }): Promise<{ success: boolean }>;
  };
}

const MAX_BODY_BYTES = 1024;
const email = z.email().max(254);

async function readBody(request: Request) {
  const reader = request.body?.getReader();
  if (!reader) return null;
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  while (true) {
    const chunk = await reader.read();
    if (chunk.done) break;
    bytes += chunk.value.byteLength;
    if (bytes > MAX_BODY_BYTES) {
      void reader.cancel().catch(() => {});
      return null;
    }
    chunks.push(chunk.value);
  }
  return new Blob(chunks as BlobPart[]).text();
}

function submitted(text: string, json: boolean): unknown {
  if (!json) return new URLSearchParams(text).get("email");
  try {
    return (JSON.parse(text) as { email?: unknown }).email;
  } catch {
    return null;
  }
}

/**
 * Serves a waitlist Worker: the entry page and the signup endpoint only.
 * Returns null when `LANDING_MODE` is not "waitlist", so the launch Worker
 * is unchanged. Every other path is a 404 because this Worker has no
 * database, bucket or auth behind it.
 */
export async function waitlistRequest(
  request: Request,
  env: Partial<WaitlistEnvironment>,
): Promise<Response | null> {
  if (env.LANDING_MODE !== "waitlist") return null;
  const { pathname } = new URL(request.url);
  if (pathname === "/") {
    return request.method === "GET" || request.method === "HEAD"
      ? null
      : new Response("Method not allowed", {
          status: 405,
          headers: { allow: "GET, HEAD" },
        });
  }
  if (pathname !== "/api/waitlist") {
    return new Response("Not found", { status: 404 });
  }
  if (request.method !== "POST") {
    return new Response("Method not allowed", {
      status: 405,
      headers: { allow: "POST" },
    });
  }
  const key = request.headers.get("cf-connecting-ip") ?? "unknown";
  const allowed = (await env.WAITLIST_LIMITER?.limit({ key }))?.success ?? true;
  if (!allowed) {
    return new Response("Too many requests", {
      status: 429,
      headers: { "retry-after": "60" },
    });
  }
  const json = (request.headers.get("content-type") ?? "").startsWith(
    "application/json",
  );
  const text = await readBody(request);
  const parsed = email.safeParse(
    text === null
      ? null
      : submitted(text, json)?.toString().trim().toLowerCase(),
  );
  if (!parsed.success) return reply(json, 422, "invalid");
  if (!env.WAITLIST_DB) return reply(json, 503, "unavailable");
  // A repeat signup answers like a new one, so the list cannot be probed.
  await env.WAITLIST_DB.prepare(
    "INSERT OR IGNORE INTO waitlist (email, created_at) VALUES (?, ?)",
  )
    .bind(parsed.data, Date.now())
    .run();
  return reply(json, 200, "joined");
}

function reply(json: boolean, status: number, result: string) {
  if (json) return Response.json({ result }, { status });
  return new Response(null, {
    status: 303,
    headers: { location: `/?waitlist=${result}` },
  });
}
