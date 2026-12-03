"use client";

import { useEffect, useId, useState } from "react";

type State = "idle" | "sending" | "joined" | "invalid" | "unavailable";

// The pre-launch twin of AddressStart: one email field and a join button. It
// posts JSON when JavaScript runs. Without it the form posts to the same
// endpoint and the Worker redirects back to /?waitlist=<result>.
export function WaitlistStart({
  variant = "hero",
}: {
  variant?: "hero" | "closing";
}) {
  const id = useId();
  const [state, setState] = useState<State>("idle");
  useEffect(() => {
    const result = new URLSearchParams(location.search).get("waitlist");
    if (result === "joined" || result === "invalid" || result === "unavailable")
      setState(result);
  }, []);
  return (
    <form
      className="address-start"
      data-variant={variant}
      action="/api/waitlist"
      method="post"
      onSubmit={async (event) => {
        event.preventDefault();
        const form = event.currentTarget;
        const email = new FormData(form).get("email");
        setState("sending");
        try {
          const response = await fetch("/api/waitlist", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ email }),
          });
          if (response.ok) form.reset();
          setState(
            response.ok
              ? "joined"
              : response.status === 422
                ? "invalid"
                : "unavailable",
          );
        } catch {
          setState("unavailable");
        }
      }}
    >
      <div className="address-start-row">
        <label className="sr-only" htmlFor={id}>
          Your email address
        </label>
        <div
          className="address-start-field"
          data-kind="email"
          data-invalid={state === "invalid"}
        >
          <span className="address-start-name">
            <input
              id={id}
              name="email"
              type="email"
              required
              placeholder="you@email.com"
              autoComplete="email"
              maxLength={254}
              aria-invalid={state === "invalid"}
              aria-describedby={`${id}-help`}
              onChange={() => state !== "sending" && setState("idle")}
            />
          </span>
        </div>
        <button
          className="px-button"
          data-style="primary"
          type="submit"
          disabled={state === "sending"}
        >
          join the waitlist
        </button>
      </div>
      <p
        id={`${id}-help`}
        className="address-start-help waitlist-message"
        data-state={state}
        aria-live="polite"
      >
        {state === "joined"
          ? "you're on the list. we'll email you when it opens."
          : state === "invalid"
            ? "that email doesn't look right."
            : state === "unavailable"
              ? "couldn't save that. try again in a minute."
              : ""}
      </p>
    </form>
  );
}
