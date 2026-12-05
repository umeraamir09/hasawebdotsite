import {
  type AssetPurpose,
  type CaseStudyDocument,
  type ComponentOf,
  type ComponentType,
  caseStudyPath,
  caseStudyRichTextContentSchema,
  componentRegistry,
  DRAFT_MAX_BYTES,
  type DraftDoc,
  draftWebUrlSchema,
  emptyRichText,
  idSchema,
  isCleanSkillSvg,
  isSafeLink,
  isWebUrl,
  profileSchema,
  ROLE_MAX,
  ROLES_MAX,
  requestedSubdomainSchema,
  richTextContentSchema,
  skillLogoKey,
  timeZoneSchema,
  URL_MAX_BYTES,
} from "@hasaweb/schema";
import { z } from "zod";
import {
  appearanceModelSchema,
  decorationModelSchema,
  displayAppearance,
  displayDecoration,
} from "./appearance";
import { pagePathSchema } from "./frames";
import { GRAPH_MAX_DAYS, validGraphDays } from "./graph";
import { yieldPreviewTask } from "./preview-task";

export const assetSchema = z.discriminatedUnion("state", [
  z.strictObject({ state: z.literal("missing") }),
  z.strictObject({ state: z.literal("unavailable") }),
  z.strictObject({
    state: z.literal("ready"),
    url: z.string().refine(isWebUrl),
    alt: z.string(),
  }),
]);
export type DisplayAsset = z.infer<typeof assetSchema>;
// A published or privately previewed resume PDF. `url` downloads the file;
// `viewUrl` serves the same bytes for embedded viewing on /resume.
export const fileSchema = z.discriminatedUnion("state", [
  z.strictObject({ state: z.literal("missing") }),
  z.strictObject({ state: z.literal("unavailable") }),
  z.strictObject({
    state: z.literal("ready"),
    url: z.string().refine(isWebUrl),
    viewUrl: z.string().refine(isWebUrl),
  }),
]);
export type DisplayFile = z.infer<typeof fileSchema>;
const linkSchema = z.strictObject({
  label: z.string(),
  href: z.string().refine(isSafeLink),
});
type ProjectDisplay = Omit<
  ComponentOf<"projects">["data"]["entries"][number],
  "id" | "image" | "caseStudy"
