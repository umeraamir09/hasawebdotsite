"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import {
  normalizeAddressSuggestion,
  storeAddressSuggestion,
} from "../../lib/address-suggestion";
import { setTypedName, useTypedName } from "./name-store";

const SAMPLES = ["maya", "leo", "aisha", "sam", "priya", "kofi", "yourname"];

// The address field and Start building. A typed name only travels to the
// setup guide's Address step as a suggestion; sign-in comes first and
// nothing is checked or reserved here. Without JavaScript the form still
// opens sign-in. While the field is empty, sample names type themselves in
// as a ghost; reduced motion shows a still placeholder instead.
export function AddressStart({
  variant = "hero",
  hint,
}: {
  variant?: "hero" | "closing";
  hint?: string;
}) {
  const router = useRouter();
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const value = useTypedName();
  const [invalid, setInvalid] = useState(false);
  const [focused, setFocused] = useState(false);
  const ghost = useGhostName(value === "" && !focused);
  return (
    <form
      className="address-start"
      data-variant={variant}
      action="/sign-in"
      method="get"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (value.trim()) {
          const name = normalizeAddressSuggestion(value);
          if (!name) {
            setInvalid(true);
            input.current?.focus();
            return;
          }
          storeAddressSuggestion(name);
        }
        router.push("/sign-in");
      }}
    >
      <div className="address-start-row">
        <label className="sr-only" htmlFor={id}>
          Your address name (optional)
        </label>
        {/* biome-ignore lint/a11y/noStaticElementInteractions: Clicking the suffix focuses the field, as clicking a label would. */}
        {/* biome-ignore lint/a11y/useKeyWithClickEvents: The input inside takes keyboard focus itself. */}
        <div
          className="address-start-field"
          data-invalid={invalid}
          data-ghost={ghost !== null}
          onClick={() => input.current?.focus()}
        >
          <span className="address-start-name">
            <span className="address-start-mirror" aria-hidden="true">
              {value || ghost || "yourname"}
            </span>
            <input
              ref={input}
              id={id}
              name="name"
              value={value}
              placeholder="yourname"
              autoCapitalize="none"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              maxLength={40}
              aria-invalid={invalid}
              aria-describedby={`${id}-help`}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              onChange={(event) => {
                setTypedName(event.target.value);
                setInvalid(false);
              }}
            />
            {ghost !== null && (
              <span className="address-start-ghost" aria-hidden="true">
                {ghost}
                <span className="address-start-caret" />
              </span>
            )}
          </span>
          <span className="address-start-suffix" aria-hidden="true">
            .hasaweb.site
          </span>
        </div>
        <button className="px-button" data-style="primary" type="submit">
          start building
          <svg viewBox="0 0 20 20" aria-hidden="true">
            <path d="M3 9h11V7h2v2h1v2h-1v2h-2v-2H3zM12 5h2v2h-2zM12 13h2v2h-2z" />
          </svg>
        </button>
      </div>
      <p id={`${id}-help`} className="address-start-help" aria-live="polite">
        {invalid
          ? "use 3 to 30 lowercase letters, numbers or hyphens, with no hyphen at either end."
          : (hint ?? "you pick it for real after you sign in")}
      </p>
    </form>
  );
}

/** Types sample names in and out while `active`; null when inactive. */
function useGhostName(active: boolean) {
  const [text, setText] = useState<string | null>(null);
  useEffect(() => {
    if (!active || matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setText(null);
      return;
    }
    let sample = 0;
    let length = 0;
    let deleting = false;
    let timer = 0;
    const tick = () => {
      const word = SAMPLES[sample % SAMPLES.length] ?? "yourname";
      if (!deleting) {
        length += 1;
        setText(word.slice(0, length));
        if (length >= word.length) {
          deleting = true;
          timer = window.setTimeout(tick, 1800);
          return;
        }
        timer = window.setTimeout(tick, 90 + Math.random() * 70);
        return;
      }
      length -= 1;
      setText(word.slice(0, length));
      if (length <= 0) {
        deleting = false;
        sample += 1;
        timer = window.setTimeout(tick, 380);
        return;
      }
      timer = window.setTimeout(tick, 45);
    };
    timer = window.setTimeout(tick, 600);
    return () => window.clearTimeout(timer);
  }, [active]);
  return active ? text : null;
}
