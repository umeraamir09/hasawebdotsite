import { unavailableResponse } from "@hasaweb/render/response-policy";
import { isAddressName } from "@hasaweb/schema/address-name";

const PRODUCTION_ORIGIN = "https://hasaweb.site";

// The claim link is an open redirect if this accepts an arbitrary origin.
// Production uses the apex. Local development uses loopback.
export function claimAppOrigin(value: string | undefined): string {
  if (!value) return PRODUCTION_ORIGIN;
  try {
    const url = new URL(value);
    if (url.origin !== value) return PRODUCTION_ORIGIN;
    if (url.origin === PRODUCTION_ORIGIN) return url.origin;
    const loopback =
      url.protocol === "http:" &&
      (url.hostname === "127.0.0.1" || url.hostname === "localhost");
    return loopback ? url.origin : PRODUCTION_ORIGIN;
  } catch {
    return PRODUCTION_ORIGIN;
  }
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

// Pixel-town colors and the stepped corner from components/pixel/pixel.css.
// The site worker imports no React and does not load that stylesheet, so the
// page carries the few rules it needs.
const PAGE_STYLE = `
:root { color-scheme: light; }
* { box-sizing: border-box; }
html, body { margin: 0; min-height: 100%; }
body {
  min-height: 100svh;
  background: #fff;
  color: #151515;
  font-family: ui-sans-serif, system-ui, sans-serif;
  font-size: 16px;
  line-height: 1.5;
  letter-spacing: -0.01em;
}
.page {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  min-height: 100svh;
}
.panel {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 48px 24px;
}
.copy {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 20px;
  width: 100%;
  max-width: 420px;
  text-align: center;
}
.logo {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  color: inherit;
  font-size: 19px;
  font-weight: 600;
  letter-spacing: -0.03em;
  text-decoration: none;
}
.logo img { width: 30px; height: auto; image-rendering: pixelated; }
.address {
  margin: 0;
  max-width: 100%;
  padding: 10px 14px;
  background: #f4f4f0;
  color: #6f6f6f;
  font-family: ui-monospace, "SFMono-Regular", monospace;
  font-size: 16px;
  font-weight: 500;
  line-height: 1.3;
  letter-spacing: 0;
  clip-path: polygon(0 4px, 2px 4px, 2px 2px, 4px 2px, 4px 0, calc(100% - 4px) 0, calc(100% - 4px) 2px, calc(100% - 2px) 2px, calc(100% - 2px) 4px, 100% 4px, 100% calc(100% - 4px), calc(100% - 2px) calc(100% - 4px), calc(100% - 2px) calc(100% - 2px), calc(100% - 4px) calc(100% - 2px), calc(100% - 4px) 100%, 4px 100%, 4px calc(100% - 2px), 2px calc(100% - 2px), 2px calc(100% - 4px), 0 calc(100% - 4px));
}
.address .label { color: #7a4dff; overflow-wrap: anywhere; }
.address .suffix { white-space: nowrap; }
h1 {
  margin: 0;
  text-wrap: balance;
  font-size: 40px;
  font-weight: 700;
  letter-spacing: -0.04em;
  line-height: 1.05;
}
.lead { margin: -8px 0 0; color: #6f6f6f; }
.cta {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  width: 100%;
  height: 48px;
  padding: 0 18px;
  background: #151515;
  color: #fff;
  font: 600 15px/1 ui-sans-serif, system-ui, sans-serif;
  letter-spacing: -0.01em;
  text-decoration: none;
  clip-path: polygon(0 4px, 2px 4px, 2px 2px, 4px 2px, 4px 0, calc(100% - 4px) 0, calc(100% - 4px) 2px, calc(100% - 2px) 2px, calc(100% - 2px) 4px, 100% 4px, 100% calc(100% - 4px), calc(100% - 2px) calc(100% - 4px), calc(100% - 2px) calc(100% - 2px), calc(100% - 4px) calc(100% - 2px), calc(100% - 4px) 100%, 4px 100%, 4px calc(100% - 2px), 2px calc(100% - 2px), 2px calc(100% - 4px), 0 calc(100% - 4px));
}
.cta svg { width: 18px; height: 18px; fill: currentColor; }
.note { margin: 0; color: #6f6f6f; font-size: 14px; }
a:focus-visible { outline: 3px solid #7a4dff; outline-offset: 3px; }
.scene {
  display: grid;
  place-items: center;
  background: #c4f25c;
}
.scene img {
  width: min(220px, 46vw);
  height: auto;
  image-rendering: pixelated;
}
@media (hover: hover) {
  .cta:hover { background: #c4f25c; color: #151515; }
}
@media (max-width: 860px) {
  .page { grid-template-columns: minmax(0, 1fr); grid-template-rows: 200px 1fr; }
  .scene { order: -1; height: 200px; }
  .scene img { width: 120px; }
  .panel { align-items: flex-start; justify-content: flex-start; padding: 32px 20px 48px; }
  h1 { font-size: 32px; }
}
@media (prefers-reduced-motion: reduce) {
  .cta { transition: none; }
}
`;

function unclaimedAddressHtml(name: string, origin: string): string {
  const safeName = escapeHtml(name);
  const safeOrigin = escapeHtml(origin);
  const host = `${safeName}.hasaweb.site`;
  const title = `${host} isn't taken yet`;
  const description = `${host} isn't taken yet, but it could be yours.`;
  const start = `${safeOrigin}/sign-in?address=${encodeURIComponent(name)}`;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<meta name="description" content="${description}">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${description}">
<meta property="og:image" content="${safeOrigin}/landing/town/s_house.webp">
<meta property="og:image:alt" content="A pixel house">
<meta name="twitter:card" content="summary">
<meta name="twitter:title" content="${title}">
<meta name="twitter:description" content="${description}">
<title>${title}</title>
<style>${PAGE_STYLE}</style>
</head>
<body>
<main class="page" id="unclaimed-address" data-unclaimed-address="${safeName}">
  <section class="panel">
    <div class="copy">
      <a class="logo" href="${safeOrigin}/">
        <img src="${safeOrigin}/landing/town/s_house.webp" alt="" width="286" height="295">
        hasaweb.site
      </a>
      <p class="address"><span class="label">${safeName}</span><wbr><span class="suffix">.hasaweb.site</span></p>
      <h1>This address isn't taken yet</h1>
      <p class="lead">It could be yours.</p>
      <a class="cta" id="claim-address" data-cta="claim-address" data-address="${safeName}" href="${start}">Get started
        <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3 9h11V7h2v2h1v2h-1v2h-2v-2H3zM12 5h2v2h-2zM12 13h2v2h-2z"/></svg>
      </a>
      <p class="note">Sign in, then confirm it on the address step.</p>
    </div>
  </section>
  <aside class="scene" aria-hidden="true">
    <img src="${safeOrigin}/landing/town/s_house.webp" alt="" width="286" height="295">
  </aside>
</main>
</body>
</html>`;
}

/** 404 for a valid address nobody holds. `name` is already an address label. */
export function unclaimedAddressResponse(
  request: Request,
  name: string,
  configuredOrigin: string | undefined,
): Response {
  if (!isAddressName(name)) return unavailableResponse();
  const origin = claimAppOrigin(configuredOrigin);
  const headers = new Headers({
    "Content-Type": "text/html; charset=utf-8",
    "Cache-Control": "no-store",
    "CDN-Cache-Control": "no-store",
    "X-Robots-Tag": "noindex, nofollow",
    "Content-Security-Policy": `default-src 'none'; script-src 'none'; style-src 'unsafe-inline'; img-src ${origin}; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`,
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
  });
  return new Response(
    request.method === "HEAD" ? null : unclaimedAddressHtml(name, origin),
    { status: 404, headers },
  );
}