> & {
  id?: string | undefined;
  image: DisplayAsset;
  caseStudyPath?: string | undefined;
};
// Entry ids let the editor's canvas name a draft field. The renderer prints
// them only in editing mode, so published markup never carries them.
export const projectModelSchema = z.strictObject({
  id: idSchema.optional(),
  title: z.string(),
  summary: z.string(),
  technologies: z.array(z.string()),
  contribution: z.string(),
  codeUrl: draftWebUrlSchema.optional(),
  demoUrl: draftWebUrlSchema.optional(),
  image: assetSchema,
  caseStudyPath: pagePathSchema.optional(),
}) satisfies z.ZodType<ProjectDisplay>;
const {
  id: _workId,
  logo: _workLogo,
  favicon: _workFavicon,
  ...workFields
} = componentRegistry["work-experience"].schema.shape.entries.element.shape;
// The logo is one picture in the 40 px circle: the uploaded file, else the
// favicon fetched for the organization's own site. Absent shows the initial.
export const workLogoSchema = z.strictObject({
  url: z.string().refine(isWebUrl),
});
const workSchema = z.strictObject({
  id: idSchema.optional(),
  ...workFields,
  logo: workLogoSchema.optional(),
});
const identity = { id: idSchema };
// The graph a section can show. `ready` carries preview data the owner
// already fetched. `live` is the published placeholder that the visitor's
// browser fills from the graph endpoint. Anything else is unavailable.
const graphModelSchema = z.discriminatedUnion("state", [
  z.strictObject({ state: z.literal("unavailable") }),
  z.strictObject({ state: z.literal("live") }),
  z.strictObject({
    state: z.literal("ready"),
    fetchedAt: z.string().max(64),
    days: z
      .array(z.strictObject({ date: z.string().max(10), count: z.number() }))
      .min(1)
      .max(GRAPH_MAX_DAYS),
  }),
]);
export type GraphModel = z.infer<typeof graphModelSchema>;
const schemas = {
  projects: z.strictObject({
    ...identity,
    type: z.literal("projects"),
    data: z.strictObject({ entries: z.array(projectModelSchema) }),
  }),
  skills: z.strictObject({
    ...identity,
    type: z.literal("skills"),
    data: z.strictObject({
      groups: z.array(
        z.strictObject({
          name: z.string(),
          skills: z.array(
            z.strictObject({
              name: z.string(),
              // Cleaned SVG from the owner API's cache, drawn inline.
              logo: z.string().refine(isCleanSkillSvg).optional(),
            }),
          ),
        }),
      ),
    }),
  }),
  "work-experience": z.strictObject({
    ...identity,
    type: z.literal("work-experience"),
    data: z.strictObject({ entries: z.array(workSchema) }),
  }),
  text: z.strictObject({
    ...identity,
    type: z.literal("text"),
    data: componentRegistry.text.schema.extend({ body: richTextContentSchema }),
  }),
  github: z.strictObject({
    ...identity,
    type: z.literal("github"),
    data: z.strictObject({
      username: componentRegistry.github.schema.shape.username,
      graph: graphModelSchema,
    }),
  }),
  contact: z.strictObject({
    ...identity,
    type: z.literal("contact"),
    // `live` posts to the portfolio's `/_/contact`. `preview` never sends.
    // `links` are the profile links, shown beside the form.
    data: z.strictObject({
      mode: z.enum(["live", "preview"]),
      links: z.array(linkSchema),
    }),
  }),
} satisfies Record<ComponentType, z.ZodType>;
export const componentModelSchema = z.discriminatedUnion("type", [
  schemas.projects,
  schemas.skills,
  schemas["work-experience"],
  schemas.text,
  schemas.github,
  schemas.contact,
]);
export const profileModelSchema = profileSchema
  .pick({ name: true, bio: true, location: true })
  .extend({
    // The roles with text, in order. Absent when there are none.
    roles: z
      .array(z.string().min(1).max(ROLE_MAX))
      .min(1)
      .max(ROLES_MAX)
      .optional(),
    // Present only when the clock is on and a time zone is set.
    clock: z.strictObject({ timeZone: timeZoneSchema }).optional(),
    avatar: assetSchema,
    banner: assetSchema,
    // Absent means no decoration, the draft default.
    decoration: decorationModelSchema.default("none"),
    // Present only while Face Reveal is enabled. A disabled second photo
    // stays private in the draft and never reaches the display model.
    faceReveal: z.strictObject({ image: assetSchema }).optional(),
    links: z.array(linkSchema),
    // Present only when the profile has a resume; it also serves /resume.
    resume: fileSchema.optional(),
    // Whether the portfolio has a contact section, for the Let's talk button.
    contact: z.boolean().optional(),
  });
