import Link from "next/link";
import type { ReactNode } from "react";
import { Sprite } from "./sprite";

export const LEGAL_CONTACT = "privacy@hasaweb.site";

/** Shared frame for /privacy and /terms: logo, article, footer links. */
export function LegalPage({
  title,
  updated,
  children,
}: {
  title: string;
  updated: string;
  children: ReactNode;
}) {
  return (
    <div className="landing legal">
      <header className="legal-header">
        <Link className="landing-logo" href="/" aria-label="hasaweb.site home">
          <Sprite name="s_house" eager className="landing-logo-mark" />
          <span>hasaweb.site</span>
        </Link>
      </header>
      <main className="legal-main">
        <article className="legal-article">
          <h1>{title}</h1>
          <p className="legal-updated">Last updated {updated}</p>
          {children}
        </article>
      </main>
      <footer className="legal-footer">
        <nav aria-label="Legal">
          <Link href="/">Home</Link>
          <Link href="/privacy">Privacy</Link>
          <Link href="/terms">Terms</Link>
          <a href={`mailto:${LEGAL_CONTACT}`}>{LEGAL_CONTACT}</a>
        </nav>
      </footer>
    </div>
  );
}
