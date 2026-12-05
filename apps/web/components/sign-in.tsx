// biome-ignore-all lint/performance/noImgElement: Static Figma assets use intrinsic SVG geometry; Cloudflare image optimization is disabled.
"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  addressFromSearch,
  storeAddressSuggestion,
} from "../lib/address-suggestion";
import {
  authErrorMessage,
  type Provider,
  providerNames,
  readOwner,
  startSignIn,
} from "../lib/auth-client";
import { Sprite } from "./landing/sprite";

// Under 721px the page uses this instead of the scene photo, so the
// photo is not requested.
const SCENE_FALLBACK =
  "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";

function ProviderIcon({ provider }: { provider: Provider }) {
  if (provider === "github")
    return <img src="/auth/github.svg" alt="" width="24" height="24" />;
  return (
    <span className="google-icon" aria-hidden="true">
      <img className="google-blue" src="/auth/google-blue.svg" alt="" />
      <img className="google-red" src="/auth/google-red.svg" alt="" />
      <img className="google-yellow" src="/auth/google-yellow.svg" alt="" />
      <img className="google-green" src="/auth/google-green.svg" alt="" />
    </span>
  );
}

export function SignIn() {
  const router = useRouter();
  const [pending, setPending] = useState<Provider | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [returning, setReturning] = useState(false);
  const [prefilled, setPrefilled] = useState<string | null>(null);
  const busy = useRef(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const name = addressFromSearch(params.toString());
    if (name) {
      storeAddressSuggestion(name);
      setPrefilled(name);
    }
    setMessage(authErrorMessage(params.get("error")));
    setReturning(params.get("reason") === "session_expired");
    const controller = new AbortController();
    readOwner(controller.signal)
      .then((owner) => {
        if (owner) router.replace("/auth/entry");
      })
      .catch(() => {});
    // A browser Back action from provider consent must allow a fresh attempt.
    const reset = () => {
      busy.current = false;
      setPending(null);
    };
    window.addEventListener("pageshow", reset);
    return () => {
      controller.abort();
      window.removeEventListener("pageshow", reset);
    };
  }, [router]);

  async function connect(provider: Provider) {
    if (busy.current) return;
    busy.current = true;
    setPending(provider);
    setMessage(null);
    try {
      await startSignIn(provider);
    } catch {
      setMessage(
        "We couldn't reach sign-in. Check your connection and choose a provider to retry.",
      );
      busy.current = false;
      setPending(null);
    }
  }

  return (
    <main className="landing signin">
      <link
        rel="preload"
        as="image"
        href="/auth/signin-scene.jpg"
        media="(min-width: 721px)"
      />
      <section className="signin-panel" aria-labelledby="sign-in-title">
        <div className="signin-form">
          <Link
            className="landing-logo"
            href="/"
            aria-label="hasaweb.site home"
          >
            <Sprite name="s_house" eager className="landing-logo-mark" />
            <span>hasaweb.site</span>
          </Link>
          <div className="signin-intro">
            <h1 id="sign-in-title">
              {returning ? "Welcome back" : "Your website starts here"}
            </h1>
            <p>
              {returning
                ? "Sign in to reopen your saved portfolio."
                : "Sign up or sign in to build your portfolio."}
            </p>
          </div>
          {prefilled && (
            <p className="signin-claim" data-prefilled-address={prefilled}>
              <strong>{prefilled}.hasaweb.site</strong> is free. The address
              step starts with this name.
            </p>
          )}
          {message && (
            <div className="signin-error" role="alert">
              <p>Sign-in didn't finish.</p>
              <p>{message}</p>
            </div>
          )}
          <div className="signin-providers" aria-busy={!!pending}>
            {(["github", "google"] as const).map((provider) => (
              <button
                className="px-button"
                data-style="outline"
                type="button"
                key={provider}
                disabled={!!pending}
                onClick={() => connect(provider)}
              >
                <ProviderIcon provider={provider} />
                <span>
                  {pending === provider
                    ? `Connecting to ${providerNames[provider]}...`
                    : `Continue with ${providerNames[provider]}`}
                </span>
              </button>
            ))}
          </div>
          <p className="sr-only" role="status">
            {pending
              ? `Connecting to ${providerNames[pending]}. Please wait.`
              : ""}
          </p>
          <Link className="signin-back" href="/">
            Back to home
          </Link>
        </div>
      </section>
      <aside className="signin-scene" aria-hidden="true">
        <picture>
          {/* Kept in step with the 720px phone layout in sign-in.css. */}
          <source media="(min-width: 721px)" srcSet="/auth/signin-scene.jpg" />
          <img alt="" src={SCENE_FALLBACK} width="1024" height="1024" />
        </picture>
      </aside>
    </main>
  );
}