// What the header shows: the address label as the wordmark and links to the
// sections that exist. The resume link follows `profile.resume`.
export const siteModelSchema = z.strictObject({
  address: requestedSubdomainSchema.optional(),
  projects: z.boolean(),
});
export type SiteModel = z.infer<typeof siteModelSchema>;
export const portfolioModelSchema = z.strictObject({
  profile: profileModelSchema,
  site: siteModelSchema.optional(),
  components: z.array(componentModelSchema),
  // Absent means the approved defaults (Leaf, DM Sans, system).
  appearance: appearanceModelSchema.optional(),
});
export type PortfolioModel = z.infer<typeof portfolioModelSchema>;
export type ProfileModel = PortfolioModel["profile"];
export type ComponentModel = PortfolioModel["components"][number];
export type ProjectionOptions = {
  resolveAsset: (asset: {
    assetId: string;
    purpose: AssetPurpose;
  }) =>
    | { state: "ready"; url: string; viewUrl?: string | undefined }
    | { state: "unavailable" };
  assetOrigins: readonly string[];
  // Absent: no graph data. `live`: the published placeholder. Otherwise the
  // owner-authorized fetch for one username, shown only when it matches.
  graph?: "live" | GraphPreview | null | undefined;
  // `live` only in published output. Absent renders the preview-only form.
  contact?: "live" | undefined;
  // The address label for the header wordmark. Only the owner's own preview
  // passes it; other projections leave the draft's address out.
  address?: string | undefined;
  // Cleaned skill logo SVG by `skillLogoKey`. A skill without an entry shows
  // its name alone.
  skillLogos?: ReadonlyMap<string, string> | undefined;
  // The editor's canvas shows an untouched sample text section as an empty
  // title and body, so the owner can type in it. Every other projection
  // omits untouched samples.
  editingSamples?: boolean | undefined;
};
export type GraphPreview = {
  username: string;
  fetchedAt: string;
  days: { date: string; count: number }[];
};

function trustedUrl(value: string | undefined, options: ProjectionOptions) {
  return (
    value !== undefined &&
    isWebUrl(value) &&
    options.assetOrigins.includes(new URL(value).origin)
  );
}
function resolveFile(
  reference: { assetId: string } | undefined,
  options: ProjectionOptions,
): DisplayFile {
  if (!reference) return { state: "missing" };
  const resolved = options.resolveAsset({
    assetId: reference.assetId,
    purpose: "resume",
  });
  if (resolved.state !== "ready") return { state: "unavailable" };
  const viewUrl = resolved.viewUrl ?? resolved.url;
  if (!trustedUrl(resolved.url, options) || !trustedUrl(viewUrl, options))
    return { state: "unavailable" };
  return { state: "ready", url: resolved.url, viewUrl };
}
/** Owner-supplied asset URLs in a display model, for origin rechecks. */
export function modelAssetUrls(
  components: readonly ComponentModel[],
): string[] {
  return components.flatMap((component) =>
    component.type === "projects"
      ? component.data.entries.flatMap((entry) =>
          entry.image.state === "ready" ? [entry.image.url] : [],
        )
      : component.type === "work-experience"
        ? component.data.entries.flatMap((entry) =>
            entry.logo ? [entry.logo.url] : [],
          )
        : [],
  );
}

// Blank roles are drafts in progress and never show. Publication applies the
// same rules when it reads the candidate (publication-preparation.ts).
export function displayRoleAndClock(
  profile: DraftDoc["profile"],
): Pick<ProfileModel, "roles" | "clock"> {
  const roles = (profile.roles ?? []).filter((role) => role.trim());
  return {
    ...(roles.length ? { roles } : {}),
    ...(profile.clock && profile.timeZone
      ? { clock: { timeZone: profile.timeZone } }
      : {}),
  };
}
// Every ready profile asset URL: the images, including the enabled Face
// Reveal photo, and the resume's download and viewing URLs.
export function profileAssetUrls(profile: ProfileModel): string[] {
  return [
    ...[profile.avatar, profile.banner, profile.faceReveal?.image].flatMap(
      (image) => (image?.state === "ready" ? [image.url] : []),
    ),
    ...(profile.resume?.state === "ready"
      ? [profile.resume.url, profile.resume.viewUrl]
      : []),
  ];
}

function resolveImage(
  reference: { assetId: string; alt?: string | undefined } | undefined,
  purpose: AssetPurpose,
  options: ProjectionOptions,
): DisplayAsset {
  if (!reference) return { state: "missing" };
  const resolved = options.resolveAsset({
    assetId: reference.assetId,
    purpose,
  });
  if (
    resolved.state !== "ready" ||
    !isWebUrl(resolved.url) ||
    !options.assetOrigins.includes(new URL(resolved.url).origin)
  )
    return { state: "unavailable" };
  return { state: "ready", url: resolved.url, alt: reference.alt ?? "" };
}

