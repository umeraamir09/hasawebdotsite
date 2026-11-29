"use client";

import { useEffect, useState } from "react";
import { spriteUrl } from "../../lib/landing";
import { Sprite } from "./sprite";
import { TownAvatar } from "./town-avatar";

const ROLES = ["Frontend Developer", "Web Designer", "Design Engineer"];

// 7 rows by 30 weeks of a believable contribution year: quiet weekends, a
// busier stretch in the middle and a few empty weeks.
const GRAPH = Array.from({ length: 7 * 30 }, (_, index) => {
  const week = Math.floor(index / 7);
  const day = index % 7;
  const wave = Math.sin(week / 3.2) + Math.sin(week / 1.7 + day);
  const weekend = day === 0 || day === 6 ? -1.2 : 0;
  const quiet = week === 9 || week === 10 || week === 22 ? -3 : 0;
  const value = wave + weekend + quiet + ((index * 37) % 11) / 6;
  return value < 0.2
    ? 0
    : value < 1
      ? 1
      : value < 1.6
        ? 2
        : value < 2.2
          ? 3
          : 4;
});

// The hero's browser window: Maya's portfolio as a visitor sees it. Her
// role types itself, her clock runs on Lagos time, and her avatar switches
// decorations with the same component published portfolios use.
export function HeroDemo() {
  const role = useTypedRole();
  const decoration = useDecorationCycle();
  return (
    <div className="hero-browser">
      <div className="hero-browser-chrome" aria-hidden="true">
        <span className="hero-browser-dots">
          <span />
          <span />
          <span />
        </span>
        <span className="hero-browser-url">
          <span className="live-dot" />
          maya.hasaweb.site
        </span>
        <span className="hero-browser-label">a live portfolio</span>
      </div>
      <div className="hero-browser-viewport">
        <div className="hero-site">
          <div className="hero-site-nav" aria-hidden="true">
            <span className="hero-site-logo">maya.</span>
            <span className="hero-site-links">
              <span data-current="">Home</span>
              <span>Projects</span>
              <span>Resume</span>
              <span>Contact</span>
              <svg viewBox="0 0 20 20" aria-hidden="true">
                <path d="M13 3a7 7 0 1 0 4 12A6 6 0 0 1 13 3Z" />
              </svg>
            </span>
          </div>
          <article className="hero-site-profile">
            <div
              className="hero-site-banner"
              style={{ backgroundImage: `url(${spriteUrl("b_meadow")})` }}
            />
            <div className="hero-site-avatar" data-decoration={decoration}>
              <TownAvatar
                src={spriteUrl("a_maya")}
                alt="Maya Okafor"
                decoration={decoration}
              />
              <span className="hero-site-cursor" aria-hidden="true">
                <svg viewBox="0 0 16 20" aria-hidden="true">
                  <path d="M1 1v16l4-4 3 6 3-1-3-6h6Z" />
                </svg>
                <span>{decoration === "cat" ? "ginger cat" : "hands"} on</span>
              </span>
            </div>
            <div className="hero-site-actions" aria-hidden="true">
              <span className="hero-site-button">
                Resume
                <svg viewBox="0 0 16 16" aria-hidden="true">
                  <path d="M4 1h6l3 3v11H4zm5 1v3h3M6 9h5M6 12h5" />
                </svg>
              </span>
              <span className="hero-site-button" data-accent="">
                Let&rsquo;s talk →
              </span>
            </div>
            <h3 className="hero-site-name">Maya Okafor</h3>
            <p className="hero-site-role">
              <span className="sr-only">{ROLES[0]}</span>
              <span aria-hidden="true">
                {role}
                <span className="hero-site-caret" />
              </span>
            </p>
            <ul className="hero-site-chips" aria-label="Maya's links">
              <li>
                <GitHubIcon />
                @mayaokafor
              </li>
              <li>
                <svg viewBox="0 0 16 16" aria-hidden="true">
                  <path d="M2 2h3l3 4 3-4h2l-4 5 5 7h-3l-3.5-4.5L4 14H2l5-6Z" />
                </svg>
                @mayamakes
              </li>
              <li>
                <svg viewBox="0 0 16 16" aria-hidden="true">
                  <path d="M1 3h14v10H1zm1 1v1l6 4 6-4V4z" />
                </svg>
                maya@okafor.dev
              </li>
            </ul>
            <p className="hero-site-bio">
              I build small tools for big teams. Right now: making forms less
              annoying, one input at a time.
            </p>
            <p className="hero-site-meta">
              <span>
                <svg viewBox="0 0 16 16" aria-hidden="true">
                  <path d="M8 1a5 5 0 0 1 5 5c0 4-5 9-5 9S3 10 3 6a5 5 0 0 1 5-5Zm0 3a2 2 0 1 0 0 4 2 2 0 0 0 0-4Z" />
                </svg>
                Lagos
              </span>
              <LagosClock />
            </p>
          </article>
          <section className="hero-site-graph" aria-label="Maya's GitHub graph">
            <p className="hero-site-graph-title">
              <GitHubIcon />
              Building, bit by bit
            </p>
            <p className="hero-site-graph-count">
              412 contributions in the last year
            </p>
            <div className="hero-site-cells" aria-hidden="true">
              {GRAPH.map((level, index) => (
                <span
                  // biome-ignore lint/suspicious/noArrayIndexKey: A fixed decorative grid.
                  key={index}
                  data-level={level}
                  style={{ "--i": index } as React.CSSProperties}
                />
              ))}
            </div>
          </section>
          <section className="hero-site-projects" aria-label="Maya's projects">
            {(
              [
                { name: "Tidy forms", art: "b_beach", tag: "TypeScript" },
                { name: "Slow inbox", art: "b_mountains", tag: "React" },
              ] as const
            ).map((project) => (
              <article key={project.name}>
                <Sprite name={project.art} />
                <h4>{project.name}</h4>
                <span>{project.tag}</span>
              </article>
            ))}
          </section>
        </div>
      </div>
    </div>
  );
}

