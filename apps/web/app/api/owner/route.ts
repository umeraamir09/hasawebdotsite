import { getCloudflareContext } from "@opennextjs/cloudflare";
import { forwardOwnerRequestInDev } from "../../../lib/dev-owner-forward";

export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  const { env } = await getCloudflareContext({ async: true });
  return forwardOwnerRequestInDev(request, env);
}
// Other methods answer 405 from the jobs router, as in production.
export const POST = GET;
export const PUT = GET;
export const DELETE = GET;
