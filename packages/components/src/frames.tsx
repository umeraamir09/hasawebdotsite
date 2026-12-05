import { isSafeLink, monthSchema, timeZoneSchema } from "@hasaweb/schema";
import { createElement, type ReactNode } from "react";
import { z } from "zod";
import { GRAPH_SOURCE_PATH } from "./graph";
import { Icon, iconSchema } from "./icons";

// Same-site page paths only: the portfolio root, /resume or a generated
// case-study slug. Owner destinations use `href`, which keeps the external-link
// allowlist.
export const pagePathSchema = z
  .string()
  .max(96)
  .regex(/^\/(?:resume|projects\/[a-z0-9]+(?:-[a-z0-9]+)*)?$/);
// Sections that appear at most once get their type as a fragment target, so
// the header and the profile's Let's talk button can link to them.
const ANCHORED = new Set([
  "projects",
  "skills",
  "work-experience",
  "github",
  "contact",
]);
// Closed vocabulary for resumable wrappers. No owner-selected tag or attribute.
export const frameSchema = z.enum([
  "profile",
  "profile-copy",
  "section",
  "article",
  "entry",
  "paragraph",
  "bio",
  "muted",
  "links",
  "link-row",
  "tags",
  "rich",
  "list",
  "ordered",
  "item",
  "span",
  "strong",
  "em",
  "link",
  "page-link",
  "page-nav",
  "graph",
  "chip",
  "chip-label",
  "icon",
  "notes",
  "note",
  "roles",
  "role",
  "role-typed",
  "clock",
  "clock-time",
  "actions",
  "button",
  "page-button",
  "talk",
  "sr",
  "marquee",
  "card-head",
  "caption",
  "project-body",
  "case-head",
  "case-cover",
  "figure",
  "figcaption",
  "work-logo",
  "work-body",
  "work-head",
  "dates",
  "time",
  "contact-layout",
  "contact-details",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
]);
export type FrameName = z.infer<typeof frameSchema>;
export const frameInputSchema = z.strictObject({
  name: frameSchema,
  id: z
    .string()
    .regex(/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,127}$/)
    .optional(),
  component: z
    .enum([
      "projects",
      "skills",
      "work-experience",
      "text",
      "github",
      "contact",
      // The /resume page's section.
      "resume",
    ])
    .optional(),
  href: z.string().max(2048).refine(isSafeLink).optional(),
  start: z.number().int().positive().optional(),
  path: pagePathSchema.optional(),
  icon: iconSchema.optional(),
  // A skills row's entry count, which sets its marquee speed.
  count: z.number().int().nonnegative().max(1_000_000).optional(),
  // The clock's IANA zone, and whether it names the zone (no location shown).
  timeZone: timeZoneSchema.optional(),
  zone: z.boolean().optional(),
  // The month a `time` frame shows, as `YYYY-MM`.
  dateTime: monthSchema.optional(),
});
export type FrameInput = z.infer<typeof frameInputSchema>;
const definitions: Record<FrameName, { tag: string; className?: string }> = {
  profile: { tag: "header", className: "pf-profile" },
  "profile-copy": { tag: "div", className: "pf-profile-copy" },
  section: { tag: "section", className: "pf-section" },
  article: { tag: "article", className: "pf-entry" },
  entry: { tag: "div", className: "pf-entry" },
  paragraph: { tag: "p" },
  bio: { tag: "p", className: "pf-bio" },
  muted: { tag: "p", className: "pf-muted" },
  links: { tag: "ul", className: "pf-links" },
  "link-row": { tag: "div", className: "pf-links" },
  tags: { tag: "ul", className: "pf-tags" },
  rich: { tag: "div", className: "pf-rich-text" },
  list: { tag: "ul" },
  ordered: { tag: "ol" },
  item: { tag: "li" },
  span: { tag: "span" },
  strong: { tag: "strong" },
  em: { tag: "em" },
  link: { tag: "a" },
  "page-link": { tag: "a", className: "pf-page-link" },
  "page-nav": { tag: "nav", className: "pf-page-nav" },
  graph: { tag: "div", className: "pf-graph" },
  chip: { tag: "a", className: "pf-chip" },
  "chip-label": { tag: "span", className: "pf-chip-label" },
  icon: { tag: "span", className: "pf-icon" },
  notes: { tag: "div", className: "pf-notes" },
  note: { tag: "p", className: "pf-note" },
  // The role line (Figma 512:792). The platform script types the roles into
  // the empty typed span; without it the first role shows.
  roles: { tag: "p", className: "pf-roles" },
  role: { tag: "span", className: "pf-role" },
  "role-typed": { tag: "span", className: "pf-role-typed" },
  // The local clock (Figma 512:843). Hidden until the platform script fills
  // the empty time span, so a page without the script shows no stale time.
  clock: { tag: "p", className: "pf-note pf-clock" },
  "clock-time": { tag: "span", className: "pf-clock-time" },
  actions: { tag: "div", className: "pf-actions" },
  button: { tag: "a", className: "pf-button" },
  "page-button": { tag: "a", className: "pf-page-link pf-button" },
  talk: { tag: "a", className: "pf-page-link pf-button pf-button-primary" },
  sr: { tag: "span", className: "pf-sr" },
  marquee: { tag: "div", className: "pf-marquee" },
  "card-head": { tag: "div", className: "pf-card-head" },
  caption: { tag: "p", className: "pf-caption" },
  "project-body": { tag: "div", className: "pf-project-body" },
  // A case study page: the project's header, its cover image and the body's
  // figures, each image with its description as the caption.
  "case-head": { tag: "div", className: "pf-case-head" },
  "case-cover": { tag: "div", className: "pf-case-cover" },
  figure: { tag: "figure", className: "pf-figure" },
  figcaption: { tag: "figcaption" },
  "work-logo": { tag: "span", className: "pf-work-logo" },
  "work-body": { tag: "div", className: "pf-work-body" },
  "work-head": { tag: "div", className: "pf-work-head" },
  dates: { tag: "p", className: "pf-dates" },
  time: { tag: "time" },
  "contact-layout": { tag: "div", className: "pf-contact-layout" },
  "contact-details": { tag: "div", className: "pf-contact-details" },
  h1: { tag: "h1" },
  h2: { tag: "h2" },
  h3: { tag: "h3" },
  h4: { tag: "h4" },
  h5: { tag: "h5" },
  h6: { tag: "h6" },
};
export function PortfolioFrame({
  frame,
  children,
}: {
  frame: FrameInput;
  children?: ReactNode;
}) {
  const definition = definitions[frame.name];
  return createElement(
    definition.tag,
    {
      ...(definition.className ? { className: definition.className } : {}),
      ...(frame.name === "profile" ? { "data-component": "profile" } : {}),
      ...(frame.name === "section"
        ? {
            ...(frame.component && ANCHORED.has(frame.component)
              ? { id: frame.component }
              : {}),
            "data-component": frame.component,
            "data-component-id": frame.id,
          }
        : {}),
      ...(frame.name === "ordered" && frame.start !== undefined
        ? { start: frame.start }
        : {}),
      ...(frame.name === "link" ||
      frame.name === "chip" ||
      frame.name === "button"
        ? { href: frame.href, rel: "noopener noreferrer" }
        : {}),
      ...(frame.name === "page-link" || frame.name === "page-button"
        ? { href: frame.path ?? "/" }
        : {}),
      ...(frame.name === "talk" ? { href: "/#contact" } : {}),
      ...(frame.name === "icon" ||
      frame.name === "work-logo" ||
      frame.name === "role-typed"
        ? { "aria-hidden": "true" }
        : {}),
      ...(frame.name === "clock"
        ? {
            "data-clock": "",
            "data-time-zone": frame.timeZone,
            ...(frame.zone ? { "data-zone": "" } : {}),
          }
        : {}),
      ...(frame.name === "time" ? { dateTime: frame.dateTime } : {}),
      ...(frame.name === "marquee"
        ? { style: { "--pf-count": String(frame.count ?? 0) } }
        : {}),
      ...(frame.name === "page-nav" ? { "aria-label": "Portfolio" } : {}),
      // Published placeholder. The visitor's browser asks the graph endpoint.
      ...(frame.name === "graph"
        ? {
            "data-github-graph": "",
            "data-state": "loading",
            "data-graph-source": GRAPH_SOURCE_PATH,
            "aria-live": "polite",
          }
        : {}),
    },
    frame.name === "icon" && frame.icon
      ? createElement(Icon, { name: frame.icon })
      : null,
    children,
  );
}
