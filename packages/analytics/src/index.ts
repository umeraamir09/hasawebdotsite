export const DEFAULT_POSTHOG_HOST = "https://eu.i.posthog.com";
export const INGEST_PREFIX = "/ingest";
export const FIRST_TOUCH_COOKIE = "hw_ft";
export const PROVIDER_COOKIE = "hw_sp";

export type AnalyticsEnv = {
  POSTHOG_KEY?: string | undefined;
  POSTHOG_HOST?: string | undefined;
};

export type AnalyticsValue =
  | string
  | number
  | boolean
  | null
  | AnalyticsValue[]
  | { [key: string]: AnalyticsValue };

export type FirstTouch = {
  utmSource: string | null;
  utmMedium: string | null;
  utmCampaign: string | null;
  referringDomain: string | null;
  referrer: string | null;
};

export type PostHogHosts = { api: string; assets: string; ui: string };

const CAMPAIGN = /^[\w .+~-]{1,80}$/;
const HOSTNAME = /^[a-z0-9.-]{1,120}$/;

export function analyticsKey(env: AnalyticsEnv): string | null {
  const key = env.POSTHOG_KEY?.trim();
  return key ? key : null;
}

export function posthogHosts(apiHost: string | undefined): PostHogHosts {
  const fallback = {
    api: DEFAULT_POSTHOG_HOST,
    assets: "https://eu-assets.i.posthog.com",
    ui: "https://eu.posthog.com",
  };
  const raw = (apiHost?.trim() || DEFAULT_POSTHOG_HOST).replace(/\/$/, "");
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return fallback;
  }
  if (url.protocol !== "https:") return fallback;
  if (url.hostname.startsWith("us.")) {
    return {
      api: url.origin,
      assets: "https://us-assets.i.posthog.com",
      ui: "https://us.posthog.com",
    };
  }
  if (url.hostname.startsWith("eu.")) {
    return { api: url.origin, assets: fallback.assets, ui: fallback.ui };
  }
  return fallback;
}

export function clientAddress(header: string | null): string | null {
  if (!header) return null;
  const value = header.trim();
  if (value.length === 0 || value.length > 45) return null;
  if (/^(?:\d{1,3}\.){3}\d{1,3}$/.test(value)) return value;
  if (/^[0-9a-f:]+$/i.test(value) && value.includes(":")) return value;
  return null;
}

function campaignValue(value: string | null): string | null {
  if (!value) return null;
  const cleaned = value.trim();
  if (!CAMPAIGN.test(cleaned) || cleaned.includes("@")) return null;
  return cleaned;
}

