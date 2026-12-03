import { withAppearanceTransition } from "./appearance-motion";
import {
  CONTACT_SOURCE_PATH,
  type ContactField,
  checkContactFields,
  FIELD_MESSAGES,
  type FieldErrors,
  TURNSTILE_SCRIPT,
} from "./contact";
import {
  contributionLabel,
  GRAPH_LEGEND_LEVELS,
  GRAPH_SOURCE_PATH,
  graphLayout,
  graphUpdated,
  validGraphDays,
} from "./graph";
export type VisitorMode = "light" | "dark";
// Where the visitor's explicit light/dark choice lives. Public pages use
// per-origin storage, so the choice follows the visitor across that
// portfolio's pages. The preview passes an in-memory store instead.
export type ModeStore = {
  read(): VisitorMode | undefined;
  write(mode: VisitorMode): void;
};
export const COLOR_MODE_KEY = "hasaweb-color-mode";

export function storedModeStore(view: Window | null | undefined): ModeStore {
  return {
    read() {
      try {
        const stored = view?.localStorage.getItem(COLOR_MODE_KEY);
        if (stored === "light" || stored === "dark") return stored;
      } catch {}
      return undefined;
    },
    write(mode) {
      try {
        view?.localStorage.setItem(COLOR_MODE_KEY, mode);
      } catch {}
    },
  };
}

// Runs synchronously from the render-blocking platform script in <head>,
// before the body is parsed, so a stored choice is present at first paint.
export function applyStoredMode(document: Document): void {
  if (modeLocked(document)) return;
  const stored = storedModeStore(document.defaultView).read();
  if (stored) document.documentElement.dataset.colorMode = stored;
}

// The owner turned the visitor's light/dark button off: their saved mode is
// the only one.
function modeLocked(document: Document): boolean {
  return document.documentElement.dataset.modeToggle === "off";
}

// The owner's saved initial mode is a server-rendered attribute. System, or
// no attribute, follows the visitor's preference.
function initialMode(
  document: Document,
  system: MediaQueryList | undefined,
): VisitorMode {
  const initial = document.documentElement.dataset.initialMode;
  if (initial === "light" || initial === "dark") return initial;
  return system?.matches ? "dark" : "light";
}

export function installSite(
  root: Pick<ParentNode, "querySelectorAll">,
  options: { store?: ModeStore } = {},
): () => void {
  const cleanups: (() => void)[] = [];
  for (const button of root.querySelectorAll<HTMLButtonElement>(
    "[data-theme-toggle]",
  )) {
    const document = button.ownerDocument;
    const view = document.defaultView;
    const system = view?.matchMedia("(prefers-color-scheme: dark)");
    const store = options.store ?? storedModeStore(view);
    let explicit = store.read();
    const sync = (animate = false) => {
      const mode =
        (modeLocked(document) ? undefined : explicit) ??
        initialMode(document, system);
      if (animate)
        withAppearanceTransition(document.documentElement, () => {
          document.documentElement.dataset.colorMode = mode;
        });
      else document.documentElement.dataset.colorMode = mode;
      const dark = mode === "dark";
      button.setAttribute("aria-label", dark ? "Light mode" : "Dark mode");
    };
    const toggle = () => {
      if (modeLocked(document)) return;
      explicit =
        document.documentElement.dataset.colorMode === "dark"
          ? "light"
          : "dark";
      store.write(explicit);
      sync(true);
    };
    const onSystem = () => sync(true);
    button.addEventListener("click", toggle);
    system?.addEventListener("change", onSystem);
    cleanups.push(() => {
      button.removeEventListener("click", toggle);
      system?.removeEventListener("change", onSystem);
    });
    sync();
  }
  for (const button of root.querySelectorAll<HTMLButtonElement>(
    "[data-menu-toggle]",
  ))
    cleanups.push(installMenu(button));
  for (const frame of root.querySelectorAll<HTMLElement>(".pf-avatar-frame"))
    cleanups.push(installAvatar(frame));
  for (const line of root.querySelectorAll<HTMLElement>(".pf-roles"))
    cleanups.push(installRoleLine(line));
  for (const clock of root.querySelectorAll<HTMLElement>("[data-clock]"))
    cleanups.push(installClock(clock));
  for (const graph of root.querySelectorAll<HTMLElement>(
    "[data-github-graph][data-graph-source]",
  ))
    cleanups.push(installGraph(graph));
  for (const form of root.querySelectorAll<HTMLFormElement>(
    "form[data-contact-form]",
  ))
    cleanups.push(installContact(form));
  for (const image of root.querySelectorAll<HTMLImageElement>(
    ".pf-image img",
  )) {
    const slot = image.closest<HTMLElement>(".pf-image");
    const settle = () => {
      const success = image.complete && image.naturalWidth > 0;
      if (slot) {
        slot.dataset.assetState = success ? "ready" : "unavailable";
        const status = slot.querySelector(".pf-image-status");
        if (status) status.textContent = success ? "" : "Image unavailable";
      }
    };
    image.addEventListener("load", settle);
    image.addEventListener("error", settle);
    cleanups.push(() => {
      image.removeEventListener("load", settle);
      image.removeEventListener("error", settle);
    });
    if (image.complete) settle();
    else if (slot) {
      slot.dataset.assetState = "loading";
      const status = slot.querySelector(".pf-image-status");
      if (status) status.textContent = "Image loading";
    }
  }
  return () => {
    for (const cleanup of cleanups) cleanup();
  };
}

