// biome-ignore-all lint/performance/noImgElement: Static pixel art; Cloudflare image optimization is disabled.
import type { CSSProperties } from "react";
import { type SpriteName, sprites, spriteUrl } from "../../lib/landing";

/** One piece of pixel-town art, decorative unless given `alt`. */
export function Sprite({
  name,
  className,
  alt = "",
  eager = false,
  style,
}: {
  name: SpriteName;
  className?: string;
  alt?: string;
  eager?: boolean;
  style?: CSSProperties;
}) {
  const [width, height] = sprites[name];
  return (
    <img
      className={className ? `sprite ${className}` : "sprite"}
      src={spriteUrl(name)}
      alt={alt}
      width={width}
      height={height}
      loading={eager ? "eager" : "lazy"}
      decoding="async"
      draggable={false}
      style={style}
    />
  );
}
