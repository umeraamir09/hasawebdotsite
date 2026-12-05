import {
  type AppearanceModel,
  AssetImage,
  appearanceAttributes,
  ContactForm,
  decorationModelSchema,
  type LayoutModel,
  PortfolioAvatar,
  PortfolioLayout,
  PortfolioProfile,
  PortfolioProject,
  PortfolioResume,
  PortfolioSection,
  WorkLogoImage,
} from "@hasaweb/components";
import {
  assetSchema,
  componentModelSchema,
  fileSchema,
  modelAssetUrls,
  normalizeDisplayStrings,
  profileAssetUrls,
  profileModelSchema,
  projectModelSchema,
  withinBounds,
} from "@hasaweb/components/model";
import { isWebUrl } from "@hasaweb/schema";
import { renderToStaticMarkup } from "react-dom/server";
import { z } from "zod";
import { partSchema, type RenderPart, renderPart } from "./parts";
import type { RenderContext } from "./response-policy";

export type { RenderContext } from "./response-policy";
export {
  PAGE_UNAVAILABLE_HTML,
  portfolioHeaders,
  unavailableResponse,
} from "./response-policy";

const imagePartSchema = z.strictObject({
  kind: z.literal("asset"),
  asset: assetSchema,
  usage: z.enum(["avatar", "banner", "image", "logo"]),
  decoration: decorationModelSchema.default("none"),
  // Avatar only: the enabled Face Reveal photo.
  faceReveal: assetSchema.optional(),
});
export type PlatformAssets = {
  cssUrl: string;
  scriptUrl: string;
  // Published /resume only. It paints the PDF into the sheet. Other pages
  // do not load it.
  resumeScriptUrl?: string;
  // The retained stylesheet of a custom palette (`customPaletteCss`). It is
  // required exactly when the appearance has a custom color.
  paletteUrl?: string;
  origin?: string;
};
export const FRAGMENT_BOUNDS = {
  maxNodes: 256,
  maxDepth: 32,
  maxString: 4096,
  maxBytes: 12_288,
  outputBudget: { maxBytes: 262_144, fixedMarkupBytes: 24_576 },
};
export const FRAGMENT_MAX_OUTPUT_BYTES = 262_144;
const fragmentSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("project"), entry: projectModelSchema }),
  z.strictObject({
    kind: z.literal("components"),
    components: z.array(componentModelSchema),
  }),
  z.strictObject({ kind: z.literal("profile"), profile: profileModelSchema }),
  z.strictObject({
    kind: z.literal("component"),
    component: componentModelSchema,
  }),
  z.strictObject({ kind: z.literal("resume-page"), file: fileSchema }),
  // The published form inside a bounded contact section. Fixed markup.
  z.strictObject({
    kind: z.literal("contact-form"),
    id: z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,127}$/),
  }),
]);
export type RenderFragment =
  | z.infer<typeof fragmentSchema>
  | RenderPart
  | z.infer<typeof imagePartSchema>;
export type FragmentResult =
  | { status: "ready"; html: string }
  | { status: "needs_partitioning" }
  | { status: "invalid" };
