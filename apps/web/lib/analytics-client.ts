import {
  browserCookie,
  collectTouch,
  FIRST_TOUCH_COOKIE,
  firstTouchSetOnce,
  isInternalId,
  PROVIDER_COOKIE,
  parseTouch,
  readCookie,
  serializeTouch,
  signInProvider,
} from "@hasaweb/analytics";

export const ANALYTICS_OPT_OUT_KEY = "hw_analytics_opt_out";

type Tracker = {
  capture(
    event: string,
    properties?: Record<string, string | number | boolean>,
  ): void;
  identify(id: string): void;
  setOnce(properties: Record<string, string>): void;
  reset(): void;
  captureException(error: unknown): void;
};

const ALLOWED = {
  signed_in: ["sign_in_provider"],
  setup_completed: [],
  setup_failed: [],
  portfolio_published: ["republish"],
  portfolio_unpublished: [],
  publication_failed: ["code"],
  unpublish_failed: ["code"],
  resume_uploaded: [],
  resume_upload_failed: [],
  resume_downloaded: [],
  resume_download_failed: [],
  account_entry_failed: [],
  feedback_submitted: ["message", "path"],
} as const;

export type AnalyticsEvent = keyof typeof ALLOWED;

let tracker: Tracker | null = null;
const queue: Array<(client: Tracker) => void> = [];

function enqueue(run: (client: Tracker) => void) {
  if (tracker) run(tracker);
  else if (queue.length < 20) queue.push(run);
}

export function bindAnalytics(next: Tracker) {
  tracker = next;
  const pending = queue.splice(0, queue.length);
  for (const run of pending) run(next);
}

export function clearAnalyticsQueue() {
  queue.length = 0;
}

export function analyticsOptOut(): boolean {
  try {
    return localStorage.getItem(ANALYTICS_OPT_OUT_KEY) === "1";
  } catch {
    return false;
  }
}

export function setAnalyticsOptOut(optOut: boolean) {
  try {
    if (optOut) localStorage.setItem(ANALYTICS_OPT_OUT_KEY, "1");
    else localStorage.removeItem(ANALYTICS_OPT_OUT_KEY);
  } catch {
    /* Private mode can block storage. The running page still stops capture. */
  }
}

function writeBrowserCookie(cookie: string) {
  // The OAuth callback has to read these on the next request. The Cookie
  // Store API is not in every browser this app supports.
  // biome-ignore lint/suspicious/noDocumentCookie: first-touch and provider cookies are read by the auth hook
  document.cookie = cookie;
}

export function rememberFirstTouch() {
  if (readCookie(document.cookie, FIRST_TOUCH_COOKIE)) return;
  const touch = collectTouch(new URL(location.href), document.referrer);
  writeBrowserCookie(
    browserCookie(
      FIRST_TOUCH_COOKIE,
      serializeTouch(touch),
      location.protocol === "https:",
      60 * 60 * 24 * 365,
    ),
  );
}

export function rememberProvider(provider: "github" | "google") {
  writeBrowserCookie(
    browserCookie(
      PROVIDER_COOKIE,
      provider,
      location.protocol === "https:",
      60 * 30,
    ),
  );
}

function cleanProperties(
  event: AnalyticsEvent,
  properties: Record<string, string | number | boolean | undefined>,
): Record<string, string | number | boolean> | null {
  const clean: Record<string, string | number | boolean> = {};
  for (const key of ALLOWED[event]) {
    const value = properties[key];
    if (typeof value === "string" && key === "message") {
      let message = "";
      for (const char of value) {
        if (char.charCodeAt(0) >= 32) message += char;
      }
      message = message.trim().slice(0, 1000);
      if (message) clean.message = message;
    } else if (
      typeof value === "string" &&
      key === "path" &&
      value.startsWith("/") &&
      value.length <= 200 &&
      !value.includes("?") &&
      !value.includes("#")
    ) {
      clean.path = value;
    } else if (
      typeof value === "string" &&
      key === "code" &&
      /^[a-z0-9_]{1,40}$/.test(value)
    ) {
      clean.code = value;
    } else if (typeof value === "boolean" && key === "republish") {
      clean.republish = value;
    } else if (
      (value === "github" || value === "google") &&
      key === "sign_in_provider"
    ) {
      clean.sign_in_provider = value;
    }
  }
  if (event === "feedback_submitted" && typeof clean.message !== "string")
    return null;
  return clean;
}

export function track(
  event: AnalyticsEvent,
  properties: Record<string, string | number | boolean | undefined> = {},
) {
  const clean = cleanProperties(event, properties);
  if (!clean) return;
  enqueue((client) => client.capture(event, clean));
}

export function recordOwnerSession(userId: string, kind: "setup" | "editor") {
  if (!isInternalId(userId)) return;
  enqueue((client) => {
    client.identify(userId);
    client.setOnce(
      firstTouchSetOnce(
        parseTouch(readCookie(document.cookie, FIRST_TOUCH_COOKIE)),
      ),
    );
    if (kind !== "editor") return;
    if (sessionStorage.getItem("hw_auth") === userId) return;
    sessionStorage.setItem("hw_auth", userId);
    const provider = signInProvider(
      readCookie(document.cookie, PROVIDER_COOKIE),
    );
    client.capture("signed_in", provider ? { sign_in_provider: provider } : {});
  });
}

export function captureRouteError(error: unknown) {
  enqueue((client) => client.captureException(error));
}

export function resetAnalytics() {
  tracker?.reset();
  try {
    sessionStorage.removeItem("hw_auth");
  } catch {
    /* Sign-out still leaves for the sign-in page. */
  }
}
