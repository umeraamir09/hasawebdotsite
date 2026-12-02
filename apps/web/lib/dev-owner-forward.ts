import { isLocalProbe } from "@hasaweb/config";

/**
 * Forwards an owner API request to the jobs Worker under `next dev`, which has
 * no Worker entry. Production never reaches this: `worker.ts` forwards every
 * `/api/owner` path first (see `owner-forward.ts`). Next reports its own host
 * name (`localhost`) as the request origin, but jobs accepts only
 * `APP_ORIGIN`, so the request is rebuilt on that origin.
 */
export async function forwardOwnerRequestInDev(
  request: Request,
  env: { APP_ENV: string; APP_ORIGIN?: string; OWNER_API: Fetcher },
): Promise<Response> {
  if (!env.APP_ORIGIN || !isLocalProbe(request, env.APP_ENV))
    return new Response(null, { status: 404 });
  const { pathname, search } = new URL(request.url);
  const response = await env.OWNER_API.fetch(
    new Request(new URL(pathname + search, env.APP_ORIGIN), request),
  );
  // The Miniflare response class is not a global Response, which Next rejects.
  return new Response(response.body, response);
}
