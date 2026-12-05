import { clipSeoText, normalizeSeoText } from "@hasaweb/schema";
import { appearanceCatalog } from "@hasaweb/theme";
import { generatePalette } from "@hasaweb/theme/palette";
import type { CSSProperties } from "react";
import art from "../static/sharing-card-art.json";

// The generated default sharing image: the portfolio's profile card (dashed
// frame, inset banner, avatar with a still of its decoration, name, role
// line, bio, location and profile link chips) in its theme and font, laid out for a 1200x630 link preview.
// Publication renders this tree to PNG with satori, and the editor renders
// the same tree in the DOM for its sharing preview, so every style here
// stays within what both support: flex layout, absolute positions and
// inline styles only.
export const SHARING_CARD = { width: 1200, height: 630 } as const;
export type SharingCardDecoration = "none" | keyof typeof art;
export type SharingCardPalette = {
  page: string;
  surface: string;
  text: string;
  muted: string;
  link: string;
  border: string;
};
export type SharingCardProps = {
  palette: SharingCardPalette;
  fontFamily: string;
  name: string;
  role: string;
  bio: string;
  location: string;
  links: string[];
  // Image sources the host can load: data URIs for publication, private
  // owner-only URLs for the editor. A missing image keeps its surface.
  banner: string | null;
  avatar: string | null;
  decoration: SharingCardDecoration;
  decorationImage: string | null;
};

/**
 * The theme tokens for the card: the generated palette of a custom color, or
 * the preset's. System mode uses the custom color's own mode, so the card
 * shows the color the owner picked, and a preset's light palette.
 */
export function sharingCardPalette(
  themeId: string,
  colorMode: string,
  customColor?: string | null,
): SharingCardPalette {
  const theme =
    appearanceCatalog.themes.find((entry) => entry.id === themeId) ??
    appearanceCatalog.themes[0];
  if (!theme) throw new Error("Theme catalog is empty");
  const generated = customColor ? generatePalette(customColor) : undefined;
  const palette = generated ?? theme;
  const mode =
    colorMode === "light" || colorMode === "dark"
      ? colorMode
      : (generated?.base ?? "light");
  const tokens = palette[mode];
  return {
    page: tokens.page,
    surface: tokens.surface,
    text: tokens.text,
    muted: tokens.muted,
    link: tokens.link,
    border: tokens.border,
  };
}

/** One-line card text, clipped so it fits the fixed layout. */
export function sharingCardText(profile: {
  name: string;
  roles?: string[] | undefined;
  bio: string;
  location?: string | undefined;
  links: string[];
}) {
  return {
    name: clipSeoText(profile.name, 32) || "Portfolio",
    role: clipSeoText(
      (profile.roles ?? []).find((role) => role.trim()) ?? "",
      40,
    ),
    bio: clipSeoText(profile.bio, 150),
    location: clipSeoText(profile.location ?? "", 60),
    links: profile.links
      .map((label) => clipSeoText(label, 24))
      .filter(Boolean)
      .slice(0, 5),
  };
}

export const SHARING_CARD_DECORATIONS = art;

/** The card's decoration for a saved ID: one with a captured still, or none. */
export function sharingCardDecoration(
  saved: string | null | undefined,
): SharingCardDecoration {
  return saved && Object.hasOwn(art, saved)
    ? (saved as keyof typeof art)
    : "none";
}

const OUTER = 20;
const INNER = {
  width: SHARING_CARD.width - OUTER * 2,
  height: SHARING_CARD.height - OUTER * 2,
};
// The portfolio card has a 2px dashed border and a banner inset by 2px.
const FRAME = 2;
const BANNER = 188;
const PORTRAIT = 128;
const GUTTER = 44;
// The portfolio's desktop portrait is 112px with a 24px radius and a ring in
// the page color; the cat replaces the ring with its fur.
const SCALE = PORTRAIT / 112;
const PORTRAIT_TOP = FRAME + BANNER - PORTRAIT / 2;
const BANNER_WIDTH = INNER.width - FRAME * 2;