export function renderFragment(
  input: unknown,
  { assetOrigins = [] }: { assetOrigins?: readonly string[] } = {},
): FragmentResult {
  if (!withinBounds(input, FRAGMENT_BOUNDS))
    return { status: "needs_partitioning" };
  const part = partSchema.safeParse(input);
  if (part.success) return { status: "ready", html: renderPart(part.data) };
  const image = imagePartSchema.safeParse(input);
  if (image.success) {
    const { asset, usage, decoration, faceReveal } = image.data;
    if (faceReveal && usage !== "avatar") return { status: "invalid" };
    if (
      [asset, faceReveal].some(
        (item) =>
          item?.state === "ready" &&
          !assetOrigins.includes(new URL(item.url).origin),
      )
    )
      return { status: "invalid" };
    if (usage === "logo")
      return asset.state === "ready"
        ? {
            status: "ready",
            html: renderToStaticMarkup(<WorkLogoImage url={asset.url} />),
          }
        : { status: "invalid" };
    const html = renderToStaticMarkup(
      usage === "avatar" ? (
        <PortfolioAvatar
          asset={asset}
          decoration={decoration}
          faceReveal={faceReveal}
        />
      ) : (
        <AssetImage asset={asset} kind={usage} />
      ),
    );
    return new TextEncoder().encode(html).byteLength > FRAGMENT_MAX_OUTPUT_BYTES
      ? { status: "needs_partitioning" }
      : { status: "ready", html };
  }
  const parsed = fragmentSchema.safeParse(input);
  if (!parsed.success) return { status: "invalid" };
  const fragment = parsed.data;
  if (fragment.kind === "contact-form")
    return {
      status: "ready",
      html: renderToStaticMarkup(<ContactForm id={fragment.id} mode="live" />),
    };
  const components =
    fragment.kind === "components"
      ? fragment.components
      : fragment.kind === "component"
        ? [fragment.component]
        : [];
  const ready = (image: { state: string; url?: string }) =>
    image.state === "ready" && image.url ? [image.url] : [];
  const urls =
    fragment.kind === "profile"
      ? profileAssetUrls(fragment.profile)
      : fragment.kind === "project"
        ? ready(fragment.entry.image)
        : fragment.kind === "resume-page"
          ? fragment.file.state === "ready"
            ? [fragment.file.url, fragment.file.viewUrl]
            : []
          : modelAssetUrls(components);
  if (urls.some((url) => !assetOrigins.includes(new URL(url).origin)))
    return { status: "invalid" };
  const html = renderToStaticMarkup(
    fragment.kind === "profile" ? (
      <PortfolioProfile profile={normalizeDisplayStrings(fragment.profile)} />
    ) : fragment.kind === "project" ? (
      <PortfolioProject entry={normalizeDisplayStrings(fragment.entry)} />
    ) : fragment.kind === "resume-page" ? (
      <PortfolioResume file={fragment.file} />
    ) : (
      components.map((component) => (
        <PortfolioSection
          key={component.id}
          component={normalizeDisplayStrings(component)}
        />
      ))
    ),
  );
  if (new TextEncoder().encode(html).byteLength > FRAGMENT_MAX_OUTPUT_BYTES)
    return { status: "needs_partitioning" };
  return { status: "ready", html };
}
function platformUrl(value: string, origin: string | undefined): string {
  if (!/^\/platform\/[a-f0-9]{16,64}[a-z0-9._-]*\.(?:css|js)$/.test(value))
    throw new Error("Platform assets require immutable content-hashed paths");
  if (origin && (!isWebUrl(origin) || new URL(origin).origin !== origin))
    throw new Error("Expected a platform asset origin");
  return `${origin ?? ""}${value}`;
}
function escapeText(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}
// The stylesheet comes first so the browser fetches both platform files in
// parallel. The script is deliberately render-blocking: its first statement
// applies the visitor's stored light/dark choice before <body> is parsed.
// Appearance attributes are validated against the approved catalog.
// Search and sharing tags of one published page. Values are plain text and
// absolute HTTP(S) URLs; every one is escaped into an attribute.
export type DocumentMetadata = {
  description: string;
  canonicalUrl: string;
  image: { url: string; alt: string } | null;
};
function metadataTags(title: string, metadata: DocumentMetadata): string {
  for (const url of [metadata.canonicalUrl, metadata.image?.url])
    if (url !== undefined && !isWebUrl(url))
      throw new Error("Metadata URLs must be absolute HTTP(S) URLs");
  const tag = (attribute: "name" | "property", key: string, value: string) =>
    `<meta ${attribute}="${key}" content="${escapeText(value)}">`;
  const { description, canonicalUrl, image } = metadata;
  return [
    description ? tag("name", "description", description) : "",
    `<link rel="canonical" href="${escapeText(canonicalUrl)}">`,
    tag("property", "og:type", "website"),
    tag("property", "og:url", canonicalUrl),
    tag("property", "og:title", title),
    description ? tag("property", "og:description", description) : "",
    image ? tag("property", "og:image", image.url) : "",
    image?.alt ? tag("property", "og:image:alt", image.alt) : "",
    tag("name", "twitter:card", image ? "summary_large_image" : "summary"),
  ].join("");
}
export function documentShell({
  markup,
  title,
  context,
  assets,
  appearance,
  metadata,
}: {
  markup: string;
  title: string;
  context: RenderContext;
  assets: PlatformAssets;
  appearance: AppearanceModel;
  // Published pages only. Previews stay noindex and carry no sharing tags.
  metadata?: DocumentMetadata;
}): string {
  if (metadata && context !== "public")
    throw new Error("Only published pages carry search metadata");
  const attributes = Object.entries(appearanceAttributes(appearance))
    .map(([name, value]) => ` ${name}="${escapeText(value)}"`)
    .join("");
  if (Boolean(appearance.customColor) !== Boolean(assets.paletteUrl))
    throw new Error("A custom color needs exactly its palette stylesheet");
  const palette = assets.paletteUrl
    ? `<link rel="stylesheet" href="${platformUrl(assets.paletteUrl, assets.origin)}">`
    : "";
  const resumeScript = assets.resumeScriptUrl
    ? `<script src="${platformUrl(assets.resumeScriptUrl, assets.origin)}"></script>`
    : "";
  return `<!doctype html><html lang="en"${attributes}><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${context === "preview" ? '<meta name="robots" content="noindex,nofollow,noarchive">' : ""}<title>${escapeText(title)}</title>${metadata ? metadataTags(title, metadata) : ""}<link rel="stylesheet" href="${platformUrl(assets.cssUrl, assets.origin)}">${palette}<script src="${platformUrl(assets.scriptUrl, assets.origin)}"></script></head><body>${markup}${resumeScript}</body></html>`;
}
// The header and footer of one published page. Finalization reads the
// layout fields from the sealed source; the preview derives the same fields
// from its display model (`layoutModel`).
export function portfolioDocumentFrame(layout: LayoutModel) {
  const marker = "HASA_CONTROLLED_PAGE_FRAME";
  const html = renderToStaticMarkup(
    <PortfolioLayout layout={layout}>{marker}</PortfolioLayout>,
  );
  const [open, close] = html.split(marker);
  if (!open || !close) throw new Error("Portfolio frame missing");
  return { open, close };
}
