import { WAITLIST_MODE } from "../../lib/landing-mode";
import { AddressStart } from "./address-start";
import { WaitlistStart } from "./waitlist-start";

// The one switch for the entry page's call to action. See lib/landing-mode.ts.
export function LandingStart({
  variant,
  hint,
}: {
  variant: "hero" | "closing";
  hint?: string | undefined;
}) {
  return WAITLIST_MODE ? (
    <WaitlistStart variant={variant} />
  ) : (
    <AddressStart variant={variant} {...(hint === undefined ? {} : { hint })} />
  );
}