export function SharingCard(props: SharingCardProps) {
  const { palette, fontFamily, decoration, decorationImage } = props;
  const cat = decoration === "cat";
  const placement = decoration === "none" ? undefined : art[decoration];
  // The stills are placed around a portrait of their own size.
  const artScale = placement ? PORTRAIT / placement.portraitSize : 1;
  const text = (style: CSSProperties): CSSProperties => ({
    display: "flex",
    margin: 0,
    ...style,
  });
  return (
    <div
      style={{
        display: "flex",
        boxSizing: "border-box",
        width: SHARING_CARD.width,
        height: SHARING_CARD.height,
        padding: OUTER,
        background: palette.page,
        fontFamily,
      }}
    >
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          position: "relative",
          boxSizing: "border-box",
          width: INNER.width,
          height: INNER.height,
          padding: FRAME,
          border: `${FRAME}px dashed ${palette.border}`,
          borderRadius: 24,
        }}
      >
        <div
          style={{
            display: "flex",
            flexShrink: 0,
            width: BANNER_WIDTH,
            height: BANNER,
            overflow: "hidden",
            borderRadius: "22px 22px 0 0",
            background: palette.border,
          }}
        >
          {props.banner && (
            <img
              src={props.banner}
              alt=""
              width={BANNER_WIDTH}
              height={BANNER}
              style={{
                width: BANNER_WIDTH,
                height: BANNER,
                objectFit: "cover",
              }}
            />
          )}
        </div>
        <div
          style={{
            display: "flex",
            position: "absolute",
            boxSizing: "border-box",
            left: GUTTER,
            top: PORTRAIT_TOP,
            width: PORTRAIT,
            height: PORTRAIT,
            overflow: "hidden",
            background: palette.page,
            border: cat ? "none" : `${6 * SCALE}px solid ${palette.page}`,
            borderRadius: 24 * SCALE,
          }}
        >
          {props.avatar && (
            <img
              src={props.avatar}
              alt=""
              width={PORTRAIT}
              height={PORTRAIT}
              style={{ width: "100%", height: "100%", objectFit: "cover" }}
            />
          )}
        </div>
        {placement && decorationImage && (
          <img
            src={decorationImage}
            alt=""
            width={placement.width * artScale}
            height={placement.height * artScale}
            style={{
              position: "absolute",
              left: GUTTER + PORTRAIT / 2 + placement.x * artScale,
              top: PORTRAIT_TOP + PORTRAIT / 2 + placement.y * artScale,
              width: placement.width * artScale,
              height: placement.height * artScale,
            }}
          />
        )}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            padding: `${PORTRAIT / 2 + 26}px ${GUTTER - FRAME}px 0`,
            color: palette.text,
          }}
        >
          <p
            style={text({
              fontSize: 56,
              fontWeight: 700,
              lineHeight: 1.1,
              letterSpacing: -2.5,
              marginBottom: 6,
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
            })}
          >
            {props.name}
          </p>
          {props.role && (
            <p
              style={text({
                fontSize: 30,
                fontWeight: 700,
                lineHeight: 1.25,
                color: palette.link,
                marginBottom: 10,
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
              })}
            >
              {props.role}
            </p>
          )}
          {props.bio && (
            <p
              style={text({
                fontSize: 24,
                lineHeight: 1.4,
                maxHeight: 68,
                overflow: "hidden",
                color: palette.muted,
                marginBottom: 12,
              })}
            >
              {props.bio}
            </p>
          )}
          {props.location && (
            <p
              style={text({
                fontSize: 20,
                lineHeight: 1.4,
                color: palette.muted,
                marginBottom: 14,
              })}
            >
              {props.location}
            </p>
          )}
          {props.links.length > 0 && (
            <div
              style={{
                display: "flex",
                flexWrap: "wrap",
                gap: 12,
                height: 44,
                overflow: "hidden",
              }}
            >
              {props.links.map((label, index) => (
                <span
                  // biome-ignore lint/suspicious/noArrayIndexKey: Labels can repeat; order is fixed.
                  key={index}
                  style={{
                    display: "flex",
                    fontSize: 22,
                    lineHeight: "26px",
                    padding: "8px 12px",
                    border: `1px dashed ${palette.border}`,
                    borderRadius: 8,
                    background: palette.surface,
                    color: palette.text,
                  }}
                >
                  {label}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/** The portfolio text and links a card shows, from public content. */
export function sharingCardLinks(
  links: { label: string; showInProfile: boolean }[],
): string[] {
  return links
    .filter((link) => link.showInProfile)
    .map((link) => normalizeSeoText(link.label));
}
