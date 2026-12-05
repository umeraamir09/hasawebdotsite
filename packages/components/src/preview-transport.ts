import { z } from "zod";
import { type CanvasField, canvasFieldSchema, isRichField } from "./editable";
import { pagePathSchema } from "./frames";
import { type CanvasModel, PREVIEW_MAX_BYTES, parseCanvasModel } from "./model";
import {
  attachCanvasFields,
  type CanvasFieldIssue,
  type RichFieldLoader,
} from "./preview-fields";
import { yieldPreviewTask } from "./preview-task";

export const PREVIEW_CHUNK_BYTES = 65_536;
// One canvas field's text on the wire. The draft's own budget is the real
// limit; this only bounds a message.
export const FIELD_TEXT_MAX = 65_536;
// A rich text body's JSON on the wire. It is above the draft's 1 MiB budget,
// so a body that is too long still reaches the editor, which keeps it in this
// browser and marks it instead of dropping it.
export const RICH_TEXT_JSON_MAX = 4_194_304;
// A field value: plain text up to FIELD_TEXT_MAX, or a rich field's JSON.
const fieldValueSchema = z.string().max(RICH_TEXT_JSON_MAX);
const fitsField = (item: { path: CanvasField; value?: string | undefined }) =>
  item.value === undefined ||
  isRichField(item.path) ||
  item.value.length <= FIELD_TEXT_MAX;
const channelSchema = z.string().min(1).max(128);
// One image file on the wire. The editor checks its type and size before it
// uploads; this only bounds a message.
export const UPLOAD_FILE_MAX = 16_777_216;
// The canvas sections the owner can select. A case study page's section is
// the page itself, not a section of the portfolio, so it has no outline.
const SECTION =
  "[data-component-id]:not(:has(> .pf-case-head)), [data-component=profile]";
const requestSchema = z.string().min(1).max(64);
const sequenceSchema = z
  .number()
  .int()
  .nonnegative()
  .max(Number.MAX_SAFE_INTEGER);
