/* biome-ignore-all lint/a11y/noSvgWithoutTitle: The decoration is hidden from assistive technology. */

// The blue roses decoration: a still frame of roses on a thorny vine around
// the square portrait, with a glowing butterfly that rests on the upper
// right, dives into the right rose, returns from the bottom left and settles
// again over a five-second loop. Its first frame is the resting pose, so the
// paused gallery tile, reduced motion and the sharing card all show the
// butterfly. `avatar.tsx` renders it; its styles are `blue-roses.css`.

// Seven sparkles; blue-roses.css places and staggers them, since published
// pages allow no inline styles.
const SPARKLES = [1, 2, 3, 4, 5, 6, 7] as const;

// One wing pair, drawn for the right side of a body on x = 20; the left side
// mirrors it. The mirror sits on an outer group because the flap's CSS
// transform replaces the inner group's transform attribute.
function Wing({ side }: { side: "left" | "right" }) {
  return (
    <g transform={side === "left" ? "matrix(-1 0 0 1 40 0)" : undefined}>
      <g className="pf-avatar-butterflyWing">
        <path
          d="M20.6 19.2C22.4 12.6 27.6 5.6 35.8 3.6C37.8 3.2 38.6 4.4 38 6.6C36.6 12 31.6 17.2 21.4 20.4Z"
          fill="#e2f0ff"
          fillOpacity="0.86"
          stroke="#f4fbff"
          strokeWidth="0.7"
          strokeLinejoin="round"
        />
        <path
          d="M21 20.6C26.6 19.6 32.4 21 32.8 25.6C33.2 29.6 29.6 31.4 26.6 29.4C24 27.6 22 24.4 20.8 21.6Z"
          fill="#e2f0ff"
          fillOpacity="0.86"
          stroke="#f4fbff"
          strokeWidth="0.7"
          strokeLinejoin="round"
        />
        <path
          d="M21.2 19.6C25 15 29.6 9.4 35.6 5.2M22 19.4C26.4 17.4 31 14.4 35.4 10.2M21.4 21.2C25.4 22 29 24 30.6 27.6"
          fill="none"
          stroke="#8fc2ff"
          strokeWidth="0.45"
          strokeLinecap="round"
          opacity="0.85"
        />
        <path
          d="M21.6 19.4C23.6 15 27 10.6 31.4 8.2C28.6 12.6 25.4 16.6 21.6 19.4Z"
          fill="#ffffff"
          opacity="0.7"
        />
      </g>
    </g>
  );
}

export function BlueRosesDecoration({ frame }: { frame: string }) {
  return (
    <div className="pf-avatar-roses" aria-hidden="true">
      <img
        className="pf-avatar-rosesFrame"
        src={frame}
        alt=""
        width="528"
        height="528"
        decoding="async"
        fetchPriority="low"
      />
      {SPARKLES.map((sparkle) => (
        <span className="pf-avatar-rosesSparkle" key={sparkle} />
      ))}
      <span className="pf-avatar-butterflyFlight">
        <span className="pf-avatar-butterfly">
          <svg viewBox="0 0 40 40" fill="none" focusable="false">
            <Wing side="left" />
            <Wing side="right" />
            <path
              d="M19.4 14.6C18.6 11.6 17 9.4 15 8.4M20.6 14.6C21.4 11.6 23 9.4 25 8.4"
              stroke="#e6f3ff"
              strokeWidth="0.45"
              strokeLinecap="round"
            />
            <ellipse cx="20" cy="21" rx="0.95" ry="6" fill="#2c3a6e" />
            <circle cx="20" cy="14.6" r="1.1" fill="#2c3a6e" />
          </svg>
        </span>
      </span>
    </div>
  );
}
