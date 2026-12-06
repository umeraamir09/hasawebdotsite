# Product analytics

`@hasaweb/analytics` sends product events and Worker exceptions to PostHog. Published portfolios do not use it.

`POSTHOG_KEY` is the public project key (`phc_…`). When it is missing or blank, every function returns without a network call. `POSTHOG_HOST` defaults to `https://eu.i.posthog.com`.

The browser never calls PostHog directly. `proxyPostHog` forwards `/ingest` on the web Worker to the EU ingest and asset hosts, strips cookies, and passes `CF-Connecting-IP` only as `X-Forwarded-For` so PostHog can derive a country and city. The address is not stored on the event.

`captureSignUp` records one `signed_up` event for a new account id, with the first-touch cookie (`hw_ft`) and the sign-in provider cookie (`hw_sp`). It does not read the account email or name.
