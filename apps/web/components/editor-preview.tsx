"use client";

import {
  type CanvasField,
  type CanvasFieldIssue,
  connectPreviewBridge,
  type PreviewAction,
  type PreviewIdentity,
  type PreviewScheme,
  type PreviewSelection,
  type PreviewShortcut,
  type PreviewState,
} from "@hasaweb/components/browser";
import {
  type CanvasModel,
  projectCanvasPage,
  projectPortfolioCancellable,
} from "@hasaweb/components/model";
import { caseStudyPath, type DraftDoc } from "@hasaweb/schema";
import {
  type CSSProperties,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { resolvePreviewImages } from "../lib/assets/browser";
import {
  graphRevision,
  subscribeGraphRevision,
} from "../lib/editor/github-graph";
import { resolveDraftSkillLogos } from "../lib/editor/skill-logos";
import "./editor-preview.css";

export type PreviewDevice = "desktop" | "mobile";
function casePath(
  draft: DraftDoc,
  page: { componentId: string; entryId: string },
): string | null {
  const component = draft.components.find(
    (item) => item.id === page.componentId,
  );
  const slug =
    component?.type === "projects"
      ? component.data.entries.find((entry) => entry.id === page.entryId)
          ?.caseStudy?.slug
      : undefined;
  return slug ? caseStudyPath(slug) : null;
}
const FRAME_WIDTH = { desktop: 1120, mobile: 390 } as const;

export function EditorPreview({
  owner,
  draft,
  documentUrl,
  selection = null,
  onSelect,
  label = "Private live preview",
  device,
  scheme,
  onScheme,
  onAction,
  onHistory,
  onShortcut,
  canvasActions = true,
  reveal = null,
  editing = false,
  fields,
  onEdit,
  focusField = null,
  page = null,
  path = "/",
  onPage,
  heading = null,
  onUpload,
}: {
  owner: PreviewIdentity;
  draft: DraftDoc;
  documentUrl: string;
  // Setup Review shows the draft without selecting or editing sections.
  selection?: PreviewSelection | null;
  onSelect?(selection: PreviewSelection): void;
  label?: string;
  // The editor shell owns the device and scheme controls in its top bar and
  // fits the frame to the canvas. Without `device`, the preview shows its
  // own toolbar, as setup Review does.
  device?: PreviewDevice | undefined;
  scheme?: PreviewScheme | null | undefined;
  onScheme?(mode: PreviewScheme): void;
  onAction?(action: PreviewAction, id: string): void;
  // Undo or redo pressed inside the preview.
  onHistory?(direction: "undo" | "redo"): void;
  // A shortcut pressed inside the preview.
  onShortcut?(shortcut: PreviewShortcut): void;
  // False while the mobile dock holds the section actions.
  canvasActions?: boolean;
  // Each new object scrolls the preview to its section once. Typing in the
  // section does not repeat it.
  reveal?: { selection: PreviewSelection; instant: boolean } | null;
  // The editor's canvas edits its plain text fields in place. Setup Review
  // leaves this off.
  editing?: boolean;
  fields?: { editable: boolean; issues: CanvasFieldIssue[] } | undefined;
  onEdit?(path: CanvasField, value: string): void;
  // Each new object moves focus to that canvas field once.
  focusField?: { path: CanvasField } | null;
  // The case study the canvas shows, by its project. Null is the portfolio.
  page?: { componentId: string; entryId: string } | null;
  // Without a case study, the page the canvas shows: `/` or `/resume`.
  path?: string;
  // A page link the owner followed in the canvas.
  onPage?(path: string): void;
  // Each new object scrolls the open case study to that heading once.
  heading?: { index: number; instant: boolean } | null;
  // Uploads an image for the open case study and resolves with its asset id.
  onUpload?(file: Blob): Promise<string>;
}) {
  const [channel] = useState(() => crypto.randomUUID());
  const [ownWidth, setWidth] = useState<PreviewDevice>("desktop");
  const width = device ?? ownWidth;
  const shell = device !== undefined;
  const [state, setState] = useState<PreviewState>({
    kind: "connecting",
    requested: 0,
    displayed: null,
  });
  const frame = useRef<HTMLIFrameElement>(null);
  const connection = useRef<ReturnType<typeof connectPreviewBridge> | null>(
    null,
  );
  const { ownerId, portfolioId } = owner;
  const images = useMemo(
    () => ({ ownerId, portfolioId, cache: new Map<string, string>() }),
    [ownerId, portfolioId],
  );
  // Setup and Retry change the fetched calendar without changing the draft.
  const graph = useSyncExternalStore(
    subscribeGraphRevision,
    graphRevision,
    () => 0,
  );
  const pageKey = page ? `${page.componentId}:${page.entryId}` : "";
  // The draft as the canvas shows it: the portfolio, and the open case study
  // with its images.
  async function project(
    current: DraftDoc,
    open: typeof page,
    signal: AbortSignal,
  ): Promise<CanvasModel> {
    const assets = await resolvePreviewImages({
      ownerId,
      draft: current,
      signal,
      cache: images.cache,
      caseStudies: Boolean(open),
    });
    const skillLogos = await resolveDraftSkillLogos(ownerId, current, signal);
    const options = {
      ...assets,
      skillLogos,
      address: current.requestedSubdomain,
      editingSamples: editing,
    };
    const model = await projectPortfolioCancellable(current, options, signal);
    const casePage = open && projectCanvasPage(current, open, options);
    return casePage ? { ...model, page: casePage } : model;
  }
  const projection = useRef(project);
  projection.current = project;
  const currentSelection = useRef(selection);
  currentSelection.current = selection;
  const latestDraft = useRef(draft);
  latestDraft.current = draft;
  const select = useRef(onSelect);
  select.current = onSelect;
  const events = useRef({
    onScheme,
    onAction,
    onHistory,
    onShortcut,
    onEdit,
    onPage,
    onUpload,
  });
  events.current = {
    onScheme,
    onAction,
    onHistory,
    onShortcut,
    onEdit,
    onPage,
    onUpload,
  };
  const openPage = useRef(page);
  openPage.current = page;
  // The open case study's address. It follows the draft, because a title
  // edit can move an unpublished case study.
  const pagePath = page ? casePath(draft, page) : null;
  const shown = pagePath ?? path;
  const shownPath = useRef(shown);
  shownPath.current = shown;
  const fieldState = useRef(fields);
  fieldState.current = fields;
  const showActions = useRef(canvasActions);
  showActions.current = canvasActions;
  const reported = useRef<PreviewScheme | null>(null);
  useEffect(() => {
    if (!frame.current) return;
    const bridge = connectPreviewBridge({
      iframe: frame.current,
      channel,
      identity: { ownerId, portfolioId },
      origin: location.origin,
      onState: (next) => {
        setState(next);
        if (next.kind === "displayed" && currentSelection.current)
          connection.current?.select(
            currentSelection.current,
            showActions.current,
          );
        // A reloaded frame starts read-only until it hears the field state.
        if (next.kind === "displayed" && fieldState.current)
          connection.current?.fields(fieldState.current);
        // And on the portfolio, until it hears the open case study.
        if (next.kind === "displayed" && shownPath.current !== "/")
          connection.current?.page(shownPath.current);
      },
      onPage: (path) => events.current.onPage?.(path),
      onUpload: (request, file) => {
        const upload = events.current.onUpload;
        if (!upload) {
          connection.current?.uploaded(request, {
            message: "Open the case study to add images.",
          });
          return;
        }
        upload(file).then(
          (assetId) => connection.current?.uploaded(request, { assetId }),
          (error: unknown) =>
            connection.current?.uploaded(request, {
              message:
                error instanceof Error && error.message
                  ? error.message.slice(0, 300)
                  : "The upload could not finish. Retry the upload.",
            }),
        );
      },
      onSelect: (value) => select.current?.(value),
      onAction: (action, id) => events.current.onAction?.(action, id),
      onHistory: (direction) => events.current.onHistory?.(direction),
      onShortcut: (shortcut) => events.current.onShortcut?.(shortcut),
      onEdit: (path, value) => events.current.onEdit?.(path, value),
      onScheme: (mode) => {
        reported.current = mode;
        events.current.onScheme?.(mode);
      },
    });
    connection.current = bridge;
    bridge.request((signal) =>
      projection.current(latestDraft.current, openPage.current, signal),
    );
    return () => {
      connection.current = null;
      bridge.dispose();
    };
  }, [channel, ownerId, portfolioId]);
  // A layout effect issues the request in the same commit as the edit. The
  // status then never reads "Preview up to date" while an older draft is
  // displayed; React 19 may defer passive effects until after the browser
  // yields, which left that window open.
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new graph revision re-projects the unchanged draft with the freshly fetched calendar.
  useLayoutEffect(() => {
    connection.current?.request((signal) => project(draft, page, signal));
  }, [draft, ownerId, images, graph, editing, pageKey]);
  // The page goes first, so the canvas waits for the case study's model
  // instead of showing the portfolio in between.
  useLayoutEffect(() => {
    connection.current?.page(shown);
  }, [shown]);
  useEffect(() => {
    if (heading && shownPath.current !== "/")
      connection.current?.page(shownPath.current, {
        index: heading.index,
        reveal: heading.instant ? "instant" : "smooth",
      });
  }, [heading]);
  useEffect(() => {
    connection.current?.select(selection, canvasActions);
  }, [selection, canvasActions]);
  useEffect(() => {
    if (reveal)
      connection.current?.select(
        reveal.selection,
        showActions.current,
        reveal.instant ? "instant" : "smooth",
      );
  }, [reveal]);
  useEffect(() => {
    if (fields) connection.current?.fields(fields);
  }, [fields]);
  useEffect(() => {
    if (focusField) connection.current?.focus(focusField.path);
  }, [focusField]);
  useEffect(() => {
    if (scheme && scheme !== reported.current)
      connection.current?.scheme(scheme);
  }, [scheme]);
  // The shell fits the real 1120 px or 390 px viewport to the canvas.
  const stage = useRef<HTMLElement>(null);
  const [fit, setFit] = useState({ scale: 1, height: 0 });
  useLayoutEffect(() => {
    const element = stage.current;
    if (!shell || !element) return;
    const measure = () => {
      const style = getComputedStyle(element);
      const inner =
        element.clientWidth -
        Number.parseFloat(style.paddingLeft) -
        Number.parseFloat(style.paddingRight);
      const height =
        element.clientHeight -
        Number.parseFloat(style.paddingTop) -
        Number.parseFloat(style.paddingBottom);
      // A zero-width canvas would divide by zero and give the frame an
      // infinite layout height while it is being measured.
      const scale = inner > 0 ? Math.min(1, inner / FRAME_WIDTH[width]) : 1;
      setFit({ scale, height: Math.max(0, height / scale) });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [shell, width]);
  const status = (
    <span
      role="status"
      className={shell ? "wb-visually-hidden" : undefined}
      data-preview-state={state.kind}
      data-preview-sequence={state.requested}
      data-preview-displayed={state.displayed ?? ""}
    >
      {state.kind === "displayed"
        ? "Preview up to date"
        : state.kind === "rejected"
          ? state.displayed === null
            ? "Preview unavailable. Reopen the editor to try again."
            : "Preview could not refresh. Your last displayed version remains."
          : "Updating preview..."}
    </span>
  );
  // Until the first draft shows, the frame is blank. A failed first load
  // leaves the status message instead of a placeholder that never resolves.
  const waiting = state.displayed === null && state.kind !== "rejected";
  if (shell)
    return (
      <section
        className="editor-canvas"
        aria-label={label}
        data-device={width}
        ref={stage}
      >
        {status}
        <div
          className="editor-canvas-fit"
          style={{
            width: FRAME_WIDTH[width] * fit.scale,
            height: fit.height * fit.scale || undefined,
          }}
        >
          <iframe
            ref={frame}
            title="Your private portfolio preview"
            src={`${documentUrl}#channel=${encodeURIComponent(channel)}${editing ? "&edit=1" : ""}`}
            className="editor-canvas-frame"
            style={{
              width: FRAME_WIDTH[width],
              height: fit.height || undefined,
              transform: fit.scale < 1 ? `scale(${fit.scale})` : undefined,
            }}
            sandbox="allow-scripts allow-same-origin allow-downloads"
          />
          {waiting && (
            <PreviewSkeleton
              style={{
                width: FRAME_WIDTH[width],
                height: fit.height || undefined,
                transform: fit.scale < 1 ? `scale(${fit.scale})` : undefined,
              }}
            />
          )}
        </div>
      </section>
    );
  return (
    <section className="editor-preview" aria-label={label}>
      <div className="editor-preview-toolbar">
        <fieldset className="editor-width-controls" aria-label="Preview width">
          <button
            type="button"
            aria-pressed={width === "desktop"}
            onClick={() => setWidth("desktop")}
          >
            Desktop
          </button>
          <button
            type="button"
            aria-pressed={width === "mobile"}
            onClick={() => setWidth("mobile")}
          >
            Mobile
          </button>
        </fieldset>
        <a
          className="editor-full-preview-link"
          href="/preview"
          target="_blank"
          rel="noopener"
        >
          Open full-page preview (saved draft)
        </a>
        {status}
      </div>
      {/* The stage scrolls a child wider or taller than the space, so it is
          keyboard reachable for scrolling. */}
      <section
        className="editor-preview-stage"
        aria-label="Preview area"
        // biome-ignore lint/a11y/noNoninteractiveTabindex: a scrollable region must be focusable for keyboard scrolling.
        tabIndex={0}
      >
        <iframe
          ref={frame}
          title="Your private portfolio preview"
          src={`${documentUrl}#channel=${encodeURIComponent(channel)}`}
          className={`editor-preview-frame editor-preview-${width}`}
          sandbox="allow-scripts allow-same-origin allow-downloads"
        />
      </section>
    </section>
  );
}

// The portfolio page the editor builds: header and navigation, the profile
// card with its cover, avatar, actions, name, links and bio, then Skills and
// a project card. It is laid out at the frame's real width and scaled the
// same way, so it lines up with the page that replaces it.
function PreviewSkeleton({ style }: { style: CSSProperties }) {
  const block = (shape: string, key?: number) => (
    <span key={key} className="preview-skeleton-block" data-shape={shape} />
  );
  return (
    <div className="preview-skeleton" aria-hidden="true" style={style}>
      <div className="preview-skeleton-header">
        {block("brand")}
        <div className="preview-skeleton-nav">
          {[0, 1, 2, 3].map((key) => block("nav", key))}
        </div>
      </div>
      <div className="preview-skeleton-profile">
        {block("cover")}
        <div className="preview-skeleton-identity">
          {block("avatar")}
          <div className="preview-skeleton-actions">
            {block("button")}
            {block("button")}
          </div>
        </div>
        {block("name")}
        <div className="preview-skeleton-links">
          {[0, 1, 2, 3].map((key) => block("chip", key))}
        </div>
        {block("bio")}
        {block("meta")}
      </div>
      <div className="preview-skeleton-section">
        {block("heading")}
        {block("line")}
      </div>
      <div className="preview-skeleton-section">
        {block("heading")}
        <div className="preview-skeleton-project">
          {block("shot")}
          <div className="preview-skeleton-project-text">
            {block("project-title")}
            {block("line")}
            {block("line-short")}
            {block("tag")}
            {block("label")}
            {block("line-short")}
          </div>
        </div>
      </div>
    </div>
  );
}
