"use client";

import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useState,
} from "react";
import { readOwner } from "../../lib/auth-client";
import { WAITLIST_MODE } from "../../lib/landing-mode";

const SignedIn = createContext(false);

// One session check for the entry page. A missing session, and a failed
// check, both stay on the public links. The header and footer read it.
export function LandingSession({ children }: { children: ReactNode }) {
  const [signedIn, setSignedIn] = useState(false);
  useEffect(() => {
    if (WAITLIST_MODE) return;
    const controller = new AbortController();
    readOwner(controller.signal)
      .then((owner) => {
        if (!controller.signal.aborted) setSignedIn(owner !== null);
      })
      .catch(() => {});
    return () => controller.abort();
  }, []);
  return <SignedIn.Provider value={signedIn}>{children}</SignedIn.Provider>;
}

export function useLandingSession() {
  return useContext(SignedIn);
}