type Adapters = {
  [K in ComponentType]: (
    component: ComponentOf<K>,
    draft: DraftDoc,
    options: ProjectionOptions,
  ) => Generator<void, Extract<ComponentModel, { type: K }>>;
};
function* mapRows<T, U>(
  rows: readonly T[],
  map: (row: T) => U,
): Generator<void, U[]> {
  const result: U[] = [];
  for (const row of rows) {
    yield;
    result.push(map(row));
  }
  return result;
}
const adapters = {
  *projects({ id, data }, _draft, options) {
    const entries = yield* mapRows(
      data.entries,
      ({
        id: entry,
        title,
        summary,
        technologies,
        contribution,
        codeUrl,
        demoUrl,
        image,
        caseStudy,
      }) => ({
        id: entry,
        title,
        summary,
        technologies,
        contribution,
        ...(codeUrl ? { codeUrl } : {}),
        ...(demoUrl ? { demoUrl } : {}),
        image: resolveImage(image, "project", options),
        ...(caseStudy ? { caseStudyPath: caseStudyPath(caseStudy.slug) } : {}),
      }),
    );
    return { id, type: "projects", data: { entries } };
  },
  *skills({ id, data }, _draft, options) {
    type Skill = { name: string; logo?: string };
    const groups = yield* mapRows(data.categories, (category) => ({
      name: category.name,
      skills: [] as Skill[],
    }));
    const byId = new Map<string, { name: string; skills: Skill[] }>();
    for (let i = 0; i < data.categories.length; i++) {
      yield;
      const category = data.categories[i];
      const group = groups[i];
      if (category && group) byId.set(category.id, group);
    }
    const ungrouped = { name: "", skills: [] as Skill[] };
    groups.push(ungrouped);
    for (const entry of data.entries) {
      yield;
      const group = entry.categoryId ? byId.get(entry.categoryId) : ungrouped;
      const key = skillLogoKey(entry);
      const logo = key ? options.skillLogos?.get(key) : undefined;
      group?.skills.push({ name: entry.name, ...(logo ? { logo } : {}) });
    }
    const visible = [];
    for (const group of groups) {
      yield;
      if (group.skills.length) visible.push(group);
    }
    return { id, type: "skills", data: { groups: visible } };
  },
  *"work-experience"({ id, data }, _draft, options) {
    const entries = yield* mapRows(
      data.entries,
      ({
        id: entry,
        role,
        organization,
        startDate,
        endDate,
        current,
        description,
        organizationUrl,
        logo,
        favicon,
      }) => {
        // An uploaded logo wins. A fetched favicon shows only while it still
        // belongs to the organization's current site.
        const shown =
          logo ??
          (favicon?.sourceUrl === organizationUrl ? favicon : undefined);
        const url = shown ? resolveImage(shown, "logo", options) : undefined;
        return {
          id: entry,
          role,
          organization,
          startDate,
          current,
          description,
          ...(endDate !== undefined ? { endDate } : {}),
          ...(organizationUrl !== undefined ? { organizationUrl } : {}),
          ...(url?.state === "ready" ? { logo: { url: url.url } } : {}),
        };
      },
    );
    return { id, type: "work-experience", data: { entries } };
  },
  *text({ id, data }) {
    yield;
    return { id, type: "text", data: { title: data.title, body: data.body } };
  },
  *github(component, _draft, options) {
    yield;
    const source = options.graph;
    const graph: GraphModel =
      source === "live"
        ? { state: "live" }
        : source &&
            source.username.toLowerCase() ===
              component.data.username.toLowerCase() &&
            validGraphDays(source.days)
          ? { state: "ready", fetchedAt: source.fetchedAt, days: source.days }
          : { state: "unavailable" };
    return {
      id: component.id,
      type: "github",
      data: { username: component.data.username, graph },
    };
  },
  *contact(component, draft, options) {
    yield;
    return {
      id: component.id,
      type: "contact",
      data: {
        mode: options.contact === "live" ? "live" : "preview",
        links: yield* displayLinks(draft.links),
      },
    };
  },
} satisfies Adapters;
function* displayLinks(
  links: DraftDoc["links"],
): Generator<void, ProfileModel["links"]> {
  const result: ProfileModel["links"] = [];
  for (const link of links) {
    yield;
    if (!link.showInProfile) continue;
    const href = link.kind === "email" ? `mailto:${link.value}` : link.value;
    if (isSafeLink(href))
      result.push({
        label: link.label || (link.kind === "email" ? "Email" : "Link"),
        href,
      });
  }
  return result;
}
function* projectSteps(
  draft: DraftDoc,
  options: ProjectionOptions,
): Generator<void, PortfolioModel> {
  const components: ComponentModel[] = [];
  for (const component of draft.components) {
    yield;
    if (draft.samples[`components.${component.id}`]) {
      if (options.editingSamples && component.type === "text")
        components.push(
          yield* adapters.text({
            ...component,
            data: { ...component.data, title: "", body: emptyRichText() },
          }),
        );
      continue;
    }
    switch (component.type) {
      case "projects":
        components.push(yield* adapters.projects(component, draft, options));
        break;
      case "skills":
        components.push(yield* adapters.skills(component, draft, options));
        break;
      case "work-experience":
        components.push(
          yield* adapters["work-experience"](component, draft, options),
        );
        break;
      case "text":
        components.push(yield* adapters.text(component));
        break;
      case "github":
        components.push(yield* adapters.github(component, draft, options));
        break;
      case "contact":
        components.push(yield* adapters.contact(component, draft, options));
        break;
      default: {
        const exhaustive: never = component;
        return exhaustive;
      }
    }
  }
  return {
    profile: {
      name: draft.samples["profile.name"] ? "" : draft.profile.name,
      bio: draft.samples["profile.bio"] ? "" : draft.profile.bio,
      ...(draft.profile.location !== undefined
        ? { location: draft.profile.location }
        : {}),
      ...displayRoleAndClock(draft.profile),
      avatar: resolveImage(
        draft.samples["profile.avatar"] ? undefined : draft.profile.avatar,
        "avatar",
        options,
      ),
      banner: resolveImage(
        draft.samples["profile.banner"] ? undefined : draft.profile.banner,
        "banner",
        options,
      ),
      decoration: displayDecoration(draft.profile.decorationId),
      ...(draft.profile.faceReveal.enabled
        ? {
            faceReveal: {
              image: resolveImage(
                draft.profile.faceReveal.image,
                "face",
                options,
              ),
            },
          }
        : {}),
      links: yield* displayLinks(draft.links),
      ...(draft.profile.resume
        ? { resume: resolveFile(draft.profile.resume, options) }
        : {}),
      contact: components.some((component) => component.type === "contact"),
    },
    site: {
      ...(options.address &&
      requestedSubdomainSchema.safeParse(options.address).success
        ? { address: options.address }
        : {}),
      projects: components.some((component) => component.type === "projects"),
    },
    components,
    appearance: displayAppearance(draft.appearance),
  };
}
export function projectPortfolio(
  draft: DraftDoc,
  options: ProjectionOptions,
): PortfolioModel {
  const steps = projectSteps(draft, options);
  let step = steps.next();
  while (!step.done) step = steps.next();
  return normalizeDisplayStrings(step.value);
}
export async function projectPortfolioCancellable(
  draft: DraftDoc,
  options: ProjectionOptions,
  signal: AbortSignal,
): Promise<PortfolioModel> {
  const steps = projectSteps(draft, options);
  let step = steps.next();
  let nodes = 0;
  while (!step.done) {
    if (++nodes % 256 === 0) {
      await yieldPreviewTask();
      signal.throwIfAborted();
    }
    step = steps.next();
  }
  signal.throwIfAborted();
  return step.value;
}