// "smooth" animates the scroll; "instant" jumps, for reduced motion or a
// preview the owner cannot see yet.
const revealSchema = z.enum(["smooth", "instant"]);
export type PreviewReveal = z.infer<typeof revealSchema>;
const selectionSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("profile") }),
  z.strictObject({
    kind: z.literal("component"),
    id: z.string().min(1).max(128),
  }),
]);
export type PreviewSelection = z.infer<typeof selectionSchema>;
export type PreviewIdentity = { ownerId: string; portfolioId: string };
const actionSchema = z.enum(["up", "down", "remove"]);
// A section action chosen on the preview canvas. The parent checks the ID
// against its draft before acting.
export type PreviewAction = z.infer<typeof actionSchema>;
const schemeSchema = z.enum(["light", "dark"]);
export type PreviewScheme = z.infer<typeof schemeSchema>;
const shortcutSchema = z.enum([
  "build",
  "style",
  "share",
  "add",
  "publish",
  "device",
  "help",
  "back",
  "up",
  "down",
]);
export type PreviewShortcut = z.infer<typeof shortcutSchema>;
// The editor's canvas outline. The receiver creates it and calls it with the
// selection and after each displayed model; Review never selects, so it never
// shows.
export type PreviewOverlay = {
  // `actions` is false while the editor shows them in its mobile dock. A
  // null selection clears the outline.
  select(selection: PreviewSelection | null, actions: boolean): void;
  refresh(): void;
  dispose(): void;
};
export type PreviewOverlayFactory = (port: {
  root: HTMLElement;
  act(action: PreviewAction, id: string): void;
}) => PreviewOverlay;
const common = { protocol: z.literal(1), channel: channelSchema };
const wireSchema = z.discriminatedUnion("kind", [
  z.strictObject({ ...common, kind: z.literal("hello") }),
  z.strictObject({ ...common, kind: z.literal("unavailable") }),
  z.strictObject({
    ...common,
    kind: z.literal("ready"),
    ownerId: z.string(),
    portfolioId: z.string(),
  }),
  z.strictObject({
    ...common,
    kind: z.literal("begin"),
    sequence: sequenceSchema,
    bytes: z.number().int().positive().max(PREVIEW_MAX_BYTES),
  }),
  z.strictObject({
    ...common,
    kind: z.literal("chunk"),
    sequence: sequenceSchema,
    offset: z.number().int().nonnegative(),
    data: z
      .instanceof(ArrayBuffer)
      .refine(
        (data) => data.byteLength > 0 && data.byteLength <= PREVIEW_CHUNK_BYTES,
      ),
  }),
  z.strictObject({
    ...common,
    kind: z.literal("finish"),
    sequence: sequenceSchema,
  }),
  z.strictObject({
    ...common,
    kind: z.literal("cancel"),
    sequence: sequenceSchema,
  }),
  z.strictObject({
    ...common,
    kind: z.literal("ack"),
    sequence: sequenceSchema,
    offset: z.number().int().nonnegative(),
  }),
  z.strictObject({
    ...common,
    kind: z.literal("applied"),
    sequence: sequenceSchema,
  }),
  z.strictObject({
    ...common,
    kind: z.literal("rejected"),
    sequence: sequenceSchema,
  }),
  z.strictObject({
    ...common,
    kind: z.literal("select"),
    // The editor sends null to clear the selection; the canvas never does.
    selection: selectionSchema.nullable(),
    actions: z.boolean().optional(),
    reveal: revealSchema.optional(),
  }),
  z.strictObject({
    ...common,
    kind: z.literal("action"),
    action: actionSchema,
    id: z.string().min(1).max(128),
  }),
  z.strictObject({ ...common, kind: z.literal("scheme"), mode: schemeSchema }),
  z.strictObject({
    ...common,
    kind: z.literal("history"),
    direction: z.enum(["undo", "redo"]),
  }),
  z.strictObject({
    ...common,
    kind: z.literal("shortcut"),
    shortcut: shortcutSchema,
  }),
  // The canvas proposes a field's new text. The parent checks the field
  // against its allowlist and the draft before applying it.
  z
    .strictObject({
      ...common,
      kind: z.literal("edit"),
      path: canvasFieldSchema,
      value: fieldValueSchema,
    })
    .refine(fitsField),
  // The parent moves focus to a canvas field, as the publish checklist does.
  z.strictObject({
    ...common,
    kind: z.literal("focus"),
    path: canvasFieldSchema,
  }),
  // The page the canvas shows. The parent opens one; the canvas reports a
  // page link the owner followed. `heading` scrolls to a heading of the open
  // case study's body, counted from 0.
  z.strictObject({
    ...common,
    kind: z.literal("page"),
    path: pagePathSchema,
    heading: z.number().int().nonnegative().max(100_000).optional(),
    reveal: revealSchema.optional(),
  }),
  // An image for a case study body. The parent uploads it through the
  // private upload path and answers with `uploaded` or `upload-failed`.
  z.strictObject({
    ...common,
    kind: z.literal("upload"),
    request: requestSchema,
    file: z
      .instanceof(Blob)
      .refine((file) => file.size > 0 && file.size <= UPLOAD_FILE_MAX),
  }),
  z.strictObject({
    ...common,
    kind: z.literal("uploaded"),
    request: requestSchema,
    assetId: z.string().regex(/^[a-f0-9-]{36}$/),
  }),
  z.strictObject({
    ...common,
    kind: z.literal("upload-failed"),
    request: requestSchema,
    message: z.string().min(1).max(300),
  }),
  // Whether the canvas may edit, and the fields with issues to show.
  z.strictObject({
    ...common,
    kind: z.literal("fields"),
    editable: z.boolean(),
    issues: z
      .array(
        z
          .strictObject({
            message: z.string().min(1).max(300),
            path: canvasFieldSchema,
            value: fieldValueSchema.optional(),
          })
          .refine(fitsField),
      )
      .max(256),
  }),
]);
type Wire = z.infer<typeof wireSchema>;
export type PreviewState =
  | { kind: "connecting"; requested: number; displayed: number | null }
  | {
      kind: "preparing" | "displayed" | "rejected";
      requested: number;
      displayed: number | null;
    }
  | { kind: "closed"; requested: number; displayed: number | null };

