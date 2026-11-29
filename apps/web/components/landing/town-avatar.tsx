// biome-ignore-all lint/performance/noImgElement: The server render shows the plain portrait until the decorated avatar mounts.
"use client";

import { type DecorationModel, PortfolioAvatar } from "@hasaweb/components";
import { useSyncExternalStore } from "react";
import "@hasaweb/components/avatar.css";

const noop = () => () => {};

// A sample neighbour wearing a decoration, through the same PortfolioAvatar
// the editor preview and published portfolios render. AssetImage only takes
// an absolute http(s) URL, so the portrait waits for the browser origin.
export function TownAvatar({
  src,
  alt,
  decoration,
  size,
}: {
  src: string;
  alt: string;
  decoration: DecorationModel;
  /** Portrait size in px; without it the size comes from CSS. */
  size?: number;
}) {
  const origin = useSyncExternalStore(
    noop,
    () => location.origin,
    () => null,
  );
  return (
    <div
      className="town-avatar"
      data-decoration={decoration}
      style={
        size
          ? ({ "--town-avatar-size": `${size}px` } as React.CSSProperties)
          : undefined
      }
    >
      {origin ? (
        <PortfolioAvatar
          asset={{ state: "ready", url: new URL(src, origin).href, alt }}
          decoration={decoration}
        />
      ) : (
        <img className="town-avatar-fallback" src={src} alt={alt} />
      )}
    </div>
  );
}
