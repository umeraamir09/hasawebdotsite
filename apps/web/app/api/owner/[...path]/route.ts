import { getCloudflareContext } from "@opennextjs/cloudflare";
import { forwardOwnerRequestInDev } from "../../../../lib/dev-owner-forward";

export const dynamic = "force-dynamic";
async function handle(request: Request) {
  const { env } = await getCloudflareContext({ async: true });
  return forwardOwnerRequestInDev(request, env);
}

export { handle as GET, handle as POST, handle as PUT, handle as DELETE };