export function normalizeDisplayStrings(model: PortfolioModel): PortfolioModel;
export function normalizeDisplayStrings(model: ProfileModel): ProfileModel;
export function normalizeDisplayStrings(model: ComponentModel): ComponentModel;
export function normalizeDisplayStrings(model: ProjectDisplay): ProjectDisplay;
export function normalizeDisplayStrings(
  model: PreviewPageModel,
): PreviewPageModel;
export function normalizeDisplayStrings(model: CanvasPage): CanvasPage;
export function normalizeDisplayStrings(
  model:
    | PortfolioModel
    | ProfileModel
    | ComponentModel
    | ProjectDisplay
    | PreviewPageModel
    | CanvasPage,
):
  | PortfolioModel
  | ProfileModel
  | ComponentModel
  | ProjectDisplay
  | PreviewPageModel
  | CanvasPage {
  const copy = structuredClone(model);
  const encoder = new TextEncoder();
  const decoder = new TextDecoder("utf-8", { ignoreBOM: true, fatal: false });
  function visit(node: object): void {
    for (const [key, value] of Object.entries(node)) {
      if (typeof value === "string") {
        Reflect.set(
          node,
          key,
          decoder.decode(
            encoder.encode(
              value.replace(/\r\n?/g, "\n").replaceAll("\u0000", "\uFFFD"),
            ),
          ),
        );
      } else if (value !== null && typeof value === "object") visit(value);
    }
  }
  visit(copy);
  return copy;
}

