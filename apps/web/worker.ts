// @ts-expect-error OpenNext generates this module at build time.
import handler from "./.open-next/worker.js";
import { privateAssetRequest } from "./lib/assets";
import { editorPreviewRequest } from "./lib/editor/preview-document";
import { previewRequest } from "./lib/editor/preview-route";
import { forwardOwnerRequest } from "./lib/owner-forward";
import { setupRequest } from "./lib/setup-request";
import { type WaitlistEnvironment, waitlistRequest } from "./lib/waitlist";

export default {
  async fetch(request: Request, env: CloudflareEnv, ctx: ExecutionContext) {
    return (
      (await waitlistRequest(request, env as Partial<WaitlistEnvironment>)) ??
      (await previewRequest(request, env)) ??
      (await editorPreviewRequest(request, env)) ??
      (await privateAssetRequest(request, env, ctx)) ??
      (await setupRequest(request, env)) ??
      (await forwardOwnerRequest(request, env)) ??
      handler.fetch(request, env, ctx)
    );
  },
} satisfies ExportedHandler<CloudflareEnv>;

export { PublicationAssets } from "./lib/assets/publication-source";
