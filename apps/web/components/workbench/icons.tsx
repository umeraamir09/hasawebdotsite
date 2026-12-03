import {
  type IconName,
  iconShapes,
  type PixelIconName,
  pixelIconShapes,
} from "./icon-shapes";

export {
  type IconName,
  iconShapes,
  type PixelIconName,
  pixelIconShapes,
} from "./icon-shapes";

export function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  const shape = iconShapes[name];
  return (
    <svg
      className="wb-icon"
      width={size}
      height={size}
      viewBox="0 0 20 20"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      {"paths" in shape
        ? shape.paths.map((d) => (
            <path
              key={d}
              d={d}
              stroke="currentColor"
              strokeWidth="1.458"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ))
        : null}
      {"dots" in shape
        ? shape.dots.map(([cx, cy]) => (
            <circle
              key={`${cx}-${cy}`}
              cx={cx}
              cy={cy}
              r="1.25"
              fill="currentColor"
            />
          ))
        : null}
    </svg>
  );
}

export function PixelIcon({
  name,
  size = 20,
}: {
  name: PixelIconName;
  size?: number;
}) {
  return (
    <svg
      className="wb-icon wb-pixel-icon"
      width={size}
      height={size}
      viewBox="0 0 20 20"
      fill="currentColor"
      fillRule="evenodd"
      shapeRendering="crispEdges"
      aria-hidden="true"
      focusable="false"
    >
      <path d={pixelIconShapes[name]} />
    </svg>
  );
}

/** A control's glyph: the pixel icon when the pixel set has one, else the line icon. */
export type GlyphName = IconName | PixelIconName;

function isPixelIcon(name: GlyphName): name is PixelIconName {
  return name in pixelIconShapes;
}

export function Glyph({ name, size = 20 }: { name: GlyphName; size?: number }) {
  return isPixelIcon(name) ? (
    <PixelIcon name={name} size={size} />
  ) : (
    <Icon name={name} size={size} />
  );
}