export type InputBounds = {
  maxNodes: number;
  maxDepth: number;
  maxString: number;
  maxBytes: number;
  outputBudget?: { maxBytes: number; fixedMarkupBytes: number };
};
const SOURCE_ACCOUNTING_FACTOR = 8;
const MIN_PROJECT_IMAGE_ENTRY_BYTES = 94;
// The fixed profile adds at most three images: avatar, banner and the
// enabled Face Reveal photo.
const MAX_RESOLVED_ASSETS =
  Math.floor(DRAFT_MAX_BYTES / MIN_PROJECT_IMAGE_ENTRY_BYTES) + 3;
const MAX_ASSET_WIRE_BYTES = 2 * URL_MAX_BYTES + 128;
export const PREVIEW_MAX_BYTES =
  SOURCE_ACCOUNTING_FACTOR * DRAFT_MAX_BYTES +
  MAX_RESOLVED_ASSETS * MAX_ASSET_WIRE_BYTES +
  4096;
export const PREVIEW_BOUNDS: InputBounds = {
  maxNodes: 2 * DRAFT_MAX_BYTES + 128,
  maxDepth: 64,
  maxString: 1_048_576,
  maxBytes: PREVIEW_MAX_BYTES,
};
export function withinBounds(input: unknown, bounds: InputBounds): boolean {
  let nodes = 0;
  let bytes = 0;
  const seen = new Set<object>();
  const pending: { value: unknown; depth: number }[] = [
    { value: input, depth: 0 },
  ];
  while (pending.length) {
    const item = pending.pop();
    if (!item || ++nodes > bounds.maxNodes || item.depth > bounds.maxDepth)
      return false;
    const { value } = item;
    if (typeof value === "string") {
      if (value.length > bounds.maxString) return false;
      bytes += new TextEncoder().encode(value).byteLength;
    } else if (
      value === null ||
      typeof value === "boolean" ||
      (typeof value === "number" && Number.isFinite(value))
    )
      bytes += 8;
    else if (typeof value === "object") {
      if (
        seen.has(value) ||
        (!Array.isArray(value) &&
          Object.getPrototypeOf(value) !== Object.prototype &&
          Object.getPrototypeOf(value) !== null)
      )
        return false;
      seen.add(value);
      if (Object.getOwnPropertySymbols(value).length) return false;
      const keys = Object.keys(value);
      if (
        keys.length > bounds.maxNodes - nodes ||
        (Array.isArray(value) && keys.length !== value.length)
      )
        return false;
      for (const key of keys) {
        if (
          key.length > bounds.maxString ||
          key === "__proto__" ||
          key === "constructor" ||
          key === "prototype"
        )
          return false;
        const descriptor = Object.getOwnPropertyDescriptor(value, key);
        if (!descriptor || !("value" in descriptor)) return false;
        bytes += key.length + 4;
        pending.push({ value: descriptor.value, depth: item.depth + 1 });
      }
    } else return false;
    if (bytes > bounds.maxBytes) return false;
    if (
      bounds.outputBudget &&
      bytes * 6 + nodes * 512 + bounds.outputBudget.fixedMarkupBytes >
        bounds.outputBudget.maxBytes
    )
      return false;
  }
  return true;
}
export function parsePortfolioModel(
  input: unknown,
): PortfolioModel | undefined {
  if (!withinBounds(input, PREVIEW_BOUNDS)) return undefined;
  const result = portfolioModelSchema.safeParse(input);
  return result.success ? normalizeDisplayStrings(result.data) : undefined;
}