// The phone header's menu. The button only shows at phone widths; it opens
// the nav as a panel and closes it again on Escape or when a link is chosen.
function installMenu(button: HTMLButtonElement): () => void {
  const header = button.closest<HTMLElement>(".pf-header");
  const nav = header?.querySelector<HTMLElement>(".pf-nav");
  if (!header || !nav) return () => {};
  const document = button.ownerDocument;
  const set = (open: boolean) => {
    header.dataset.menuOpen = String(open);
    button.setAttribute("aria-expanded", String(open));
    button.setAttribute("aria-label", open ? "Close menu" : "Menu");
  };
  const toggle = () => set(header.dataset.menuOpen !== "true");
  const chosen = (event: Event) => {
    if ((event.target as Element | null)?.closest("a")) set(false);
  };
  const closeOnEscape = (event: KeyboardEvent) => {
    if (event.key !== "Escape" || header.dataset.menuOpen !== "true") return;
    set(false);
    button.focus();
  };
  button.addEventListener("click", toggle);
  nav.addEventListener("click", chosen);
  document.addEventListener("keydown", closeOnEscape);
  set(header.dataset.menuOpen === "true");
  return () => {
    button.removeEventListener("click", toggle);
    nav.removeEventListener("click", chosen);
    document.removeEventListener("keydown", closeOnEscape);
  };
}

export const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";
// The source wipe lasts 620 ms. The guard releases shortly after it even if
// no animationend arrives, as in the faithful source component.
const ERASE_GUARD_MS = 660;

// Face Reveal for one avatar. Every page load starts from the server markup:
// the original avatar. State lives in the frame's data attributes, so a
// preview content update that keeps the same elements keeps the visitor's
// current state. Decorations have no pause control; reduced motion shows
// their stills through CSS.
function installAvatar(frame: HTMLElement): () => void {
  const view = frame.ownerDocument.defaultView;
  const reduced = view?.matchMedia(REDUCED_MOTION_QUERY);
  const reveal = frame.querySelector<HTMLButtonElement>(
    ":scope > button[data-face-reveal]",
  );
  let guard: ReturnType<typeof setTimeout> | undefined;
  const settle = () => {
    if (guard !== undefined) clearTimeout(guard);
    guard = undefined;
    if (reveal) reveal.dataset.erasing = "false";
  };
  const showPortrait = (photo: boolean) => {
    if (!reveal) return;
    reveal.dataset.photo = String(photo);
    reveal.setAttribute("aria-label", photo ? "Show avatar" : "Reveal face");
  };
  const toggle = () => {
    if (!reveal || reveal.dataset.erasing === "true") return;
    showPortrait(reveal.dataset.photo !== "true");
    // Reduced motion switches the images immediately, without the wipe.
    if (reduced?.matches) return;
    reveal.dataset.erasing = "true";
    guard = setTimeout(settle, ERASE_GUARD_MS);
  };
  const erased = (event: AnimationEvent) => {
    if (event.animationName === "portrait-erase") settle();
  };
  const motionChanged = () => {
    if (reduced?.matches) settle();
  };
  // A page restored from the back/forward cache is a new visit: start again
  // from the original avatar.
  const restored = (event: PageTransitionEvent) => {
    if (!event.persisted) return;
    settle();
    showPortrait(false);
  };
  reveal?.addEventListener("click", toggle);
  reveal?.addEventListener("animationend", erased);
  reduced?.addEventListener("change", motionChanged);
  view?.addEventListener("pageshow", restored);
  // A preview update can reinstall mid-wipe; release that wipe as usual.
  if (reveal?.dataset.erasing === "true")
    guard = setTimeout(settle, ERASE_GUARD_MS);
  return () => {
    if (guard !== undefined) clearTimeout(guard);
    reveal?.removeEventListener("click", toggle);
    reveal?.removeEventListener("animationend", erased);
    reduced?.removeEventListener("change", motionChanged);
    view?.removeEventListener("pageshow", restored);
  };
}

