// "waitlist" turns the entry page into a pre-launch page: the address field
// becomes an email field and every link into the app is hidden. Unset, the
// page is the launch page. Next inlines the value at build time, so build and
// deploy through `pnpm deploy:waitlist`, which also sets the Worker's own
// `LANDING_MODE` so the two cannot disagree.
export const WAITLIST_MODE =
  process.env.NEXT_PUBLIC_LANDING_MODE === "waitlist";