// Full-page preview. Each page of the private draft is one document: the
// shared profile plus either the portfolio sections, one case study or the
// resume page, mirroring the published page types.
const pageImageSchema = z.discriminatedUnion("state", [
  z.strictObject({ state: z.literal("unavailable") }),
  z.strictObject({
    state: z.literal("ready"),
    url: z.string().refine(isWebUrl),
  }),
]);
// The project a case study page heads with: its title, summary,
// technologies, contribution, links and cover image.
export const caseStudyProjectSchema = projectModelSchema.omit({
  id: true,
  caseStudyPath: true,
});
export type CaseStudyProject = z.infer<typeof caseStudyProjectSchema>;
const caseStudyPageSchema = z.strictObject({
  kind: z.literal("case-study"),
  // Position among the draft's case studies; published pages use it for
  // the section ID.
  index: z.number().int().nonnegative(),
  project: caseStudyProjectSchema,
  body: caseStudyRichTextContentSchema,
  images: z.record(z.string(), pageImageSchema),
});
export const previewPageSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("portfolio") }),
  caseStudyPageSchema,
  z.strictObject({ kind: z.literal("resume"), file: fileSchema }),
]);
export type PreviewPage = z.infer<typeof previewPageSchema>;
export const previewPageModelSchema = z.strictObject({
  model: portfolioModelSchema,
  page: previewPageSchema,
});
export type PreviewPageModel = z.infer<typeof previewPageModelSchema>;

/** Asset URLs that a page model asks the browser to load, for origin checks. */
export function previewPageAssetUrls(page: PreviewPage): string[] {
  if (page.kind === "case-study")
    return [page.project.image, ...Object.values(page.images)].flatMap(
      (image) => (image.state === "ready" ? [image.url] : []),
    );
  if (page.kind === "resume")
    return page.file.state === "ready"
      ? [page.file.url, page.file.viewUrl]
      : [];
  return [];
}
export function parsePreviewPageModel(
  input: unknown,
): PreviewPageModel | undefined {
  if (!withinBounds(input, PREVIEW_BOUNDS)) return undefined;
  const result = previewPageModelSchema.safeParse(input);
  return result.success ? normalizeDisplayStrings(result.data) : undefined;
}

/**
 * Projects the saved draft as the page published at `path`: `/`, `/resume` or
 * `/projects/{slug}`. Returns undefined where a published portfolio would show
 * its page-unavailable state: no such case study, or no resume.
 */
