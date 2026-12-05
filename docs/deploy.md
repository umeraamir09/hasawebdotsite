# Deploying to production

How to put hasaweb.site on a Cloudflare account on the Workers Free plan, and how to ship updates after that. Every command runs from the repository root unless a step says otherwise. Steps marked **dashboard** happen in the Cloudflare dashboard (dash.cloudflare.com) or another provider's website.

The production configs are `apps/web/wrangler.production.jsonc`, `apps/site/wrangler.production.jsonc` and `apps/jobs/wrangler.production.jsonc`. The plain `wrangler.jsonc` files are for local development; never deploy them.

## What runs where

| Worker | Hostnames | Job |
| --- | --- | --- |
| `hasaweb-web` | `hasaweb.site` | Sign-in, setup guide, editor, previews |
| `hasaweb-site` | `*.hasaweb.site`, including `assets.hasaweb.site` | Published portfolios and their uploads |
| `hasaweb-jobs` | none (reached through service bindings, queues and cron) | Owner API, publication, email, cleanup |

Storage, all in Western Europe (web and site use Smart Placement to run next to it, and jobs has a placement hint for London): one D1 database `hasaweb-weur`, three private R2 buckets (`hasaweb-sites-weur`, `hasaweb-assets-weur`, `hasaweb-draft-weur`) and three queues (`hasaweb-publication`, `hasaweb-contact`, `hasaweb-github`). No bucket is public. `site` serves uploads on `assets.hasaweb.site` after checking the published manifest, which is what makes unpublish and deletion remove them.

## Free plan limits that matter