// Role line timing (Figma 512:792): 100 ms per letter typed, a 4.6 s hold,
// 50 ms per letter erased, then a short gap before the next role.
export const ROLE_TYPE_MS = 100;
export const ROLE_HOLD_MS = 4600;
export const ROLE_ERASE_MS = 50;
export const ROLE_GAP_MS = 400;

// Types each role into the empty typed span and erases it, in turn. The role
// spans stay in the page for screen readers. One role, reduced motion or no
// script leaves the first role still, through CSS. There is no pause control.
function installRoleLine(line: HTMLElement): () => void {
  const typed = line.querySelector<HTMLElement>(":scope > .pf-role-typed");
  const roles = [
    ...line.querySelectorAll<HTMLElement>(":scope > .pf-role"),
  ].map((role) => Array.from(role.textContent ?? ""));
  if (!typed || roles.length < 2) return () => {};
  const reduced =
    line.ownerDocument.defaultView?.matchMedia(REDUCED_MOTION_QUERY);
  let timer: ReturnType<typeof setTimeout> | undefined;
  let role = 0;
  let shown = 0;
  let erasing = false;
  const show = () => {
    typed.textContent = (roles[role] ?? []).slice(0, shown).join("");
  };
  const step = () => {
    const letters = roles[role]?.length ?? 0;
    if (!erasing && shown < letters) {
      shown++;
      show();
      timer = setTimeout(step, ROLE_TYPE_MS);
    } else if (!erasing) {
      erasing = true;
      timer = setTimeout(step, ROLE_HOLD_MS);
    } else if (shown > 0) {
      shown--;
      show();
      timer = setTimeout(step, ROLE_ERASE_MS);
    } else {
      erasing = false;
      role = (role + 1) % roles.length;
      timer = setTimeout(step, ROLE_GAP_MS);
    }
  };
  const stop = () => {
    if (timer !== undefined) clearTimeout(timer);
    timer = undefined;
    delete line.dataset.typing;
    typed.textContent = "";
  };
  // Starts on the first role, fully typed, so the line is never blank on load.
  const start = () => {
    stop();
    if (reduced?.matches) return;
    role = 0;
    shown = roles[0]?.length ?? 0;
    erasing = false;
    show();
    line.dataset.typing = "";
    step();
  };
  reduced?.addEventListener("change", start);
  start();
  return () => {
    reduced?.removeEventListener("change", start);
    stop();
  };
}