function externalReferrer(referrer: string): {
  domain: string;
  referrer: string;
} | null {
  let url: URL;
  try {
    url = new URL(referrer);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  const host = url.hostname.toLowerCase();
  if (
    !HOSTNAME.test(host) ||
    host === "localhost" ||
    host === "127.0.0.1" ||
    host === "hasaweb.site" ||
    host.endsWith(".hasaweb.site")
  )
    return null;
  const path = `${url.origin}${url.pathname}`.slice(0, 180);
  return { domain: host, referrer: path };
}

export function collectTouch(page: URL, referrer: string): FirstTouch {
  const source = externalReferrer(referrer);
  return {
    utmSource: campaignValue(page.searchParams.get("utm_source")),
    utmMedium: campaignValue(page.searchParams.get("utm_medium")),
    utmCampaign: campaignValue(page.searchParams.get("utm_campaign")),
    referringDomain: source?.domain ?? null,
    referrer: source?.referrer ?? null,
  };
}

export function serializeTouch(touch: FirstTouch): string {
  const params = new URLSearchParams();
  params.set("v", "1");
  if (touch.utmSource) params.set("s", touch.utmSource);
  if (touch.utmMedium) params.set("m", touch.utmMedium);
  if (touch.utmCampaign) params.set("c", touch.utmCampaign);
  if (touch.referringDomain) params.set("d", touch.referringDomain);
  if (touch.referrer) params.set("r", touch.referrer);
  return params.toString();
}

export function parseTouch(serialized: string | null): FirstTouch | null {
  if (!serialized) return null;
  const params = new URLSearchParams(serialized);
  if (params.get("v") !== "1") return null;
  const referrer = externalReferrer(params.get("r") ?? "");
  const domain = campaignValue(params.get("d"));
  return {
    utmSource: campaignValue(params.get("s")),
    utmMedium: campaignValue(params.get("m")),
    utmCampaign: campaignValue(params.get("c")),
    referringDomain:
      domain && HOSTNAME.test(domain) && domain === domain.toLowerCase()
        ? domain
        : (referrer?.domain ?? null),
    referrer: referrer?.referrer ?? null,
  };
}

export function readCookie(
  header: string | null | undefined,
  name: string,
): string | null {
  if (!header) return null;
  for (const part of header.split(";")) {
    const trimmed = part.trim();
    const eq = trimmed.indexOf("=");
    if (eq === -1 || trimmed.slice(0, eq) !== name) continue;
    const raw = trimmed.slice(eq + 1);
    try {
      return decodeURIComponent(raw);
    } catch {
      return raw;
    }
  }
  return null;
}

export function browserCookie(
  name: string,
  value: string,
  secure: boolean,
  maxAge: number,
): string {
  const parts = [
    `${name}=${encodeURIComponent(value)}`,
    "Path=/",
    `Max-Age=${maxAge}`,
    "SameSite=Lax",
  ];
  if (secure) parts.push("Secure");
  return parts.join("; ");
}

export function isInternalId(id: string): boolean {
  return /^[A-Za-z0-9_-]{1,128}$/.test(id);
}

export function scrubText(value: string, max = 300): string {
  return value
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[email]")
    .replace(/\b(?:\d{1,3}\.){3}\d{1,3}\b/g, "[ip]")
    .slice(0, max);
}

export function trackingAllowed(input: {
  doNotTrack: string | null;
  optOut: boolean;
}): boolean {
  if (input.optOut) return false;
  const dnt = input.doNotTrack?.trim().toLowerCase();
  return dnt !== "1" && dnt !== "yes";
}

function touchProperties(touch: FirstTouch | null): Record<string, string> {
  if (!touch) return {};
  const properties: Record<string, string> = {};
  if (touch.utmSource) properties.first_touch_utm_source = touch.utmSource;
  if (touch.utmMedium) properties.first_touch_utm_medium = touch.utmMedium;
  if (touch.utmCampaign)
    properties.first_touch_utm_campaign = touch.utmCampaign;
  if (touch.referringDomain)
    properties.first_touch_referring_domain = touch.referringDomain;
  if (touch.referrer) properties.first_touch_referrer = touch.referrer;
  return properties;
}

export function firstTouchSetOnce(
  touch: FirstTouch | null,
): Record<string, string> {
  const once: Record<string, string> = {};
  if (!touch) return once;
  if (touch.utmSource) once.$initial_utm_source = touch.utmSource;
  if (touch.utmMedium) once.$initial_utm_medium = touch.utmMedium;
  if (touch.utmCampaign) once.$initial_utm_campaign = touch.utmCampaign;
  if (touch.referringDomain)
    once.$initial_referring_domain = touch.referringDomain;
  if (touch.referrer) once.$initial_referrer = touch.referrer;
  return once;
}

export function signInProvider(
  value: string | null,
): "github" | "google" | null {
  return value === "github" || value === "google" ? value : null;
}

type CaptureBody = {
  api_key: string;
  event: string;
  distinct_id: string;
  properties: { [key: string]: AnalyticsValue };
  timestamp: string;
};

async function postCapture(
  env: AnalyticsEnv,
  body: CaptureBody,
  forwardedFor: string | null,
): Promise<void> {
  const key = analyticsKey(env);
  if (!key) return;
  const hosts = posthogHosts(env.POSTHOG_HOST);
  const headers = new Headers({ "Content-Type": "application/json" });
  if (forwardedFor) headers.set("X-Forwarded-For", forwardedFor);
  await fetch(`${hosts.api}/capture/`, {
    method: "POST",
    headers,
    body: JSON.stringify({ ...body, api_key: key }),
    signal: AbortSignal.timeout(2000),
  });
}

export async function captureServerEvent(
  env: AnalyticsEnv,
  event: {
    event: string;
    distinctId: string;
    properties?: { [key: string]: AnalyticsValue } | undefined;
  },
  forwardedFor?: string | null,
): Promise<void> {
  if (!analyticsKey(env) || !isInternalId(event.distinctId)) return;
  try {
    await postCapture(
      env,
      {
        api_key: "",
        event: event.event,
        distinct_id: event.distinctId,
        properties: event.properties ?? {},
        timestamp: new Date().toISOString(),
      },
      forwardedFor ?? null,
    );
  } catch {
    /* Analytics never changes the caller's result. */
  }
}

export async function captureSignUp(
  env: AnalyticsEnv,
  userId: string,
  request: Request | null | undefined,
): Promise<void> {
  if (!analyticsKey(env) || !isInternalId(userId)) return;
  const header = request?.headers.get("cookie") ?? null;
  const touch = parseTouch(readCookie(header, FIRST_TOUCH_COOKIE));
  const provider = signInProvider(readCookie(header, PROVIDER_COOKIE));
  const properties: { [key: string]: AnalyticsValue } = {
    $process_person_profile: true,
    ...touchProperties(touch),
  };
  const once = firstTouchSetOnce(touch);
  if (Object.keys(once).length) properties.$set_once = once;
  if (provider) properties.sign_in_provider = provider;
  await captureServerEvent(
    env,
    { event: "signed_up", distinctId: userId, properties },
    clientAddress(request?.headers.get("CF-Connecting-IP") ?? null),
  );
}

type Frame = {
  platform: "custom";
  lang: "javascript";
  function: string;
  filename: string;
  lineno: number;
  colno: number;
  in_app: boolean;
};

const FRAME =
  /^\s*at (?:async )?(?:(.+?) )?\(?((?:https?:\/\/|[A-Za-z]:\\|\/)?[^()\s]+?):(\d+):(\d+)\)?$/;

export function exceptionFrames(stack: string | undefined): Frame[] {
  if (!stack) return [];
  const frames: Frame[] = [];
  for (const line of stack.split("\n")) {
    const match = FRAME.exec(line);
    if (!match) continue;
    const filename = match[2] ?? "";
    frames.push({
      platform: "custom",
      lang: "javascript",
      function: (match[1] ?? "?").slice(0, 120),
      filename: filename.slice(0, 200),
      lineno: Number(match[3]),
      colno: Number(match[4]),
      in_app: !filename.includes("node_modules"),
    });
    if (frames.length >= 8) break;
  }
  return frames.reverse();
}

export async function captureServerException(
  env: AnalyticsEnv,
  error: unknown,
  context: { worker: "web" | "site" | "jobs"; handler: string },
): Promise<void> {
  const name = error instanceof Error ? error.name : "Error";
  const message =
    error instanceof Error
      ? scrubText(error.message)
      : scrubText(typeof error === "string" ? error : "unknown");
  const stack = error instanceof Error ? error.stack : undefined;
  await captureServerEvent(env, {
    event: "$exception",
    distinctId: `worker-${context.worker}`,
    properties: {
      $process_person_profile: false,
      $exception_level: "error",
      worker: context.worker,
      handler: context.handler.slice(0, 80),
      $exception_list: [
        {
          type: scrubText(name, 80),
          value: message,
          mechanism: { handled: true, synthetic: false },
          stacktrace: { type: "raw", frames: exceptionFrames(stack) },
        },
      ],
    },
  });
}

const REQUEST_HEADERS = new Set(["content-type", "accept", "user-agent"]);

export function upstreamIngestUrl(
  requestUrl: string,
  apiHost: string | undefined,
): string | null {
  const url = new URL(requestUrl);
  if (
    url.pathname !== INGEST_PREFIX &&
    !url.pathname.startsWith(`${INGEST_PREFIX}/`)
  )
    return null;
  const rest = url.pathname.slice(INGEST_PREFIX.length) || "/";
  const hosts = posthogHosts(apiHost);
  const asset =
    rest === "/static" ||
    rest.startsWith("/static/") ||
    rest === "/array" ||
    rest.startsWith("/array/");
  return `${asset ? hosts.assets : hosts.api}${rest}${url.search}`;
}

export async function proxyPostHog(
  request: Request,
  env: AnalyticsEnv,
): Promise<Response | null> {
  const upstream = upstreamIngestUrl(request.url, env.POSTHOG_HOST);
  if (!upstream) return null;
  if (!analyticsKey(env)) return new Response(null, { status: 204 });
  if (!["GET", "POST", "HEAD", "OPTIONS"].includes(request.method))
    return new Response(null, { status: 405 });
  const headers = new Headers();
  for (const name of REQUEST_HEADERS) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }
  const address = clientAddress(request.headers.get("CF-Connecting-IP"));
  if (address) headers.set("X-Forwarded-For", address);
  const init: RequestInit & { duplex?: "half" } = {
    method: request.method,
    headers,
    redirect: "manual",
  };
  if (request.method !== "GET" && request.method !== "HEAD") {
    init.body = request.body;
    init.duplex = "half";
  }
  const response = await fetch(upstream, init);
  const forwarded = new Headers();
  for (const name of ["content-type", "cache-control"]) {
    const value = response.headers.get(name);
    if (value) forwarded.set(name, value);
  }
  return new Response(response.body, {
    status: response.status,
    headers: forwarded,
  });
}

export function publicAnalyticsConfig(
  env: AnalyticsEnv,
):
  | { enabled: false }
  | { enabled: true; key: string; apiHost: string; uiHost: string } {
  const key = analyticsKey(env);
  if (!key) return { enabled: false };
  return {
    enabled: true,
    key,
    apiHost: INGEST_PREFIX,
    uiHost: posthogHosts(env.POSTHOG_HOST).ui,
  };
}

const SENSITIVE_QUERY = /token|code|secret|email|state|password|key/i;

export function sanitizeAnalyticsUrl(value: string): string {
  try {
    const url = new URL(value, "https://hasaweb.site");
    url.hash = "";
    for (const name of [...url.searchParams.keys()]) {
      if (SENSITIVE_QUERY.test(name) && !name.startsWith("utm_"))
        url.searchParams.delete(name);
    }
    const relative = value.startsWith("/");
    if (relative) return `${url.pathname}${url.search}`;
    return url.toString();
  } catch {
    return value.slice(0, 300);
  }
}
