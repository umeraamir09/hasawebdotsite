import { publicAnalyticsConfig } from "@hasaweb/analytics";
import { getCloudflareContext } from "@opennextjs/cloudflare";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const { env } = await getCloudflareContext({ async: true });
    return Response.json(publicAnalyticsConfig(env), {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch {
    return Response.json(
      { enabled: false },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  }
}