// The local clock (Figma 512:843). Each changed character rolls up; reduced
// motion swaps it in place. The time comes from the visitor's own clock and
// Intl, so the page makes no request. A zone this browser does not know
// leaves the clock hidden.
function installClock(clock: HTMLElement): () => void {
  const time = clock.querySelector<HTMLElement>(":scope > .pf-clock-time");
  if (!time) return () => {};
  const document = clock.ownerDocument;
  const reduced = document.defaultView?.matchMedia(REDUCED_MOTION_QUERY);
  const options: Intl.DateTimeFormatOptions = {
    timeZone: clock.dataset.timeZone,
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    ...("zone" in clock.dataset ? { timeZoneName: "short" } : {}),
  };
  let visible: Intl.DateTimeFormat;
  let spoken: Intl.DateTimeFormat;
  try {
    visible = new Intl.DateTimeFormat("en-US", {
      ...options,
      second: "2-digit",
    });
    spoken = new Intl.DateTimeFormat("en-US", options);
  } catch {
    return () => {};
  }
  const label = document.createElement("span");
  label.className = "pf-sr";
  const digits = document.createElement("span");
  digits.className = "pf-clock-digits";
  digits.setAttribute("aria-hidden", "true");
  time.replaceChildren(label, digits);
  let shown: string[] = [];
  let timer: ReturnType<typeof setTimeout> | undefined;
  const character = (value: string) => {
    const span = document.createElement("span");
    span.textContent = value;
    return span;
  };
  const settle = (slot: HTMLElement) => {
    const next = slot.lastElementChild;
    if (next) slot.replaceChildren(next);
    delete slot.dataset.rolling;
  };
  const render = () => {
    const now = new Date();
    const next = Array.from(visible.format(now));
    const spokenText = spoken.format(now);
    if (label.textContent !== spokenText) label.textContent = spokenText;
    if (next.length !== shown.length) {
      digits.replaceChildren(
        ...next.map((value) => {
          const slot = document.createElement("span");
          slot.className = "pf-clock-slot";
          slot.appendChild(character(value));
          return slot;
        }),
      );
    } else
      next.forEach((value, index) => {
        if (value === shown[index]) return;
        const slot = digits.children[index] as HTMLElement | undefined;
        if (!slot) return;
        if (reduced?.matches) {
          slot.replaceChildren(character(value));
          delete slot.dataset.rolling;
          return;
        }
        settle(slot);
        slot.appendChild(character(value));
        slot.dataset.rolling = "";
      });
    shown = next;
    timer = setTimeout(render, 1000 - (Date.now() % 1000));
  };
  const rolled = (event: AnimationEvent) => {
    const slot = (event.target as Element | null)?.closest<HTMLElement>(
      ".pf-clock-slot",
    );
    if (event.animationName === "pf-clock-roll" && slot?.dataset.rolling === "")
      settle(slot);
  };
  digits.addEventListener("animationend", rolled);
  render();
  clock.dataset.ready = "";
  return () => {
    if (timer !== undefined) clearTimeout(timer);
    digits.removeEventListener("animationend", rolled);
    delete clock.dataset.ready;
    time.replaceChildren();
  };
}

function graphMessage(graph: HTMLElement, state: string, message: string) {
  const document = graph.ownerDocument;
  const paragraph = document.createElement("p");
  paragraph.className = "pf-muted";
  paragraph.textContent = message;
  graph.dataset.state = state;
  graph.replaceChildren(paragraph);
}

// Draws the same markup as the React `GitHubGraph` view from one validated
// JSON response. Text only goes through textContent, and a response that is
// not exactly the expected shape shows the unavailable state.
export function drawGraph(graph: HTMLElement, body: unknown): boolean {
  const data = body as {
    available?: unknown;
    fetchedAt?: unknown;
    days?: unknown;
  } | null;
  if (
    data?.available !== true ||
    typeof data.fetchedAt !== "string" ||
    !validGraphDays(data.days)
  ) {
    graphMessage(graph, "unavailable", "Contribution graph unavailable.");
    return false;
  }
  const document = graph.ownerDocument;
  const layout = graphLayout(data.days);
  const chart = document.createElement("div");
  chart.className = "pf-graph-chart";
  chart.setAttribute("role", "img");
  chart.setAttribute("aria-label", layout.label);
  for (const week of layout.weeks) {
    const column = document.createElement("div");
    column.className = "pf-graph-week";
    for (const cell of week) {
      const day = document.createElement("span");
      day.className = "pf-graph-day";
      day.setAttribute("data-level", cell ? String(cell.level) : "blank");
      if (cell) day.title = contributionLabel(cell.count, cell.date);
      column.appendChild(day);
    }
    chart.appendChild(column);
  }
  const updated = document.createElement("p");
  updated.className = "pf-muted pf-graph-updated";
  updated.textContent = graphUpdated(data.fetchedAt);
  const legend = document.createElement("p");
  legend.className = "pf-graph-legend";
  legend.setAttribute("aria-hidden", "true");
  legend.appendChild(document.createTextNode("Less"));
  for (const level of GRAPH_LEGEND_LEVELS) {
    const key = document.createElement("span");
    key.className = "pf-graph-day";
    key.setAttribute("data-level", String(level));
    legend.appendChild(key);
  }
  legend.appendChild(document.createTextNode("More"));
  const foot = document.createElement("div");
  foot.className = "pf-graph-foot";
  foot.appendChild(updated);
  foot.appendChild(legend);
  graph.dataset.state = "ready";
  graph.removeAttribute("aria-live");
  graph.replaceChildren(chart, foot);
  return true;
}