function GitHubIcon() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <path d="M8 1a7 7 0 0 0-2.2 13.6c.4.1.5-.2.5-.4v-1.3c-2 .4-2.4-.9-2.4-.9-.3-.8-.8-1-.8-1-.6-.4.1-.4.1-.4.7 0 1 .7 1 .7.6 1.1 1.7.8 2.1.6 0-.5.2-.8.4-1-1.5-.2-3.2-.8-3.2-3.4 0-.8.3-1.4.7-1.9 0-.2-.3-.9.1-1.9 0 0 .6-.2 1.9.7a6.6 6.6 0 0 1 3.5 0c1.3-.9 1.9-.7 1.9-.7.4 1 .1 1.7.1 1.9.5.5.7 1.1.7 1.9 0 2.7-1.6 3.2-3.2 3.4.3.2.5.7.5 1.3v2c0 .2.1.5.5.4A7 7 0 0 0 8 1Z" />
    </svg>
  );
}

function useTypedRole() {
  const [text, setText] = useState(ROLES[0] ?? "");
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let role = 0;
    let length = ROLES[0]?.length ?? 0;
    let deleting = false;
    let timer = window.setTimeout(tick, 3200);
    function tick() {
      const word = ROLES[role % ROLES.length] ?? "";
      if (deleting) {
        length -= 1;
        setText(word.slice(0, length));
        if (length <= 0) {
          deleting = false;
          role += 1;
          timer = window.setTimeout(tick, 320);
        } else timer = window.setTimeout(tick, 32);
        return;
      }
      const next = ROLES[role % ROLES.length] ?? "";
      length += 1;
      setText(next.slice(0, length));
      if (length >= next.length) {
        deleting = true;
        timer = window.setTimeout(tick, 3400);
      } else timer = window.setTimeout(tick, 70 + Math.random() * 60);
    }
    return () => window.clearTimeout(timer);
  }, []);
  return text;
}

function useDecorationCycle() {
  const [decoration, setDecoration] = useState<"cat" | "hands">("cat");
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = window.setInterval(
      () => setDecoration((current) => (current === "cat" ? "hands" : "cat")),
      7000,
    );
    return () => window.clearInterval(timer);
  }, []);
  return decoration;
}

const lagos = new Intl.DateTimeFormat("en-US", {
  timeZone: "Africa/Lagos",
  hour: "numeric",
  minute: "2-digit",
  second: "2-digit",
});

/** Maya's local time; each digit that changes rolls in. */
function LagosClock() {
  const [now, setNow] = useState<string | null>(null);
  useEffect(() => {
    const update = () => setNow(lagos.format(new Date()));
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, []);
  return (
    <span className="hero-site-clock">
      <svg viewBox="0 0 16 16" aria-hidden="true">
        <path d="M8 1a7 7 0 1 1 0 14A7 7 0 0 1 8 1Zm0 2a5 5 0 1 0 0 10A5 5 0 0 0 8 3Zm-.8 1.5h1.5v3.2l2.1 1.3-.8 1.3-2.8-1.7Z" />
      </svg>
      <span className="sr-only">Local time in Lagos</span>
      <span aria-hidden="true">
        {(now ?? "--:--:-- --").split("").map((char, index) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: Position is the identity; a changed digit remounts to roll in.
          <span key={`${index}-${char}`} className="hero-site-digit">
            {char}
          </span>
        ))}
      </span>
    </span>
  );
}
