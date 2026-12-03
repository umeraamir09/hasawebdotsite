"use client";

import Link from "next/link";
import { WAITLIST_MODE } from "../../lib/landing-mode";
import { useLandingSession } from "./landing-session";

export function LandingFooterAccount() {
  const signedIn = useLandingSession();
  if (WAITLIST_MODE) return <a href="#top">join the waitlist</a>;
  if (signedIn) return <Link href="/editor">go to editor</Link>;
  return (
    <>
      <Link href="/sign-in">start building</Link>
      <Link href="/sign-in">sign in</Link>
    </>
  );
}
