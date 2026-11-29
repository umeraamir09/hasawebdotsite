"use client";

import {
  type CSSProperties,
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  customPreviewTokens,
  hueSeed,
  landingFonts,
  landingThemes,
  previewFontFamily,
  previewTokens,
  spriteUrl,
} from "../../lib/landing";
import { Sprite } from "./sprite";
import { TownAvatar } from "./town-avatar";

type Mode = "light" | "dark" | "system";
type Decoration = "none" | "cat" | "hands";
type Choice = {
  themeId: string;
  hue: number | null;
  fontId: string;
  decoration: Decoration;
  mode: Mode;
};

const DARK = "(prefers-color-scheme: dark)";
function subscribeScheme(change: () => void) {
  const query = matchMedia(DARK);
  query.addEventListener("change", change);
  return () => query.removeEventListener("change", change);
}

const decorations: { id: Decoration; name: string }[] = [
  { id: "none", name: "none" },
  { id: "cat", name: "ginger cat" },
  { id: "hands", name: "hands" },
];

// The cursor's tour while the visitor only watches: each step names the
// control it presses and the label it shows.
const TOUR: { pick: Partial<Choice>; target: string; label: string }[] = [
  { pick: { fontId: "lora" }, target: "font-lora", label: "font → lora" },
  {
    pick: { decoration: "hands" },
    target: "decoration-hands",
    label: "hands on",
  },
  { pick: { themeId: "clay" }, target: "theme-clay", label: "theme → clay" },
  { pick: { mode: "dark" }, target: "mode-dark", label: "lights off" },
  { pick: { hue: 205 }, target: "hue", label: "your own color" },
  { pick: { decoration: "cat" }, target: "decoration-cat", label: "cat on" },
  {
    pick: { themeId: "violet", hue: null, mode: "light", fontId: "lora" },
    target: "theme-violet",
    label: "back to violet",
  },
];

