import { captureServerException, proxyPostHog } from "@hasaweb/analytics";
// @ts-expect-error OpenNext generates this module at build time.
import handler from "./.open-next/worker.js";
import { privateAssetRequest } from "./lib/assets";
import { editorPreviewRequest } from "./lib/editor/preview-document";
import { previewRequest } from "./lib/editor/preview-route";
import { forwardOwnerRequest } from "./lib/owner-forward";
import { setupRequest } from "./lib/setup-request";

export default {
  async fetch(request: Request, env: CloudflareEnv, ctx: ExecutionContext) {
    try {
      return (
        (await proxyPostHog(request, env)) ??
        (await previewRequest(request, env)) ??
        (await editorPreviewRequest(request, env)) ??
        (await privateAssetRequest(request, env, ctx)) ??
        (await setupRequest(request, env)) ??
        (await forwardOwnerRequest(request, env)) ??
        handler.fetch(request, env, ctx)
      );
    } catch (error) {
      console.error(
        "request failed",
        error instanceof Error ? error.name : "unknown",
      );
      ctx.waitUntil(
        captureServerException(env, error, { worker: "web", handler: "fetch" }),
      );
      return new Response(null, { status: 500 });
    }
  },
} satisfies ExportedHandler<CloudflareEnv>;

export { PublicationAssets } from "./lib/assets/publication-source";
