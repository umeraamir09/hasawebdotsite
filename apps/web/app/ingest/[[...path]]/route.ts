import { proxyPostHog } from "@hasaweb/analytics";
import { getCloudflareContext } from "@opennextjs/cloudflare";

export const dynamic = "force-dynamic";

// The web Worker handles /ingest before OpenNext. This route covers
// `pnpm dev:web`, which does not load worker.ts.
async function handle(request: Request) {
  try {
    const { env } = await getCloudflareContext({ async: true });
    return (
      (await proxyPostHog(request, env)) ?? new Response(null, { status: 404 })
    );
  } catch {
    return new Response(null, { status: 204 });
  }
}

export { handle as GET, handle as HEAD, handle as OPTIONS, handle as POST };