export async function encodePreview(
  model: CanvasModel,
  signal: AbortSignal,
): Promise<Uint8Array[]> {
  const encoder = new TextEncoder();
  const chunks: Uint8Array[] = [];
  let buffer = new Uint8Array(PREVIEW_CHUNK_BYTES);
  let offset = 0;
  let total = 0;
  let work = 0;
  let bytesSinceYield = 0;
  async function append(text: string) {
    const bytes = encoder.encode(text);
    total += bytes.byteLength;
    if (total > PREVIEW_MAX_BYTES) throw new Error("Preview envelope exceeded");
    let at = 0;
    while (at < bytes.byteLength) {
      const length = Math.min(
        bytes.byteLength - at,
        buffer.byteLength - offset,
      );
      buffer.set(bytes.subarray(at, at + length), offset);
      offset += length;
      at += length;
      if (offset === buffer.byteLength) {
        chunks.push(buffer);
        buffer = new Uint8Array(PREVIEW_CHUNK_BYTES);
        offset = 0;
      }
    }
    bytesSinceYield += bytes.byteLength;
    if (++work >= 256 || bytesSinceYield >= 32_768) {
      await yieldPreviewTask();
      signal.throwIfAborted();
      work = 0;
      bytesSinceYield = 0;
    }
  }
  async function string(value: string) {
    await append('"');
    for (let at = 0; at < value.length; ) {
      let end = Math.min(at + 4096, value.length);
      const last = value.charCodeAt(end - 1);
      if (
        end < value.length &&
        (last === 13 || (last >= 0xd800 && last <= 0xdbff))
      )
        end--;
      const part = value
        .slice(at, end)
        .replace(/\r\n?/g, "\n")
        .replaceAll("\u0000", "\uFFFD");
      const normalized = new TextDecoder("utf-8", { ignoreBOM: true }).decode(
        encoder.encode(part),
      );
      await append(JSON.stringify(normalized).slice(1, -1));
      at = end;
    }
    await append('"');
  }
  async function visit(value: unknown): Promise<void> {
    signal.throwIfAborted();
    if (typeof value === "string") return string(value);
    if (Array.isArray(value)) {
      await append("[");
      for (let i = 0; i < value.length; i++) {
        if (i) await append(",");
        await visit(value[i]);
      }
      await append("]");
    } else if (value !== null && typeof value === "object") {
      await append("{");
      let first = true;
      for (const [key, item] of Object.entries(value)) {
        if (!first) await append(",");
        first = false;
        await string(key);
        await append(":");
        await visit(item);
      }
      await append("}");
    } else if (
      value === null ||
      typeof value === "boolean" ||
      typeof value === "number"
    )
      await append(JSON.stringify(value));
    else throw new Error("Invalid display value");
  }
  await visit(model);
  if (offset) chunks.push(buffer.slice(0, offset));
  return chunks;
}
function configuration(origin: string, channel: string) {
  if (
    origin === "null" ||
    new URL(origin).origin !== origin ||
    !/^https?:/.test(origin) ||
    !channelSchema.safeParse(channel).success
  )
    throw new Error("Invalid preview bridge configuration");
}
function selected(model: CanvasModel, selection: PreviewSelection) {
  return (
    selection.kind === "profile" ||
    model.components.some((component) => component.id === selection.id)
  );
}
export function attachPreviewReceiver(options: {
  target: {
    update(input: unknown): boolean;
    // Shows a page the parent opened, and reports page links followed in
    // the preview. Review's preview has neither.
    show?(path: string): void;
    listen?(listener: (path: string) => void): () => void;
  };
  root: HTMLElement;
  parentWindow: Window;
  parentOrigin: string;
  channel: string;
  identity: PreviewIdentity;
  overlay?: PreviewOverlayFactory | undefined;
  // The editor's canvas: the renderer marks its fields, and this edits them.
  editing?: boolean | undefined;
  // The canvas rich text editor, loaded when a body first takes focus.
  loadRich?: RichFieldLoader | undefined;
}) {
  const { parentWindow, parentOrigin, channel } = options;
  configuration(parentOrigin, channel);
  let highest = -1;
  let displayed: CanvasModel | null = null;
  let assembly: { sequence: number; bytes: Uint8Array; offset: number } | null =
    null;
  let timeout: ReturnType<typeof setTimeout> | undefined;
  const send = (message: Wire) =>
    parentWindow.postMessage(message, parentOrigin);
  const clear = () => {
    assembly = null;
    clearTimeout(timeout);
  };
  const reject = (sequence: number) => {
    clear();
    send({ protocol: 1, channel, kind: "rejected", sequence });
  };
  const ready = () =>
    send({ protocol: 1, channel, kind: "ready", ...options.identity });
  const receive = (event: MessageEvent<unknown>) => {
    if (event.source !== parentWindow || event.origin !== parentOrigin) return;
    const parsed = wireSchema.safeParse(event.data);
    if (!parsed.success || parsed.data.channel !== channel) return;
    const message = parsed.data;
    if (message.kind === "hello") {
      ready();
      return;
    }
    if (message.kind === "begin") {
      if (message.sequence <= highest) return;
      highest = message.sequence;
      clear();
      assembly = {
        sequence: message.sequence,
        bytes: new Uint8Array(message.bytes),
        offset: 0,
      };
      timeout = setTimeout(() => reject(message.sequence), 15000);
      send({
        protocol: 1,
        channel,
        kind: "ack",
        sequence: message.sequence,
        offset: 0,
      });
    } else if (message.kind === "cancel") {
      if (assembly?.sequence === message.sequence) clear();
    } else if (message.kind === "chunk") {
      if (!assembly || assembly.sequence !== message.sequence) return;
      if (
        message.offset !== assembly.offset ||
        assembly.offset + message.data.byteLength > assembly.bytes.byteLength
      ) {
        reject(message.sequence);
        return;
      }
      assembly.bytes.set(new Uint8Array(message.data), assembly.offset);
      assembly.offset += message.data.byteLength;
      send({
        protocol: 1,
        channel,
        kind: "ack",
        sequence: message.sequence,
        offset: assembly.offset,
      });
    } else if (message.kind === "finish") {
      if (!assembly || assembly.sequence !== message.sequence) return;
      if (assembly.offset !== assembly.bytes.byteLength) {
        reject(message.sequence);
        return;
      }
      try {
        const input: unknown = JSON.parse(
          new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(
            assembly.bytes,
          ),
        );
        const parsedModel = parseCanvasModel(input);
        if (!parsedModel || !options.target.update(parsedModel)) {
          reject(message.sequence);
          return;
        }
        displayed = parsedModel;
        rendered();
        if (pendingReveal && selected(parsedModel, pendingReveal.selection)) {
          const { selection, mode } = pendingReveal;
          pendingReveal = null;
          markSelection(selection);
          revealSelection(selection, mode);
        }
        clear();
        send({
          protocol: 1,
          channel,
          kind: "applied",
          sequence: message.sequence,
        });
      } catch {
        reject(message.sequence);
      }
    } else if (message.kind === "select") {
      const { selection, reveal } = message;
      if (selection === null) {
        pendingReveal = null;
        markSelection(null);
      } else if (displayed && selected(displayed, selection)) {
        markSelection(selection, message.actions ?? true);
        if (reveal) revealSelection(selection, reveal);
      } else if (reveal) {
        // The section is new and its render is still in flight.
        pendingReveal = { selection, mode: reveal };
      }
    } else if (message.kind === "scheme") {
      const toggle = options.root.querySelector<HTMLButtonElement>(
        "[data-theme-toggle]",
      );
      if (document.documentElement.dataset.colorMode !== message.mode)
        toggle?.click();
    } else if (message.kind === "page") {
      // Opening a case study lands on its body, where the owner writes,
      // below the project details at the top of the page.
      const opened = message.path !== requested && message.path !== "/";
      requested = message.path;
      options.target.show?.(message.path);
      rendered();
      pendingScroll =
        message.heading !== undefined
          ? { target: message.heading, mode: message.reveal ?? "smooth" }
          : opened && message.path !== "/resume"
            ? { target: "body", mode: "instant" }
            : null;
      scrollCaseStudy();
    } else if (
      message.kind === "uploaded" ||
      message.kind === "upload-failed"
    ) {
      const waiting = uploads.get(message.request);
      uploads.delete(message.request);
      if (message.kind === "uploaded") waiting?.resolve(message.assetId);
      else waiting?.reject(new Error(message.message));
    } else if (message.kind === "focus") fields?.focus(message.path);
    else if (message.kind === "fields")
      fields?.state({ editable: message.editable, issues: message.issues });
  };
  // After each render: sections take focus, and the outline, fields and
  // scheme catch up.
  function rendered() {
    for (const section of options.root.querySelectorAll<HTMLElement>(SECTION))
      section.tabIndex = 0;
    overlay?.refresh();
    fields?.refresh();
    reportScheme();
    scrollCaseStudy();
  }
  // A heading the outline chose, revealed once its page shows.
  // The page the parent last asked for, and where to scroll once it shows:
  // a heading of the case study body by index, or the body itself.
  let requested: string | undefined;
  let pendingScroll: {
    target: number | "body";
    mode: PreviewReveal;
  } | null = null;
  function scrollCaseStudy() {
    if (!pendingScroll) return;
    const slot = options.root.querySelector<HTMLElement>(
      '[data-rich-field$=".caseStudy.body"]',
    );
    const view = slot?.querySelector<HTMLElement>("[data-rich-view]");
    const body =
      view && !view.hidden
        ? view
        : slot?.querySelector<HTMLElement>("[data-rich-editor]");
    const heading =
      pendingScroll.target === "body"
        ? slot
        : body?.querySelectorAll<HTMLElement>(
            ":scope > :is(h2, h3, h4, h5, h6)",
          )[pendingScroll.target];
    if (!heading) return;
    const { mode } = pendingScroll;
    pendingScroll = null;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({
      top: Math.max(
        0,
        window.scrollY + heading.getBoundingClientRect().top - 16,
      ),
      behavior: mode === "instant" || still ? "instant" : "smooth",
    });
  }
  // Images waiting for the parent's upload, by request.
  const uploads = new Map<
    string,
    { resolve(assetId: string): void; reject(error: Error): void }
  >();
  const stopListening = options.target.listen?.((path) =>
    send({ protocol: 1, channel, kind: "page", path }),
  );
  // The parent's scheme toggle mirrors the preview, including the visitor
  // toggle inside it.
  let reported: string | undefined;
  function reportScheme() {
    const mode = schemeSchema.safeParse(
      document.documentElement.dataset.colorMode,
    );
    if (!mode.success || mode.data === reported) return;
    reported = mode.data;
    send({ protocol: 1, channel, kind: "scheme", mode: mode.data });
  }
  const schemeObserver = new MutationObserver(reportScheme);
  schemeObserver.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-color-mode"],
  });
  let actions = true;
  let pendingReveal: {
    selection: PreviewSelection;
    mode: PreviewReveal;
  } | null = null;
  // Scrolls once, when the owner opens a section. A section already fully in
  // view stays put.
  function revealSelection(selection: PreviewSelection, mode: PreviewReveal) {
    const section =
      selection.kind === "profile"
        ? options.root.querySelector<HTMLElement>("[data-component=profile]")
        : options.root.querySelector<HTMLElement>(
            `[data-component-id="${CSS.escape(selection.id)}"]`,
          );
    if (!section) return;
    const box = section.getBoundingClientRect();
    if (box.top >= 0 && box.bottom <= window.innerHeight) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    // Scroll this document only. scrollIntoView also scrolls the editor
    // that embeds the preview. The profile is the first section, so it scrolls
    // to the top and keeps the page header in view.
    window.scrollTo({
      top:
        selection.kind === "profile"
          ? 0
          : Math.max(0, window.scrollY + box.top - 16),
      behavior: mode === "instant" || still ? "instant" : "smooth",
    });
  }
  let marked: PreviewSelection | null = null;
  function markSelection(
    selection: PreviewSelection | null,
    showActions = actions,
  ) {
    actions = showActions;
    marked = selection;
    for (const element of options.root.querySelectorAll<HTMLElement>(
      "[data-component], [data-component-id]",
    )) {
      const active =
        selection === null
          ? false
          : selection.kind === "profile"
            ? element.dataset.component === "profile"
            : element.dataset.componentId === selection.id;
      element.toggleAttribute("data-editor-selected", active);
    }
    overlay?.select(selection, actions);
  }
  const overlay = options.overlay?.({
    root: options.root,
    act(action, id) {
      if (displayed?.components.some((component) => component.id === id))
        send({ protocol: 1, channel, kind: "action", action, id });
    },
  });
  // Same ids as ANCHORED in frames.tsx. Let's talk and the header use
  // root-relative fragments (/#contact). In the editor iframe those URLs are
  // the application home page, so a click stays in the preview.
  const SECTION_LINK = /^\/#(projects|skills|work-experience|github|contact)$/;
  function followSectionLink(anchor: Element, event: Event) {
    const id = SECTION_LINK.exec(anchor.getAttribute("href") ?? "")?.[1];
    if (!id) return false;
    event.preventDefault();
    const section = options.root
      .querySelector<HTMLElement>(`#${CSS.escape(id)}`)
      ?.closest<HTMLElement>(SECTION);
    if (!section || !displayed) return true;
    const componentId = section.dataset.componentId;
    const selection: PreviewSelection | null = componentId
      ? { kind: "component", id: componentId }
      : section.dataset.component === "profile"
        ? { kind: "profile" }
        : null;
    section.scrollIntoView({ block: "start" });
    if (section.tabIndex < 0) section.tabIndex = 0;
    section.focus({ preventScroll: true });
    if (!selection || !selected(displayed, selection)) return true;
    markSelection(selection);
    send({ protocol: 1, channel, kind: "select", selection });
    return true;
  }
  function selectSection(element: HTMLElement) {
    if (!displayed) return false;
    const selection: PreviewSelection = element.dataset.componentId
      ? { kind: "component", id: element.dataset.componentId }
      : { kind: "profile" };
    if (!selected(displayed, selection)) return false;
    markSelection(selection);
    send({ protocol: 1, channel, kind: "select", selection });
    return true;
  }
  const choose = (event: Event) => {
    if (event instanceof KeyboardEvent && !["Enter", " "].includes(event.key))
      return;
    if (!(event.target instanceof Element)) return;
    // A canvas field keeps its keys, and a click in it selects its section.
    const field =
      options.editing &&
      event.target.closest("[data-field], [data-rich-field]");
    if (field && event instanceof KeyboardEvent) return;
    const anchor = event.target.closest("a");
    if (
      !field &&
      anchor &&
      (event.type === "click" || event.type === "auxclick") &&
      followSectionLink(anchor, event)
    )
      return;
    if (!displayed) return;
    if (
      !field &&
      event.target.closest("a, button, input, textarea, select, form")
    )
      return;
    const element = event.target.closest<HTMLElement>(SECTION);
    if (!element) return;
    if (selectSection(element) && event instanceof KeyboardEvent)
      event.preventDefault();
  };
  const fields = options.editing
    ? attachCanvasFields({
        root: options.root,
        loadRich: options.loadRich,
        edit(path, value) {
          send({ protocol: 1, channel, kind: "edit", path, value });
        },
        enter(section) {
          const id = section.dataset.componentId;
          const already =
            marked !== null &&
            (id
              ? marked.kind === "component" && marked.id === id
              : marked.kind === "profile");
          if (!already) selectSection(section);
        },
        history(direction) {
          send({ protocol: 1, channel, kind: "history", direction });
        },
        upload(_path, file) {
          const request = crypto.randomUUID();
          return new Promise<string>((resolve, reject) => {
            uploads.set(request, { resolve, reject });
            send({ protocol: 1, channel, kind: "upload", request, file });
          });
        },
      })
    : null;
  window.addEventListener("message", receive);
  options.root.addEventListener("click", choose);
  options.root.addEventListener("auxclick", choose);
  options.root.addEventListener("keydown", choose);
  ready();
  return () => {
    clear();
    stopListening?.();
    for (const waiting of uploads.values())
      waiting.reject(new Error("The preview closed. Retry the upload."));
    uploads.clear();
    displayed = null;
    overlay?.dispose();
    fields?.dispose();
    schemeObserver.disconnect();
    window.removeEventListener("message", receive);
    options.root.removeEventListener("click", choose);
    options.root.removeEventListener("auxclick", choose);
    options.root.removeEventListener("keydown", choose);
  };
}