/** The six outfits row and the style stage beneath it share one choice. */
export function StyleStudio() {
  const id = useId();
  const [choice, setChoice] = useState<Choice>({
    themeId: "violet",
    hue: null,
    fontId: "dm-sans",
    decoration: "none",
    mode: "light",
  });
  const [touched, setTouched] = useState(false);
  const [cursor, setCursor] = useState<{
    x: number;
    y: number;
    label: string;
  } | null>(null);
  const stage = useRef<HTMLDivElement>(null);
  const prefersDark = useSyncExternalStore(
    subscribeScheme,
    () => matchMedia(DARK).matches,
    () => false,
  );
  const mode =
    choice.mode === "system" ? (prefersDark ? "dark" : "light") : choice.mode;
  const seed = choice.hue === null ? null : hueSeed(choice.hue);
  const tokens = seed
    ? customPreviewTokens(seed, mode)
    : previewTokens(choice.themeId, mode);

  const pick = (next: Partial<Choice>) => {
    setTouched(true);
    setCursor(null);
    setChoice((current) => ({ ...current, ...next }));
  };

  useEffect(() => {
    const element = stage.current;
    if (!element || touched) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let step = 0;
    let timer = 0;
    let running = false;
    const run = () => {
      const tour = TOUR[step % TOUR.length];
      step += 1;
      if (!tour) return;
      const target = element.querySelector<HTMLElement>(
        `[data-tour="${tour.target}"]`,
      );
      if (target) {
        const box = target.getBoundingClientRect();
        const home = element.getBoundingClientRect();
        setCursor({
          x: box.left - home.left + box.width * 0.72,
          y: box.top - home.top + box.height * 0.62,
          label: tour.label,
        });
      }
      timer = window.setTimeout(() => {
        setChoice((current) => ({ ...current, ...tour.pick }));
        timer = window.setTimeout(run, 1900);
      }, 700);
    };
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting && !running) {
          running = true;
          timer = window.setTimeout(run, 900);
        } else if (!entry?.isIntersecting && running) {
          running = false;
          window.clearTimeout(timer);
          setCursor(null);
        }
      },
      { threshold: 0.45 },
    );
    observer.observe(element);
    return () => {
      observer.disconnect();
      window.clearTimeout(timer);
    };
  }, [touched]);

  const theme = landingThemes.find((t) => t.id === choice.themeId);
  const themeName = seed ? "your color" : (theme?.name ?? "");
  return (
    <>
      <fieldset className="outfits" data-reveal="">
        <legend className="sr-only">Theme</legend>
        {landingThemes.map((outfit, index) => {
          const vars = previewTokens(outfit.id, "light");
          return (
            <label
              key={outfit.id}
              className="outfit"
              style={{ ...vars, "--i": index } as CSSProperties}
            >
              <input
                type="radio"
                name={`${id}-outfit`}
                value={outfit.id}
                checked={!seed && choice.themeId === outfit.id}
                onChange={() => pick({ themeId: outfit.id, hue: null })}
              />
              <span className="outfit-frame" aria-hidden="true">
                <span className="outfit-card">
                  <span
                    className="outfit-banner"
                    style={{
                      backgroundImage: `url(${spriteUrl("b_mountains")})`,
                    }}
                  />
                  <Sprite name="a_sam" className="outfit-avatar" />
                  <span className="outfit-name">Sam Mensah</span>
                  <span className="outfit-role">backend engineer</span>
                  <span className="outfit-button">say hi</span>
                  <span className="outfit-lines">
                    <span />
                    <span />
                    <span />
                  </span>
                </span>
              </span>
              <span className="outfit-legend">
                <span className="outfit-swatch" />
                {outfit.name.toLowerCase()}
              </span>
            </label>
          );
        })}
      </fieldset>

      <div className="style-stage" ref={stage} data-reveal="">
        <Sprite name="s_sparkles" className="style-stage-sparkle" />
        <section
          className="style-preview"
          data-mode={mode}
          style={
            {
              ...tokens,
              fontFamily: previewFontFamily(choice.fontId),
            } as CSSProperties
          }
          aria-label="Leo's portfolio in the selected style"
        >
          <p className="sr-only" role="status">
            Showing {themeName},{" "}
            {landingFonts.find((f) => f.id === choice.fontId)?.name}, {mode}{" "}
            mode, decoration {choice.decoration}
          </p>
          <div
            className="style-preview-banner"
            style={{ backgroundImage: `url(${spriteUrl("b_night")})` }}
          />
          <div className="style-preview-head">
            <div className="style-preview-avatar">
              <TownAvatar
                src={spriteUrl("a_leo")}
                alt="Leo Brandt"
                decoration={choice.decoration}
                size={108}
              />
            </div>
            <div>
              <h3>Leo Brandt</h3>
              <p>game dev student · berlin</p>
            </div>
          </div>
          <p className="style-preview-bio">
            i make small, strange games about weather. second-year cs student,
            looking for a summer internship in tools or engine work.
          </p>
          <ul className="style-preview-links">
            <li>github</li>
            <li>itch.io</li>
            <li>email</li>
            <li data-accent="">resume</li>
          </ul>
          <h4>skills</h4>
          <ul className="style-preview-skills">
            {["c#", "unity", "godot", "blender", "hlsl", "git"].map((skill) => (
              <li key={skill}>{skill}</li>
            ))}
          </ul>
          <div className="style-preview-projects">
            {(
              [
                ["drizzle", "b_beach"],
                ["peak hour", "b_mountains"],
              ] as const
            ).map(([name, art]) => (
              <article key={name}>
                <Sprite name={art} />
                <h5>{name}</h5>
              </article>
            ))}
          </div>
        </section>

        <div className="style-controls">
          <fieldset>
            <legend>theme</legend>
            <div className="style-themes">
              {landingThemes.map((option) => (
                <label
                  key={option.id}
                  className="style-tile"
                  data-tour={`theme-${option.id}`}
                  style={
                    {
                      "--tile-surface": option.light.surface,
                      "--tile-accent": option.light.accent,
                    } as CSSProperties
                  }
                >
                  <input
                    type="radio"
                    name={`${id}-theme`}
                    value={option.id}
                    checked={!seed && choice.themeId === option.id}
                    onChange={() => pick({ themeId: option.id, hue: null })}
                  />
                  <span className="style-theme-swatch" aria-hidden="true" />
                  <span>{option.name.toLowerCase()}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <div className="style-hue" data-tour="hue">
            <label htmlFor={`${id}-hue`}>your color</label>
            <div>
              <input
                id={`${id}-hue`}
                type="range"
                min="0"
                max="359"
                value={choice.hue ?? 280}
                aria-valuetext={seed ? `custom color ${seed}` : "not set"}
                onChange={(event) => pick({ hue: Number(event.target.value) })}
              />
              <span
                className="style-hue-swatch"
                data-on={seed !== null}
                style={{ background: seed ?? "transparent" }}
              />
            </div>
          </div>
          <fieldset>
            <legend>font</legend>
            <div className="style-fonts">
              {landingFonts.map((font) => (
                <label
                  key={font.id}
                  className="style-tile"
                  data-tour={`font-${font.id}`}
                >
                  <input
                    type="radio"
                    name={`${id}-font`}
                    value={font.id}
                    checked={choice.fontId === font.id}
                    onChange={() => pick({ fontId: font.id })}
                  />
                  <span
                    className="style-font-sample"
                    style={{ fontFamily: previewFontFamily(font.id) }}
                    aria-hidden="true"
                  >
                    Aa
                  </span>
                  <span>{font.name}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend>decoration</legend>
            <div className="style-decorations">
              {decorations.map((decoration) => (
                <label
                  key={decoration.id}
                  className="style-tile"
                  data-tour={`decoration-${decoration.id}`}
                >
                  <input
                    type="radio"
                    name={`${id}-decoration`}
                    value={decoration.id}
                    checked={choice.decoration === decoration.id}
                    onChange={() => pick({ decoration: decoration.id })}
                  />
                  <span className="style-decoration-sample" aria-hidden="true">
                    <TownAvatar
                      src={spriteUrl("a_leo")}
                      alt=""
                      decoration={decoration.id}
                      size={46}
                    />
                  </span>
                  <span>{decoration.name}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <fieldset className="style-modes">
            <legend className="sr-only">initial mode</legend>
            {(["light", "dark", "system"] as const).map((option) => (
              <label key={option} data-tour={`mode-${option}`}>
                <input
                  type="radio"
                  name={`${id}-mode`}
                  value={option}
                  checked={choice.mode === option}
                  onChange={() => pick({ mode: option })}
                />
                <span>{option}</span>
              </label>
            ))}
          </fieldset>
        </div>
        {cursor && (
          <span
            className="style-cursor"
            aria-hidden="true"
            style={{ translate: `${cursor.x}px ${cursor.y}px` }}
          >
            <svg viewBox="0 0 16 20" aria-hidden="true">
              <path d="M1 1v16l4-4 3 6 3-1-3-6h6Z" />
            </svg>
            <span key={cursor.label}>{cursor.label}</span>
          </span>
        )}
      </div>
    </>
  );
}