| Limit | Free | What it means here |
| --- | --- | --- |
| CPU per invocation | 10 ms | The open risk. Publication batches measured about 30 ms p95 in October. See [step 12](#12-check-cpu-before-opening-sign-up). |
| Worker size (gzip) | 3 MB | web is 2,842 KiB and jobs 2,560 KiB. A web dependency of about 200 KiB more blocks deploys. |
| Requests | 100,000 a day, all Workers together | Each portfolio page and each image on `assets.hasaweb.site` is one request. |
| Queue operations | 10,000 a day | A dense publish uses up to about 1,700, so about five dense publishes a day. |
| Cron triggers | 5 per account | jobs uses four. |
| D1 | 5 GB, 5M rows read and 100k written a day | `pnpm ops d1-size --remote` reports size. |

Check [Cloudflare's limits page](https://developers.cloudflare.com/workers/platform/limits/) before launch; the numbers change.

## 1. Before you start

You need:

- A terminal in this repository with `pnpm install --frozen-lockfile` done and `pnpm build` passing on `main`.
- The Cloudflare account that holds the `hasaweb.site` zone, with the zone showing **Active**.
- A GitHub account (for the sign-in app), a second GitHub account that owns no portfolio (for the public graph token), a Google account, and a Resend account.
- A password manager. Every secret below goes there first, then into Cloudflare. Secrets never go in a file in this repository.

## 2. Log Wrangler in

```bash
pnpm exec wrangler login
```

A browser opens; approve access. Then confirm the account:

```bash
pnpm exec wrangler whoami
```

If it lists more than one account, set the right one for this terminal session with `export CLOUDFLARE_ACCOUNT_ID=<id from whoami>`.

## 3. Remove the October routing experiment

**Dashboard.** The October routing experiment left resources on this zone. Old routes take over the new ones and old cron triggers use up the five allowed.

1. Workers & Pages: delete any Worker whose name contains `spike`, `s2`, `s3` or `probe` (for example `hasaweb-s2-spike`, `hasaweb-s3-site`, `hasaweb-s3-redirect`).
2. Websites, hasaweb.site, Workers Routes: delete every route except `hasaweb.site/*` while it points at the live `hasaweb-waitlist` Worker. The `assets.hasaweb.site/*` route with Workers disabled must go, because it stops `site` from serving uploads. Remove the waitlist route in step 9, right before deploying web, after exporting the waitlist emails. The deploys create the routes they need.
3. R2: open each bucket named `hasaweb-s3-*`. Under Settings, remove its custom domain (`assets.hasaweb.site`) and confirm public `r2.dev` access is off. Then delete those buckets.
4. Websites, hasaweb.site, DNS: write down every record before changing anything. Delete the record R2 created for `assets` if one is left. Keep anything mail-related (MX, TXT for SPF or DKIM).

## 4. Create storage and queues

```bash
pnpm exec wrangler d1 create hasaweb-weur --location=weur
```

Always pass `--location`. Without it D1 picks a region on its own, and every query from a far-away Worker pays the round trip (from Lahore, about 200 ms per query to western North America). A database cannot move later; moving means exporting into a new one. The output prints a `database_id`. Paste it in place of `REPLACE_WITH_D1_DATABASE_ID` in all three `wrangler.production.jsonc` files.

```bash
pnpm exec wrangler r2 bucket create hasaweb-sites-weur --location weur
```

```bash
pnpm exec wrangler r2 bucket create hasaweb-assets-weur --location weur
```

```bash
pnpm exec wrangler r2 bucket create hasaweb-draft-weur --location weur
```

```bash
pnpm exec wrangler queues create hasaweb-publication
```

```bash
pnpm exec wrangler queues create hasaweb-contact
```

```bash
pnpm exec wrangler queues create hasaweb-github
```

**Dashboard.** Websites, hasaweb.site, Overview: copy the **Zone ID** from the right column and paste it in place of `REPLACE_WITH_ZONE_ID` in `apps/jobs/wrangler.production.jsonc`. The database ID and zone ID are identifiers, not secrets; they are committed.

## 5. Set up DNS, the www redirect and route failure mode

**Dashboard**, Websites, hasaweb.site.

DNS, add these records (all **Proxied**, orange cloud on). `192.0.2.1` is a reserved address that goes nowhere; the Worker routes answer before Cloudflare ever tries it.

| Type | Name | Content |
| --- | --- | --- |
| A | `hasaweb.site` (shown as `@`) | `192.0.2.1` |
| A | `*` | `192.0.2.1` |
| CNAME | `www` | `hasaweb.site` |

Rules, Redirect Rules, Create rule, "Redirect from WWW to root" template (or a custom rule): when hostname equals `www.hasaweb.site`, redirect dynamically to `concat("https://hasaweb.site", http.request.uri.path)`, status 301, keep query string. Redirect rules run before Workers, so `www` never reaches `site`.

SSL/TLS: set encryption mode to **Full (strict)** and turn on **Always Use HTTPS**. Edge Certificates should list `hasaweb.site, *.hasaweb.site` under Universal SSL.

Workers Routes: after the first deploy creates the routes, set **Request limit failure mode** to **Fail closed** so that a day over 100,000 requests shows an error instead of trying the fake origin.

## 6. Apply the database migrations

Back up first. On a new database the export is empty, but make it a habit:

```bash
mkdir -p backups && pnpm exec wrangler d1 export DB --remote --config apps/web/wrangler.production.jsonc --output backups/hasaweb-$(date +%Y%m%d-%H%M).sql
```

```bash
pnpm exec wrangler d1 migrations apply DB --remote --config apps/web/wrangler.production.jsonc
```

Wrangler lists the migrations and asks to confirm. `backups/` is git-ignored; keep exports out of the repository because they hold user data.

Never run `pnpm local:seed` against production. The reserved names and the example account come from migrations, so the database needs nothing else.

## 7. Collect the secrets

Collect all of these before deploying. Generate random values with `openssl`, which prints them to your terminal; copy each into your password manager.

| Name | Where it comes from | Goes on |
| --- | --- | --- |
| `BETTER_AUTH_SECRET` | `openssl rand -base64 48` | web and jobs, the same value on both |
| `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` | Sign-in GitHub OAuth app (below) | web and jobs |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Google OAuth client (below) | web and jobs |
| `GITHUB_SERVICE_TOKEN` | Zero-scope token from the second GitHub account (below) | jobs |
| `GITHUB_ACTIVITY_CLIENT_ID`, `GITHUB_ACTIVITY_CLIENT_SECRET` | Activity GitHub OAuth app (below) | jobs |
| `GITHUB_ACTIVITY_KEY` | `openssl rand -base64 32`. It cannot be rotated: a new value makes every stored grant unreadable. | jobs |
| `RESEND_API_KEY` | Resend (below) | jobs |
| `CLOUDFLARE_CACHE_PURGE_TOKEN` | Cloudflare API token (below) | jobs |
| `TURNSTILE_SECRET` | Turnstile widget (below) | site |

Two values are not secret and go in the committed configs instead: the Turnstile **site key** (replace `REPLACE_WITH_TURNSTILE_SITE_KEY` in `apps/site/wrangler.production.jsonc`) and `EMAIL_FROM` (already set to `hello@hasaweb.site` in the jobs config; change it there if you want another sender).

### GitHub sign-in app

github.com, Settings, Developer settings, OAuth Apps, New OAuth App.

- Application name: `hasaweb.site`
- Homepage URL: `https://hasaweb.site`
- Authorization callback URL: `https://hasaweb.site/api/auth/callback/github`

Register it, copy the Client ID, then Generate a new client secret and copy it at once (GitHub shows it only once). Do not reuse your development app; its callback points at `127.0.0.1`.

### GitHub activity app

Optional. Without it owners can show only a public graph. Create a second OAuth app the same way with name `hasaweb.site activity` and callback `https://hasaweb.site/api/owner/github/consent/callback`. Its ID and secret become `GITHUB_ACTIVITY_CLIENT_ID` and `GITHUB_ACTIVITY_CLIENT_SECRET`.

### GitHub service token

Sign in to the second GitHub account (one that will never own a portfolio). Settings, Developer settings, Personal access tokens, Tokens (classic), Generate new token. Name it `hasaweb public graphs`, choose an expiry you will remember to renew, and tick **no scopes**. The token reads public contribution calendars only.

### Google sign-in

console.cloud.google.com:

1. Create a project named `hasaweb`.
2. Google Auth Platform (or APIs & Services, OAuth consent screen): user type **External**, app name `hasaweb.site`, support email, authorized domain `hasaweb.site`, scopes `openid`, `email`, `profile`.
3. Clients, Create client, type **Web application**. Authorized JavaScript origin `https://hasaweb.site`. Authorized redirect URI `https://hasaweb.site/api/auth/callback/google`. Copy the client ID and secret.
4. Audience: press **Publish app** so the status is **In production**. In Testing, only the test users you list can sign in.

### Resend

resend.com, Domains, Add domain `hasaweb.site`. Resend shows DNS records (on `send`, `rsend` and `resend._domainkey`). Add each one in Cloudflare DNS exactly as shown, with the proxy **off** (grey cloud). Wait until Resend marks the domain Verified. Then API Keys, Create API key, permission **Sending access**, domain `hasaweb.site`. The free tier allows 100 emails a day.

### Turnstile

Cloudflare dashboard, Turnstile, Add widget. Name `hasaweb contact`, hostname `hasaweb.site` (it covers every subdomain), mode **Managed**. Copy the site key into the site config and keep the secret key for `TURNSTILE_SECRET`.

### PostHog

Optional. Product analytics stays off until this is set, including in local development. Create a PostHog account at [https://eu.posthog.com/signup](https://eu.posthog.com/signup) and choose the **EU** region, so it matches `POSTHOG_HOST` in the Worker configs. Do not add a payment card. On the free plan, ingestion stops at the monthly allowance instead of charging. One project is enough.

In the project, copy the project API key (it starts with `phc_`). That key is public in the browser. It is still stored as a Worker secret so it is not committed.

From each app directory, with the production config:

```bash
cd apps/web && pnpm exec wrangler secret put POSTHOG_KEY --config wrangler.production.jsonc
cd ../site && pnpm exec wrangler secret put POSTHOG_KEY --config wrangler.production.jsonc
cd ../jobs && pnpm exec wrangler secret put POSTHOG_KEY --config wrangler.production.jsonc
```

Paste the same `phc_` key each time. Web uses it for the browser and for sign-up. Site and jobs use it for Worker exceptions only. Leave it unset on any Worker you do not want to report.

In the PostHog project settings, confirm these and then deploy nothing else:

- **Discard client IP data** is on. GeoIP still fills country and city.
- **Record user sessions** is on. The SDK already masks inputs, the editor, the setup guide and the portfolio preview. The first 5,000 recordings a month are free, then recording stops on the free plan.
- Exception autocapture can stay off in the project. The app turns it on in code.
- Web vitals can stay off in the project. The app turns them on in code.

The browser shows a Feedback button once the web key is set. Responses are `feedback_submitted` events. To add a question without a code change, open Surveys, New survey, and choose a popover rather than a second feedback button. The first 1,500 responses a month are free.

A US project needs `"POSTHOG_HOST": "https://us.i.posthog.com"` in all three production `vars` blocks. The default in the repo is the EU host.

### Cache purge token

Cloudflare dashboard, My Profile, API Tokens, Create Token, Create Custom Token. Permissions: Zone, Cache Purge, Purge. Zone resources: Include, Specific zone, `hasaweb.site`. Nothing else. jobs uses it to purge both hosts after unpublish, suspension and account deletion. Free zones may purge by host at 5 requests a minute, which is enough for beta traffic.

## 8. Commit the identifiers

You have now edited the three production configs (database ID, zone ID, Turnstile site key). Check that only identifiers changed and no secret slipped in:

```bash
git diff -- apps/*/wrangler.production.jsonc
```

Commit them on a branch and merge through a pull request like any change, so that the configs on `main` match what runs.

## 9. Build and deploy for the first time

```bash
pnpm build
```

Check that no placeholder is left. This must print nothing:

```bash
grep -n REPLACE_WITH apps/*/wrangler.production.jsonc
```

A leftover D1 placeholder fails the deploy. The other two fail silently: a placeholder Turnstile key breaks every contact form, and a placeholder zone ID makes unpublish and account deletion retry their cache purge forever.

Secrets go up with `wrangler secret put` as shown below. Instead, you can keep one JSON file per Worker outside the repository (`{"NAME": "value", ...}`, readable only by you) and add `--secrets-file <path>` to each `wrangler deploy`, which uploads them with the deploy and skips the `secret put` loops.

web and jobs bind to each other. If Wrangler refuses a binding because the other Worker does not exist yet, the first deploy runs jobs twice as described below. If jobs deploys without complaint on the first pass, skip the commenting out and the second pass.

**site**:

```bash
cd apps/site && pnpm exec wrangler deploy --config wrangler.production.jsonc
```

```bash
pnpm exec wrangler secret put TURNSTILE_SECRET --config wrangler.production.jsonc
```

Each `secret put` prompts for the value. Paste it and press Enter; it is not echoed and not stored in shell history.

**jobs, first pass**: deploy as below. If Wrangler reports that service `hasaweb-web` does not exist, comment out the `"services"` block at the bottom of `apps/jobs/wrangler.production.jsonc` (put `//` before each of its lines; don't commit that) and run it again.

```bash
cd ../jobs && pnpm exec wrangler deploy --config wrangler.production.jsonc
```

Put each jobs secret (run once per name):

```bash
for name in BETTER_AUTH_SECRET GITHUB_CLIENT_ID GITHUB_CLIENT_SECRET GOOGLE_CLIENT_ID GOOGLE_CLIENT_SECRET GITHUB_SERVICE_TOKEN GITHUB_ACTIVITY_CLIENT_ID GITHUB_ACTIVITY_CLIENT_SECRET GITHUB_ACTIVITY_KEY RESEND_API_KEY CLOUDFLARE_CACHE_PURGE_TOKEN; do echo "== $name"; pnpm exec wrangler secret put $name --config wrangler.production.jsonc; done
```

**web**: first take the apex back from the waitlist. Export its signups (the file holds email addresses, so keep it out of the repository):

```bash
pnpm exec wrangler d1 export hasaweb-waitlist --remote --output ../../backups/waitlist-$(date +%Y%m%d).sql
```

Then in the dashboard, Workers Routes, delete the `hasaweb.site/*` route that points at `hasaweb-waitlist`. The waitlist goes offline from this moment until web finishes deploying, which takes about a minute. Delete the `hasaweb-waitlist` Worker later, once you no longer need it.

```bash
cd ../web && pnpm exec wrangler deploy --config wrangler.production.jsonc
```

```bash
for name in BETTER_AUTH_SECRET GITHUB_CLIENT_ID GITHUB_CLIENT_SECRET GOOGLE_CLIENT_ID GOOGLE_CLIENT_SECRET; do echo "== $name"; pnpm exec wrangler secret put $name --config wrangler.production.jsonc; done
```

Paste the same `BETTER_AUTH_SECRET` as on jobs. If they differ, every owner API call returns 401.

**jobs, second pass** (only if you commented out `"services"`): remove the `//` you added, then:

```bash
cd ../jobs && pnpm exec wrangler deploy --config wrangler.production.jsonc && cd ../..
```

Check the secret names on each Worker (values are never shown):

```bash
pnpm exec wrangler secret list --config apps/jobs/wrangler.production.jsonc
```

## 10. Smoke test

```bash
curl -sI https://hasaweb.site | head -5
```

```bash
curl -s https://probe.hasaweb.site/health
```

```bash
curl -sI https://www.hasaweb.site/about | grep -i location
```

Expect a 200 for the apex, a `site` health response, and a redirect to `https://hasaweb.site/about`. Open `https://hasaweb.site` in a browser and sign in with GitHub and with Google. With the owner-entry gate still closed you land on the welcome shell, which is correct for now.

## 11. Publish the example portfolio

The entry page shows the portfolio at `example.hasaweb.site`. Load the auth secret without it reaching your shell history:

```bash
read -rs BETTER_AUTH_SECRET && export BETTER_AUTH_SECRET APP_ORIGIN=https://hasaweb.site
```

```bash
pnpm example:publish --remote --config=apps/web/wrangler.production.jsonc
```

```bash
unset BETTER_AUTH_SECRET
```

Open `https://example.hasaweb.site`. This is also the first real publication, so it feeds the CPU check below.

## 12. Check CPU before opening sign-up

Phases 51B and 51C, which were meant to prove the app fits in 10 ms of CPU, have not run. This step is the minimum replacement. Free does not stop a Worker the first time it goes over; it stops one that goes over consistently, so the numbers below are what tells you whether owners will see failures.

**Dashboard**, Workers & Pages. For each of the three Workers open **Observability** (or Metrics) and look at the last hours:

- Invocation outcomes: any `exceededCpu` (shown as "Exceeded CPU" errors).
- CPU time: the p99 and max per invocation.

Then open the gate (step 13). The gate is global: while it is open, anyone who finds the site can sign up, which is an acceptable risk at beta traffic. Sign in with a fresh account, go through the setup guide, edit, upload a 5 MB image and a resume PDF, publish, publish again, and send yourself a contact message. Check the same graphs again.

If anything exceeds CPU:

- **jobs publication batches**: lower the batch. Add `"PUBLICATION_TASK_BATCH": "6"` (or lower) to the jobs `vars`, deploy jobs, publish again and recheck.
- **web (OpenNext) sign-in or pages**: this needs code work (roadmap Phase 51C, item G4). Close the gate again until it lands.
- **jobs owner API or cron**: note the route or schedule and treat it as a bug before launch.

If it cannot fit, the fix is Workers Paid ($5 a month), which raises the limit to 30 seconds with no other change.

## 13. Open owner sign-up

In `apps/web/wrangler.production.jsonc` add `"OWNER_ENTRY_ACTIVATION": "active"` to `vars`, then:

```bash
pnpm build && (cd apps/web && pnpm exec wrangler deploy --config wrangler.production.jsonc)
```

Closing it again is the same edit in reverse. Drafts and published portfolios are not affected either way.

## Shipping updates

1. Merge to `main` with CI green, then `git switch main && git pull`.
2. If the change adds a migration: export a backup (step 6), then apply migrations. Migrations must stay backward compatible, because the old Workers keep running until each deploy finishes.
3. `pnpm build`, then deploy in the order **jobs, site, web**, each with `pnpm exec wrangler deploy --config wrangler.production.jsonc` from its app folder.
4. Repeat the smoke test.

## Rolling back

- **A Worker**: `pnpm exec wrangler rollback --config wrangler.production.jsonc` from the app folder returns to the previous version. `wrangler deployments list --config ...` shows the history. Rollback restores code and config but not secrets.
- **The database**: D1 Time Travel restores to any minute in the last 7 days on Free. Find a bookmark with `pnpm exec wrangler d1 time-travel info DB --timestamp=<ISO time> --remote --config apps/web/wrangler.production.jsonc`, then `wrangler d1 time-travel restore` with that bookmark. A restore replaces everything written after that minute, including other owners' drafts, so export first. Undo a bad migration with a new forward migration when you can.
- **R2**: there is no versioning. Published versions are immutable and the app never overwrites them, so a code rollback is enough.

## Watching it

- Workers Observability for each Worker: errors, `exceededCpu`, CPU time.
- Account Home, Workers & Pages usage: requests against 100,000 a day.
- Queues dashboard: operations against 10,000 a day, and backlog.
- `pnpm ops d1-size --remote --config=apps/web/wrangler.production.jsonc`.
- `pnpm ops outbox --status=failed --remote --config=apps/web/wrangler.production.jsonc` for undelivered contact messages.
- Resend dashboard: daily sends against 100.

Set notifications under Account, Notifications for Workers usage and for Cloudflare incidents.

After launch, submit `hasaweb.site` to the [Public Suffix List](https://github.com/publicsuffix/list) so browsers treat each portfolio as its own site.