export function connectPreviewBridge(options: {
  iframe: HTMLIFrameElement;
  origin: string;
  channel: string;
  identity: PreviewIdentity;
  onState(state: PreviewState): void;
  onSelect(selection: PreviewSelection): void;
  onAction?(action: PreviewAction, id: string): void;
  onScheme?(mode: PreviewScheme): void;
  onHistory?(direction: "undo" | "redo"): void;
  onShortcut?(shortcut: PreviewShortcut): void;
  // A canvas field's proposed text. Only the format of `path` is checked
  // here; the receiver of this callback owns the allowlist.
  onEdit?(path: CanvasField, value: string): void;
  // A page link the owner followed in the canvas.
  onPage?(path: string): void;
  // An image for a case study body. Answer with `uploaded`.
  onUpload?(request: string, file: Blob): void;
}) {
  configuration(options.origin, options.channel);
  const { iframe, origin, channel } = options;
  let sequence = 0;
  let displayed: number | null = null;
  let ready = false;
  let closed = false;
  let connecting: ReturnType<typeof setTimeout> | undefined;
  let abort = new AbortController();
  let preparation: ((signal: AbortSignal) => Promise<CanvasModel>) | null =
    null;
  let pending: {
    sequence: number;
    offset: number | "applied";
    resolve(): void;
    reject(): void;
  } | null = null;
  const send = (message: Wire, transfer: Transferable[] = []) =>
    iframe.contentWindow?.postMessage(message, origin, transfer);
  const state = (kind: PreviewState["kind"]) =>
    options.onState({ kind, requested: sequence, displayed });
  function settle(ok: boolean) {
    const current = pending;
    pending = null;
    if (current) {
      if (ok) current.resolve();
      else current.reject();
    }
  }
  async function exchange(
    message: Wire,
    offset: number | "applied",
    signal: AbortSignal,
    transfer: Transferable[] = [],
  ) {
    signal.throwIfAborted();
    await new Promise<void>((resolve, reject) => {
      const finish = (ok: boolean) => {
        clearTimeout(timer);
        signal.removeEventListener("abort", cancel);
        if (ok) resolve();
        else reject(new Error("Preview update rejected"));
      };
      const cancel = () => settle(false);
      const timer = setTimeout(cancel, 15000);
      signal.addEventListener("abort", cancel, { once: true });
      pending = {
        sequence,
        offset,
        resolve: () => finish(true),
        reject: () => finish(false),
      };
      send(message, transfer);
    });
  }
  async function render(
    requested: number,
    prepare: (signal: AbortSignal) => Promise<CanvasModel>,
    signal: AbortSignal,
  ) {
    try {
      const model = await prepare(signal);
      signal.throwIfAborted();
      const chunks = await encodePreview(model, signal);
      signal.throwIfAborted();
      const bytes = chunks.reduce((sum, chunk) => sum + chunk.byteLength, 0);
      await exchange(
        { protocol: 1, channel, kind: "begin", sequence: requested, bytes },
        0,
        signal,
      );
      let offset = 0;
      for (const chunk of chunks) {
        const buffer = new ArrayBuffer(chunk.byteLength);
        new Uint8Array(buffer).set(chunk);
        const next = offset + buffer.byteLength;
        await exchange(
          {
            protocol: 1,
            channel,
            kind: "chunk",
            sequence: requested,
            offset,
            data: buffer,
          },
          next,
          signal,
          [buffer],
        );
        offset = next;
      }
      await exchange(
        { protocol: 1, channel, kind: "finish", sequence: requested },
        "applied",
        signal,
      );
      if (!closed && requested === sequence) {
        displayed = requested;
        state("displayed");
      }
    } catch {
      if (!closed && requested === sequence && !signal.aborted)
        state("rejected");
    }
  }
  const receive = (event: MessageEvent<unknown>) => {
    if (
      event.source !== iframe.contentWindow ||
      event.origin !== origin ||
      closed
    )
      return;
    const parsed = wireSchema.safeParse(event.data);
    if (!parsed.success || parsed.data.channel !== channel) return;
    const message = parsed.data;
    if (message.kind === "unavailable") {
      clearTimeout(connecting);
      ready = false;
      abort.abort();
      displayed = null;
      state("rejected");
      return;
    }
    if (message.kind === "ready") {
      clearTimeout(connecting);
      if (
        message.ownerId !== options.identity.ownerId ||
        message.portfolioId !== options.identity.portfolioId
      ) {
        ready = false;
        abort.abort();
        state("rejected");
        return;
      }
      if (!ready) {
        ready = true;
        if (preparation) void render(sequence, preparation, abort.signal);
      }
    } else if (message.kind === "select") {
      if (message.selection) options.onSelect(message.selection);
    } else if (message.kind === "action")
      options.onAction?.(message.action, message.id);
    else if (message.kind === "scheme") options.onScheme?.(message.mode);
    else if (message.kind === "history") options.onHistory?.(message.direction);
    else if (message.kind === "shortcut")
      options.onShortcut?.(message.shortcut);
    else if (message.kind === "edit") {
      if (ready) options.onEdit?.(message.path, message.value);
    } else if (message.kind === "page") {
      if (ready) options.onPage?.(message.path);
    } else if (message.kind === "upload") {
      if (ready) options.onUpload?.(message.request, message.file);
      else
        send({
          protocol: 1,
          channel,
          kind: "upload-failed",
          request: message.request,
          message: "The preview is reconnecting. Retry the upload.",
        });
    } else if (
      "sequence" in message &&
      message.sequence === pending?.sequence
    ) {
      if (message.kind === "rejected") settle(false);
      else if (message.kind === "applied" && pending.offset === "applied")
        settle(true);
      else if (message.kind === "ack" && message.offset === pending.offset)
        settle(true);
    }
  };
  const hello = () => {
    abort.abort();
    send({ protocol: 1, channel, kind: "cancel", sequence });
    abort = new AbortController();
    sequence++;
    displayed = null;
    ready = false;
    state("connecting");
    clearTimeout(connecting);
    connecting = setTimeout(() => {
      if (!ready && !closed) state("rejected");
    }, 15000);
    send({ protocol: 1, channel, kind: "hello" });
  };
  const resume = (event: PageTransitionEvent) => {
    if (event.persisted) hello();
  };
  window.addEventListener("pageshow", resume);
  window.addEventListener("message", receive);
  iframe.addEventListener("load", hello);
  hello();
  return {
    request(prepare: (signal: AbortSignal) => Promise<CanvasModel>) {
      if (closed) return;
      abort.abort();
      send({ protocol: 1, channel, kind: "cancel", sequence });
      abort = new AbortController();
      sequence++;
      preparation = prepare;
      state(ready ? "preparing" : "connecting");
      if (ready) void render(sequence, prepare, abort.signal);
    },
    select(
      selection: PreviewSelection | null,
      actions = true,
      reveal?: PreviewReveal,
    ) {
      if (!closed)
        send({
          protocol: 1,
          channel,
          kind: "select",
          selection,
          actions,
          ...(reveal && { reveal }),
        });
    },
    scheme(mode: PreviewScheme) {
      if (!closed) send({ protocol: 1, channel, kind: "scheme", mode });
    },
    focus(path: CanvasField) {
      if (closed) return;
      // Focus moves into the frame first, so the field can take it.
      iframe.focus({ preventScroll: true });
      send({ protocol: 1, channel, kind: "focus", path });
    },
    // Opens a page in the canvas. With `heading`, also scrolls to that
    // heading of the open case study.
    page(
      path: string,
      heading?: { index: number; reveal: PreviewReveal } | undefined,
    ) {
      if (closed || !pagePathSchema.safeParse(path).success) return;
      send({
        protocol: 1,
        channel,
        kind: "page",
        path,
        ...(heading && { heading: heading.index, reveal: heading.reveal }),
      });
    },
    uploaded(
      request: string,
      result: { assetId: string } | { message: string },
    ) {
      if (closed) return;
      send(
        "assetId" in result
          ? { protocol: 1, channel, kind: "uploaded", request, ...result }
          : { protocol: 1, channel, kind: "upload-failed", request, ...result },
      );
    },
    fields(state: { editable: boolean; issues: readonly CanvasFieldIssue[] }) {
      if (!closed)
        send({
          protocol: 1,
          channel,
          kind: "fields",
          editable: state.editable,
          issues: [...state.issues],
        });
    },
    dispose() {
      if (closed) return;
      abort.abort();
      send({ protocol: 1, channel, kind: "cancel", sequence });
      closed = true;
      clearTimeout(connecting);
      preparation = null;
      window.removeEventListener("message", receive);
      iframe.removeEventListener("load", hello);
      window.removeEventListener("pageshow", resume);
      state("closed");
    },
  };
}
