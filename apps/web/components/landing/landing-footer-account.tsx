"use client";

import Link from "next/link";
import { useLandingSession } from "./landing-session";

export function LandingFooterAccount() {
  const signedIn = useLandingSession();
  if (signedIn) return <Link href="/editor">go to editor</Link>;
  return (
    <>
      <Link href="/sign-in">start building</Link>
      <Link href="/sign-in">sign in</Link>
    </>
  );
}
