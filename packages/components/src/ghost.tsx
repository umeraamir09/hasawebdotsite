/* biome-ignore-all lint/a11y/noSvgWithoutTitle: The decoration is hidden from assistive technology. */

// The ghost decoration: a white ghost whose tail wraps the portrait's
// bottom-left corner and whose head rises above its top-left corner. Over a
// loop of about five and a half seconds the head sinks down the portrait's
// left side, opening its mouth, and floats back up. Its first frame is the
// risen pose, so the paused gallery tile, reduced motion and the sharing
// card all show the ghost at full height. `avatar.tsx` renders it; its
// styles are `ghost.css`.
//
// One image holds the whole ghost and is drawn twice. The lower copy shows
// the tail and stays put; the upper copy shows the head and slides down over
// it. The body between them is the same pixel row repeated, so the join
// never shows. The mouth is SVG so it can change shape.
export function GhostDecoration({ frame }: { frame: string }) {
  return (
    <div className="pf-avatar-ghost" aria-hidden="true">
      <img
        className="pf-avatar-ghostTail"
        src={frame}
        alt=""
        width="528"
        height="528"
        decoding="async"
        fetchPriority="low"
      />
      <div className="pf-avatar-ghostHead">
        <img
          src={frame}
          alt=""
          width="528"
          height="528"
          decoding="async"
          fetchPriority="low"
        />
        <svg viewBox="0 0 1000 1000" fill="none" focusable="false">
          <g
            fill="#f878a2"
            stroke="#121014"
            strokeWidth="10"
            strokeLinejoin="round"
          >
            <path
              className="pf-avatar-ghostWail"
              d="M200 252C224 240 250 234 272 233C276 236 275 241 273 247L260 297C257 306 250 308 245 302L198 262C193 258 194 255 200 252Z"
            />
            <g className="pf-avatar-ghostGasp">
              <ellipse
                cx="234"
                cy="268"
                rx="29"
                ry="52"
                transform="rotate(8 234 268)"
              />
            </g>
          </g>
        </svg>
      </div>
    </div>
  );
}
