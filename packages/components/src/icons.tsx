/* biome-ignore-all lint/a11y/noSvgWithoutTitle: Icons are decorative; the surrounding control or text names them. */
import type { ReactNode } from "react";
import { z } from "zod";

// Inline icons for the portfolio markup. Published pages make no outside
// requests, so every glyph ships in the page. Brand marks are simplified
// shapes drawn for this renderer, except GitHub (Octicons, MIT) and X
// (Simple Icons, CC0).
export const iconSchema = z.enum([
  "github",
  "linkedin",
  "x",
  "bluesky",
  "email",
  "website",
  "location",
  "clock",
  "document",
  "arrow-left",
  "arrow-right",
  "arrow-up-right",
  "chevron-right",
  "code",
  "sun",
  "moon",
  "menu",
  "close",
]);
export type IconName = z.infer<typeof iconSchema>;
export type LinkPlatform = Extract<
  IconName,
  "github" | "linkedin" | "x" | "bluesky" | "email" | "website"
>;

/** The platform icon for a validated profile link. */
export function linkPlatform(href: string): LinkPlatform {
  if (href.startsWith("mailto:")) return "email";
  let host: string;
  try {
    host = new URL(href).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return "website";
  }
  if (host === "github.com") return "github";
  if (host === "linkedin.com" || host.endsWith(".linkedin.com"))
    return "linkedin";
  if (host === "x.com" || host === "twitter.com") return "x";
  if (host === "bsky.app") return "bluesky";
  return "website";
}

const stroke = {
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.8,
  strokeLinecap: "round",
  strokeLinejoin: "round",
} as const;
const shapes: Record<IconName, ReactNode> = {
  github: (
    <path
      fill="currentColor"
      transform="translate(4 4)"
      d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8Z"
    />
  ),
  linkedin: (
    <g fill="currentColor" transform="translate(2.4 2.4) scale(.8)">
      <rect x="3" y="9" width="4" height="12" rx=".5" />
      <circle cx="5" cy="5" r="2.2" />
      <path d="M10 9h3.8v1.7h.05c.53-1 1.83-2.05 3.77-2.05 4 0 4.38 2.55 4.38 5.75V21h-4v-5.8c0-1.4-.03-3.2-1.95-3.2-1.96 0-2.05 1.5-2.05 3.1V21h-4Z" />
    </g>
  ),
  x: (
    <path
      fill="currentColor"
      transform="translate(3.6 3.6) scale(.7)"
      d="M18.901 1.153h3.68l-8.04 9.19L24 22.846h-7.406l-5.8-7.584-6.638 7.584H.474l8.6-9.83L0 1.154h7.594l5.243 6.932ZM17.61 20.644h2.039L6.486 3.24H4.298Z"
    />
  ),
  bluesky: (
    <path
      fill="currentColor"
      d="M6.3 4.4C8.4 6 10.7 9.2 11.5 10.9h1c.8-1.7 3.1-4.9 5.2-6.5 1.5-1.1 4-2 4 .7 0 .6-.3 4.6-.5 5.2-.6 2.3-2.9 2.8-5 2.5 3.6.6 4.5 2.7 2.5 4.7-3.8 3.9-5.4-1-5.9-2.2L12.5 14h-1l-.3 1.3c-.5 1.2-2.1 6.1-5.9 2.2-2-2-1.1-4.1 2.5-4.7-2.1.3-4.4-.2-5-2.5-.2-.6-.5-4.6-.5-5.2 0-2.7 2.5-1.8 4-.7Z"
    />
  ),
  email: (
    <g {...stroke}>
      <rect x="3" y="5.5" width="18" height="13" rx="2" />
      <path d="m4 7 8 6 8-6" />
    </g>
  ),
  website: (
    <g {...stroke}>
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18M12 3c2.5 2.6 3.7 5.6 3.7 9s-1.2 6.4-3.7 9c-2.5-2.6-3.7-5.6-3.7-9S9.5 5.6 12 3Z" />
    </g>
  ),
  location: (
    <g {...stroke}>
      <path d="M12 21s-6.5-5.7-6.5-11a6.5 6.5 0 0 1 13 0c0 5.3-6.5 11-6.5 11Z" />
      <circle cx="12" cy="10" r="2.3" />
    </g>
  ),
  clock: (
    <g {...stroke}>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5V12l3 2" />
    </g>
  ),
  document: (
    <g {...stroke}>
      <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8Z" />
      <path d="M14 3v5h5M9 13h6M9 17h4" />
    </g>
  ),
  "arrow-left": <path {...stroke} d="M19 12H5m5 5-5-5 5-5" />,
  "arrow-right": <path {...stroke} d="M5 12h14m-5-5 5 5-5 5" />,
  "arrow-up-right": <path {...stroke} d="M7 17 17 7M8 7h9v9" />,
  "chevron-right": <path {...stroke} d="m10 7 5 5-5 5" />,
  code: <path {...stroke} d="m8 8-4 4 4 4m8-8 4 4-4 4m-6 3 4-14" />,
  sun: (
    <g {...stroke}>
      <circle cx="12" cy="12" r="3.5" />
      <path d="M12 3v2m0 14v2M3 12h2m14 0h2M5.6 5.6 7 7m10 10 1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4" />
    </g>
  ),
  moon: <path {...stroke} d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z" />,
  menu: <path {...stroke} d="M4 7h16M4 12h16M4 17h16" />,
  close: <path {...stroke} d="M6 6l12 12M18 6 6 18" />,
};

export function Icon({ name }: { name: IconName }) {
  return (
    <svg
      className="pf-icon-svg"
      viewBox="0 0 24 24"
      width="24"
      height="24"
      aria-hidden="true"
      focusable="false"
    >
      {shapes[name]}
    </svg>
  );
}