export function projectPreviewPage(
  draft: DraftDoc,
  path: string,
  options: ProjectionOptions,
): PreviewPageModel | undefined {
  const portfolio = projectPortfolio(draft, options);
  if (path === "/") return { model: portfolio, page: { kind: "portfolio" } };
  const profile = { ...portfolio, components: [] };
  if (path === "/resume")
    return portfolio.profile.resume
      ? {
          model: profile,
          // A copy: the bounds check rejects an object reached twice.
          page: { kind: "resume", file: { ...portfolio.profile.resume } },
        }
      : undefined;
  const found = findCaseStudy(draft, (entry) =>
    entry.caseStudy ? caseStudyPath(entry.caseStudy.slug) === path : false,
  );
  return found
    ? normalizeDisplayStrings({
        model: profile,
        page: caseStudyPage(found.entry, found.index, options),
      })
    : undefined;
}

type ProjectEntry = ComponentOf<"projects">["data"]["entries"][number];
// The first case study that `match` accepts, with its position among the
// draft's case studies and its section. Sample sections are not pages.
function findCaseStudy(
  draft: DraftDoc,
  match: (entry: ProjectEntry, componentId: string) => boolean,
) {
  let index = 0;
  for (const component of draft.components) {
    if (component.type !== "projects") continue;
    if (draft.samples[`components.${component.id}`]) continue;
    for (const entry of component.data.entries) {
      if (!entry.caseStudy) continue;
      if (match(entry, component.id))
        return { entry, index, componentId: component.id };
      index++;
    }
  }
  return undefined;
}
function caseStudyPage(
  entry: ProjectEntry,
  index: number,
  options: ProjectionOptions,
): z.infer<typeof caseStudyPageSchema> {
  const body: CaseStudyDocument = entry.caseStudy?.body ?? {
    type: "doc",
    content: [],
  };
  const images: Record<string, z.infer<typeof pageImageSchema>> = {};
  for (const node of body.content) {
    if (node.type !== "image" || images[node.attrs.assetId]) continue;
    const resolved = resolveImage(
      { assetId: node.attrs.assetId },
      "case_study",
      options,
    );
    images[node.attrs.assetId] =
      resolved.state === "ready"
        ? { state: "ready", url: resolved.url }
        : { state: "unavailable" };
  }
  return {
    kind: "case-study",
    index,
    project: {
      title: entry.title,
      summary: entry.summary,
      technologies: entry.technologies,
      contribution: entry.contribution,
      ...(entry.codeUrl ? { codeUrl: entry.codeUrl } : {}),
      ...(entry.demoUrl ? { demoUrl: entry.demoUrl } : {}),
      image: resolveImage(entry.image, "project", options),
    },
    body,
    images,
  };
}

// The editor's canvas shows one case study page from the live draft. The
// parent projects only the page that is open, with the ids that address its
// body. Published pages and the full-page preview never carry it.
export const canvasPageSchema = z.strictObject({
  path: pagePathSchema,
  componentId: idSchema,
  entryId: idSchema,
  page: caseStudyPageSchema,
});
export type CanvasPage = z.infer<typeof canvasPageSchema>;
export const canvasModelSchema = portfolioModelSchema.extend({
  page: canvasPageSchema.optional(),
});
export type CanvasModel = z.infer<typeof canvasModelSchema>;
export function parseCanvasModel(input: unknown): CanvasModel | undefined {
  if (!withinBounds(input, PREVIEW_BOUNDS)) return undefined;
  const result = canvasModelSchema.safeParse(input);
  return result.success ? normalizeDisplayStrings(result.data) : undefined;
}
/** The open case study page for the canvas, or undefined when it is gone. */
export function projectCanvasPage(
  draft: DraftDoc,
  open: { componentId: string; entryId: string },
  options: ProjectionOptions,
): CanvasPage | undefined {
  const found = findCaseStudy(
    draft,
    (entry, componentId) =>
      componentId === open.componentId && entry.id === open.entryId,
  );
  if (!found?.entry.caseStudy) return undefined;
  return normalizeDisplayStrings({
    path: caseStudyPath(found.entry.caseStudy.slug),
    componentId: found.componentId,
    entryId: found.entry.id,
    page: caseStudyPage(found.entry, found.index, options),
  });
}
