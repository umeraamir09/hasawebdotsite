"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { SpriteName } from "../../lib/landing";
import { WAITLIST_MODE } from "../../lib/landing-mode";
import { useLandingSession } from "./landing-session";
import { Sprite } from "./sprite";

const sections: { id: string; label: string; sprite: SpriteName }[] = [
  { id: "examples", label: "examples", sprite: "s_house" },
  { id: "blocks", label: "blocks", sprite: "s_box" },
  { id: "themes", label: "themes", sprite: "s_palette" },
  { id: "how-it-works", label: "how it works", sprite: "s_signpost" },
  { id: "questions", label: "questions", sprite: "s_cat" },
];

// The sticky top bar. A pixel underline follows the section on screen; on
// phones the links move into a sheet with the town's sprites. A signed-in
// visitor gets one link to the editor, in the bar and in the sheet.
export function LandingNav() {
  const signedIn = useLandingSession();
  const [active, setActive] = useState<string | null>(null);
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    const seen = new Map<string, boolean>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries)
          seen.set(entry.target.id, entry.isIntersecting);
        setActive(sections.find(({ id }) => seen.get(id))?.id ?? null);
      },
      { rootMargin: "-45% 0px -50% 0px" },
    );
    for (const { id } of sections) {
      const section = document.getElementById(id);
      if (section) observer.observe(section);
    }
    return () => {
      window.removeEventListener("scroll", onScroll);
      observer.disconnect();
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    menu.current?.querySelector<HTMLElement>("a")?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      toggle.current?.focus();
    };
    const onWide = () => {
      if (window.innerWidth > 860) setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("resize", onWide);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", onWide);
    };
  }, [open]);

  return (
    <header className="landing-nav" data-scrolled={scrolled} data-open={open}>
      <div className="landing-nav-bar">
        <Link className="landing-logo" href="/" aria-label="hasaweb.site home">
          <Sprite name="s_house" eager className="landing-logo-mark" />
          <span>hasaweb.site</span>
        </Link>
        <nav className="landing-nav-links" aria-label="Sections">
          {sections.map(({ id, label }) => (
            <a
              key={id}
              href={`#${id}`}
              aria-current={active === id ? "true" : undefined}
            >
              {label}
            </a>
          ))}
        </nav>
        <div className="landing-nav-actions">
          <AccountActions signedIn={signedIn} />
          <button
            ref={toggle}
            type="button"
            className="px-button landing-nav-toggle"
            data-style="outline"
            aria-expanded={open}
            aria-controls="landing-menu"
            aria-label={open ? "Close menu" : "Open menu"}
            onClick={() => setOpen((current) => !current)}
          >
            <svg viewBox="0 0 15 15" aria-hidden="true">
              {open ? (
                <path d="M1 1h3v1h1v1h1v1h3V3h1V2h1V1h3v3h-1v1h-1v1h-1v3h1v1h1v1h1v3h-3v-1h-1v-1h-1v-1H6v1H5v1H4v1H1v-3h1v-1h1V9h1V6H3V5H2V4H1z" />
              ) : (
                <path d="M1 2h13v2H1zM1 6.5h13v2H1zM1 11h13v2H1z" />
              )}
            </svg>
          </button>
        </div>
      </div>
      <div ref={menu} id="landing-menu" className="landing-menu" hidden={!open}>
        <nav aria-label="Sections">
          <ul>
            {sections.map(({ id, label, sprite }, index) => (
              <li key={id} style={{ "--i": index } as React.CSSProperties}>
                <a href={`#${id}`} onClick={() => setOpen(false)}>
                  <Sprite name={sprite} className="landing-menu-icon" />
                  <span className="landing-menu-label">{label}</span>
                  <span className="landing-menu-arrow" aria-hidden="true">
                    →
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <div className="landing-menu-actions">
          <AccountActions signedIn={signedIn} menu />
        </div>
        <Sprite name="x_street" className="landing-menu-street" />
      </div>
    </header>
  );
}

function AccountActions({
  signedIn,
  menu = false,
}: {
  signedIn: boolean;
  menu?: boolean;
}) {
  if (WAITLIST_MODE)
    return (
      <a className="px-button" data-style="primary" href="#top">
        join the waitlist
      </a>
    );
  if (signedIn)
    return (
      <Link className="px-button" data-style="primary" href="/editor">
        go to editor
      </Link>
    );
  if (menu)
    return (
      <>
        <Link className="px-button" data-style="secondary" href="/sign-in">
          sign in
        </Link>
        <Link className="px-button" data-style="primary" href="/sign-in">
          start building →
        </Link>
      </>
    );
  return (
    <>
      <Link className="landing-nav-signin" href="/sign-in">
        sign in
      </Link>
      <Link className="px-button" data-style="primary" href="/sign-in">
        start building
      </Link>
    </>
  );
}