// Published pages carry only a placeholder. Counts are live data, so the
// visitor's browser asks this origin's graph endpoint, never another host.
function installGraph(graph: HTMLElement): () => void {
  const view = graph.ownerDocument.defaultView;
  if (
    graph.dataset.graphSource !== GRAPH_SOURCE_PATH ||
    !view ||
    typeof view.fetch !== "function"
  ) {
    graphMessage(graph, "unavailable", "Contribution graph unavailable.");
    return () => {};
  }
  const controller = new AbortController();
  view
    .fetch(GRAPH_SOURCE_PATH, {
      credentials: "omit",
      cache: "no-store",
      redirect: "error",
      signal: controller.signal,
    })
    .then((response) => (response.ok ? response.json() : null))
    .then((body) => {
      if (!controller.signal.aborted) drawGraph(graph, body);
    })
    .catch(() => {
      if (!controller.signal.aborted)
        graphMessage(graph, "unavailable", "Contribution graph unavailable.");
    });
  return () => controller.abort();
}

// Contact form (Phase 44). Success is shown only for a 202 from this origin's
// `/_/contact`. Preview markup has no source, so it shows a notice and never
// sends. Turnstile loads only on published pages whose endpoint is available.
type TurnstileApi = {
  render(
    container: HTMLElement,
    options: {
      sitekey: string;
      action: string;
      callback?: (token: string) => void;
      "expired-callback"?: () => void;
    },
  ): string;
  getResponse(widget: string): string | undefined;
  reset(widget: string): void;
  remove(widget: string): void;
};
type TurnstileWindow = Window & { turnstile?: TurnstileApi };

const CONTACT_STATUS = {
  preview:
    "Preview only. Messages are not sent from the preview. Use Send test message in the contact settings.",
  unavailable: "Messages can't be sent from this portfolio right now.",
  sending: "Sending your message.",
  accepted: "Thanks. Your message was accepted for delivery.",
  fields: "Check the highlighted fields and try again.",
  check: "Complete the spam check, then send your message again.",
  blocked:
    "Your message was blocked by spam protection and was not sent. Complete the check and try again.",
  retry:
    "Messages can't be sent right now. Your message was not sent. Try again later.",
  limited:
    "Too many messages were sent recently. Your message was not sent. Try again later.",
  failed:
    "Your message was not sent. Check your connection and try again in a moment.",
} as const;

let turnstileLoad: Promise<TurnstileApi> | undefined;
function loadTurnstile(view: TurnstileWindow): Promise<TurnstileApi> {
  if (view.turnstile) return Promise.resolve(view.turnstile);
  turnstileLoad ??= new Promise<TurnstileApi>((resolve, reject) => {
    const script = view.document.createElement("script");
    script.src = TURNSTILE_SCRIPT;
    script.async = true;
    script.addEventListener("load", () =>
      view.turnstile ? resolve(view.turnstile) : reject(new Error("Turnstile")),
    );
    script.addEventListener("error", () => reject(new Error("Turnstile")));
    view.document.head.appendChild(script);
  }).catch((error) => {
    turnstileLoad = undefined;
    throw error;
  });
  return turnstileLoad;
}

