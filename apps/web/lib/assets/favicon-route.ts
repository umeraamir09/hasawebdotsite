import {
  failPrivateAsset,
  privateAssets,
  type SessionIdentity,
} from "@hasaweb/db";
import type { PrivateAssetEnvironment } from ".";
import {
  type FaviconDeps,
  FaviconError,
  fetchFavicon,
  resolveOverHttps,
} from "./favicon";
import { UploadError } from "./formats";
import { publicHttpsUrl } from "./public-address";
import { privateAssetKey } from "./stream";

const BODY_BYTES = 2_048;
// The Worker's own fetch, looked up on each call, with the DNS over HTTPS
// resolver. Tests and fixtures pass their own.
const productionDeps: FaviconDeps = {
  fetch: (input, init) => fetch(input, init),
  resolve: resolveOverHttps,
};

/**
 * `POST /api/assets/favicon` with `{ "url": "https://example.com" }`. Finds
 * the site's icon, stores it as a ready `logo` asset of the current owner and
 * answers 201 `{ found: true, id, contentType, bytes, sourceUrl }`. A site
 * with no usable icon, or a lookup that a limit stopped, answers 200
 * `{ found: false, reason }` and stores nothing.
 */
export async function faviconRequest(
  request: Request,
  env: PrivateAssetEnvironment,
  identity: SessionIdentity,
  headers: Record<string, string>,
  deps: FaviconDeps = productionDeps,
): Promise<Response> {
  const text = await request.text();
  if (text.length > BODY_BYTES) throw new UploadError(413);
  let site: unknown;
  try {
    site = (JSON.parse(text) as { url?: unknown }).url;
  } catch {
    throw new UploadError(400);
  }
  if (typeof site !== "string" || !publicHttpsUrl(site))
    return Response.json({ found: false, reason: "blocked" }, { headers });
  const repository = privateAssets(env.DB, identity);
  if (!(await repository.authorizedPortfolio())) throw new UploadError(401);
  let icon: Awaited<ReturnType<typeof fetchFavicon>>;
  try {
    icon = await fetchFavicon(site, deps);
  } catch (error) {
    if (!(error instanceof FaviconError)) throw error;
    return Response.json({ found: false, reason: error.reason }, { headers });
  }
  if (!icon)
    return Response.json({ found: false, reason: "none" }, { headers });
  const row = await repository.createPending({
    id: crypto.randomUUID(),
    kind: "logo",
    contentType: icon.contentType,
    bytes: 0,
  });
  if (!row) throw new UploadError(409);
  try {
    const stored = await env.DRAFT_BUCKET.put(
      privateAssetKey(row),
      icon.bytes,
      {
        httpMetadata: { contentType: icon.contentType },
        onlyIf: { etagDoesNotMatch: "*" },
      },
    );
    if (!stored) throw new UploadError(409, true);
    if (!(await repository.finalize(row.id, icon.bytes.byteLength)))
      throw new UploadError(401);
  } catch (error) {
    const state = await failPrivateAsset(env.DB, row).catch(() => null);
    if (state?.status === "failed")
      await env.DRAFT_BUCKET.delete(privateAssetKey(row)).catch(() => {});
    throw error;
  }
  return Response.json(
    {
      found: true,
      id: row.id,
      contentType: icon.contentType,
      bytes: icon.bytes.byteLength,
      sourceUrl: site,
    },
    { status: 201, headers },
  );
}
