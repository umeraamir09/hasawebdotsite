/* biome-ignore-all lint/a11y/noSvgWithoutTitle: The decoration is hidden from assistive technology. */

// The straw hat decoration: a conical hat on top of the portrait with a chin
// strap tied under it. Over a loop of 3.84 seconds rain starts, the golden
// straw hat tips forward and swells into a wet navy one, the hat's shadow
// falls over the face, the rain stops and the navy hat flattens back into
// the straw hat. Its first frame is the dry straw hat with no rain or
// shadow, so the paused gallery tile, reduced motion and the sharing card
// all show that. `avatar.tsx` renders it; its styles are `straw-hat.css`.
//
// One image holds both hats, the straw one above the navy one, each drawn
// in place over the whole art box. During a change both hats are scaled to
// the same outline and tilted together, and the colour sweeps across that
// outline. The straps, rain and drips are SVG.
const rain = [
  [12, 12],
  [16, 44],
  [20, 26],
  [24, 58],
  [28, 8],
  [32, 36],
  [36, 50],
  [40, 18],
  [44, 40],
  [48, 6],
  [52, 54],
  [56, 28],
  [60, 14],
  [64, 46],
  [68, 32],
  [72, 4],
  [76, 52],
  [80, 22],
  [84, 40],
  [88, 10],
  [91, 30],
  [14, 62],
] as const;
const slant = [
  [30, 18],
  [62, 36],
  [86, 8],
  [44, 48],
] as const;

export function StrawHatDecoration({ frame }: { frame: string }) {
  return (
    <div className="pf-avatar-strawHat" aria-hidden="true">
      <div className="pf-avatar-strawHatShade" />
      <svg
        className="pf-avatar-strawHatStrap"
        viewBox="0 0 100 100"
        fill="none"
        focusable="false"
      >
        <g stroke="#e9a73c" strokeWidth="0.55" strokeLinecap="round">
          <path d="M19 27C18 62 26 83 50 86C74 83 82 62 81 27" />
          <path d="M50 86C47.6 84.4 46 85.4 46.8 86.6C47.6 87.6 49.2 87 50 86C50.8 87 52.4 87.6 53.2 86.6C54 85.4 52.4 84.4 50 86M50 86L48.8 88.8M50 86L51.2 88.8" />
        </g>
        <g stroke="#26357f" strokeWidth="0.55" strokeLinecap="round">
          <path d="M17 33C17 63 26 83 50 86C74 83 83 63 83 33" />
          <path d="M50 86C47.6 84.4 46 85.4 46.8 86.6C47.6 87.6 49.2 87 50 86C50.8 87 52.4 87.6 53.2 86.6C54 85.4 52.4 84.4 50 86M50 86L48.8 88.8M50 86L51.2 88.8" />
        </g>
      </svg>
      <div className="pf-avatar-strawHatSun">
        <img
          src={frame}
          alt=""
          width="528"
          height="1056"
          decoding="async"
          fetchPriority="low"
        />
      </div>
      <div className="pf-avatar-strawHatStorm">
        <img
          src={frame}
          alt=""
          width="528"
          height="1056"
          decoding="async"
          fetchPriority="low"
        />
      </div>
      <svg
        className="pf-avatar-strawHatRain"
        viewBox="0 0 100 100"
        fill="none"
        focusable="false"
      >
        <g stroke="#ffffff" strokeWidth="0.4" strokeLinecap="round">
          {rain.map(([x, y]) => (
            <line key={`${x}-${y}`} x1={x} y1={y} x2={x} y2={y + 11} />
          ))}
        </g>
        <g stroke="#ffffff" strokeWidth="0.3" strokeLinecap="round">
          {slant.map(([x, y]) => (
            <line key={`${x}-${y}`} x1={x} y1={y} x2={x - 6} y2={y + 14} />
          ))}
        </g>
        <g fill="#ffffff">
          <path d="M27 38.5C27.7 39.6 28.1 40.3 28.1 40.9A1.1 1.1 0 0 1 25.9 40.9C25.9 40.3 26.3 39.6 27 38.5Z" />
          <path d="M73 38C73.7 39.1 74.1 39.8 74.1 40.4A1.1 1.1 0 0 1 71.9 40.4C71.9 39.8 72.3 39.1 73 38Z" />
        </g>
      </svg>
    </div>
  );
}