function installContact(form: HTMLFormElement): () => void {
  const view = form.ownerDocument.defaultView as TurnstileWindow | null;
  const button = form.querySelector<HTMLButtonElement>("button[type=submit]");
  const status = form.querySelector<HTMLElement>("[data-contact-status]");
  const check = form.querySelector<HTMLElement>("[data-contact-check]");
  const live = form.dataset.contactSource === CONTACT_SOURCE_PATH;
  const controller = new AbortController();
  let widget: string | undefined;
  let api: TurnstileApi | undefined;
  let busy = false;
  const control = (name: ContactField) =>
    form.elements.namedItem(name) as
      | HTMLInputElement
      | HTMLTextAreaElement
      | null;
  const say = (state: string, message: string) => {
    form.dataset.state = state;
    if (status) status.textContent = message;
  };
  const showErrors = (errors: FieldErrors) => {
    let first: HTMLElement | undefined;
    for (const name of ["name", "email", "message"] as const) {
      const input = control(name);
      const error = errors[name];
      const slot = form.querySelector<HTMLElement>(
        `[data-field-error="${name}"]`,
      );
      if (slot) slot.textContent = error ? FIELD_MESSAGES[name][error] : "";
      if (!input) continue;
      if (error) {
        input.setAttribute("aria-invalid", "true");
        first ??= input;
      } else input.removeAttribute("aria-invalid");
    }
    first?.focus();
  };
  const unavailable = () => {
    say("unavailable", CONTACT_STATUS.unavailable);
    if (button) button.disabled = true;
  };
  const submit = async (event: SubmitEvent) => {
    event.preventDefault();
    if (busy) return;
    const { values, errors } = checkContactFields({
      name: control("name")?.value ?? "",
      email: control("email")?.value ?? "",
      message: control("message")?.value ?? "",
    });
    showErrors(errors);
    if (Object.keys(errors).length) return say("error", CONTACT_STATUS.fields);
    if (!live) return say("preview", CONTACT_STATUS.preview);
    if (!view || !api || widget === undefined) return unavailable();
    const token = api.getResponse(widget);
    if (!token) return say("error", CONTACT_STATUS.check);
    busy = true;
    if (button) button.disabled = true;
    say("sending", CONTACT_STATUS.sending);
    let outcome: keyof typeof CONTACT_STATUS = "failed";
    try {
      const response = await view.fetch(CONTACT_SOURCE_PATH, {
        method: "POST",
        credentials: "omit",
        cache: "no-store",
        redirect: "error",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...values, token }),
        signal: controller.signal,
      });
      const body = (await response.json().catch(() => null)) as {
        status?: unknown;
        error?: unknown;
        fields?: FieldErrors;
      } | null;
      if (response.status === 202 && body?.status === "accepted")
        outcome = "accepted";
      else if (body?.error === "invalid_fields" && body.fields) {
        showErrors(body.fields);
        outcome = "fields";
      } else if (body?.error === "blocked") outcome = "blocked";
      else if (body?.error === "limited") outcome = "limited";
      else if (body?.error === "unavailable" && response.status === 404)
        return unavailable();
      else if (body?.error === "unavailable") outcome = "retry";
    } catch {
      if (controller.signal.aborted) return;
    } finally {
      busy = false;
    }
    // Tokens are single use, whatever the outcome.
    api.reset(widget);
    if (button) button.disabled = false;
    if (outcome === "accepted") {
      form.reset();
      showErrors({});
    }
    say(outcome === "accepted" ? "accepted" : "error", CONTACT_STATUS[outcome]);
  };
  form.addEventListener("submit", submit);
  if (!live) {
    if (button) button.disabled = false;
  } else if (!view || typeof view.fetch !== "function" || !check) unavailable();
  else
    view
      .fetch(CONTACT_SOURCE_PATH, {
        credentials: "omit",
        cache: "no-store",
        redirect: "error",
        signal: controller.signal,
      })
      .then((response) => (response.ok ? response.json() : null))
      .then(async (value: unknown) => {
        const body = value as { siteKey?: unknown } | null;
        if (typeof body?.siteKey !== "string" || !body.siteKey)
          throw new Error("Contact unavailable");
        const loaded = await loadTurnstile(view);
        if (controller.signal.aborted) return;
        api = loaded;
        widget = loaded.render(check, {
          sitekey: body.siteKey,
          action: "contact",
        });
        if (button) button.disabled = false;
      })
      .catch(() => {
        if (!controller.signal.aborted) unavailable();
      });
  return () => {
    controller.abort();
    form.removeEventListener("submit", submit);
    if (api && widget !== undefined) api.remove(widget);
  };
}
