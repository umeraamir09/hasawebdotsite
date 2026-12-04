import type { ReactNode } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { applyAppearance, clearAppearance } from "./appearance";
import { withAppearanceTransition } from "./appearance-motion";
import { EditingContext, type FieldEditing } from "./editable";
import { pagePathSchema } from "./frames";
import {
  type CanvasModel,
  modelAssetUrls,
  type PortfolioModel,
  type PreviewPageModel,
  parseCanvasModel,
  parsePreviewPageModel,
  previewPageAssetUrls,
  profileAssetUrls,
} from "./model";
import {
  layoutModel,
  Portfolio,
  PortfolioCaseStudy,
  PortfolioLayout,
  PortfolioPage,
  PortfolioProfile,
} from "./portfolio";
import { fieldEditing } from "./preview-fields";
import { installSite, type ModeStore, type VisitorMode } from "./site";

export type PreviewOptions = { assetOrigins: readonly string[] };
function trustedModel(
  input: unknown,
  options: PreviewOptions,
): CanvasModel | undefined {
  const model = parseCanvasModel(input);
  if (!model) return undefined;
  const urls = [
    ...profileAssetUrls(model.profile),
    ...modelAssetUrls(model.components),
    ...(model.page ? previewPageAssetUrls(model.page.page) : []),
  ];
  if (urls.some((url) => !options.assetOrigins.includes(new URL(url).origin)))
    return undefined;
  return model;
}
function trustedPage(
  input: unknown,
  options: PreviewOptions,
): PreviewPageModel | undefined {
  const parsed = parsePreviewPageModel(input);
  if (!parsed) return undefined;
  const urls = [
    ...profileAssetUrls(parsed.model.profile),
    ...modelAssetUrls(parsed.model.components),
    ...previewPageAssetUrls(parsed.page),
  ];
  if (urls.some((url) => !options.assetOrigins.includes(new URL(url).origin)))
    return undefined;
  return parsed;
}
type Mountable = { model: PortfolioModel; node: ReactNode };
// Both mounts share this lifecycle: strict parsing, appearance attributes,
// one React root and the same `installSite` behavior as published pages.
function mountDocument(
  element: HTMLElement,
  initial: unknown,
  parse: (input: unknown) => Mountable | undefined,
  store: (savedMode: () => string | undefined) => ModeStore & { reset(): void },
  afterRender: () => void = () => {},
) {
  const validated = parse(initial);
  if (!validated) throw new Error("Invalid display model");
  const root = createRoot(element);
  const documentElement = element.ownerDocument.documentElement;
  let disposed = false;
  let cleanup = () => {};
  let savedMode: string | undefined;
  // The appearance last applied, so only a real theme, font or mode change
  // fades; an edit to content leaves it alone.
  let shown: string | undefined;
  const modes = store(() => savedMode);
  const update = (input: unknown): boolean => {
    if (disposed) return false;
    const next = parse(input);
    if (!next) return false;
    cleanup();
    const mode = next.model.appearance?.colorMode ?? "system";
    // A toggle lasts until the owner's saved mode changes.
    if (savedMode !== undefined && mode !== savedMode) modes.reset();
    savedMode = mode;
    const appearance = JSON.stringify(next.model.appearance ?? null);
    if (shown !== undefined && shown !== appearance)
      withAppearanceTransition(documentElement, () =>
        applyAppearance(documentElement, next.model.appearance),
      );
    else applyAppearance(documentElement, next.model.appearance);
    shown = appearance;
    flushSync(() => root.render(next.node));
    afterRender();
    cleanup = installSite(element, { store: modes });
    return true;
  };
  update(initial);
  return {
    update,
    dispose() {
      if (!disposed) {
        disposed = true;
        cleanup();
        root.unmount();
        clearAppearance(documentElement);
        delete documentElement.dataset.colorMode;
      }
    },
  };
}
// The live preview keeps a toggle in memory. It survives content edits and
// is never stored.
function memoryStore(): ModeStore & { reset(): void } {
  let explicit: VisitorMode | undefined;
  return {
    read: () => explicit,
    write: (mode) => {
      explicit = mode;
    },
    reset: () => {
      explicit = undefined;
    },
  };
}
// The editor iframe must not follow a page link out to the application. `/`
// stays on the portfolio and `/resume` shows that page, including after a
// later draft update. A case study page shows once the editor sends its
// content with the model. Other links, and modified clicks, keep their own
// action.
function previewPage(
  model: CanvasModel,
  path: string,
  editing: FieldEditing | undefined,
): { path: string; node: ReactNode } {
  const file = model.profile.resume;
  if (path === "/resume" && file?.state === "ready")
    return {
      path,
      node: (
        <PortfolioPage
          model={model}
          page={{ kind: "resume", file: { ...file } }}
        />
      ),
    };
  const open = model.page;
  if (open && open.path === path) {
    const { page } = open;
    return {
      path,
      node: (
        <EditingContext value={editing ?? null}>
          <PortfolioLayout layout={layoutModel(model, path)}>
            <PortfolioProfile profile={model.profile} />
            <PortfolioCaseStudy
              title={page.title}
              document={page.body}
              index={page.index}
              body={{ componentId: open.componentId, entryId: open.entryId }}
              images={(id, alt) => {
                const image = page.images[id];
                return image?.state === "ready"
                  ? { state: "ready", url: image.url, alt }
                  : { state: "unavailable" };
              }}
            />
          </PortfolioLayout>
        </EditingContext>
      ),
    };
  }
  return { path: "/", node: <Portfolio model={model} editing={editing} /> };
}
const CASE_STUDY_PATH = /^\/projects\/[a-z0-9]+(?:-[a-z0-9]+)*$/;
export function mountPreview(
  element: HTMLElement,
  model: PortfolioModel,
  options: PreviewOptions & {
    // The editor's canvas marks its editable fields. Setup Review does not.
    editing?: boolean | undefined;
  },
) {
  // The page the preview should show, and the one it shows. A case study
  // waits for the editor to send its content.
  let wanted = "/";
  let shown = "/";
  let current: CanvasModel = model;
  const listeners = new Set<(path: string) => void>();
  const mounted = mountDocument(
    element,
    model,
    (input) => {
      const next = trustedModel(input, options);
      if (!next) return undefined;
      current = next;
      const page = previewPage(
        next,
        wanted,
        options.editing ? fieldEditing : undefined,
      );
      if (!CASE_STUDY_PATH.test(wanted)) wanted = page.path;
      if (page.path !== shown) {
        shown = page.path;
        element.ownerDocument.documentElement.scrollTop = 0;
      }
      return { model: next, node: page.node };
    },
    () => memoryStore(),
  );
  const show = (next: string) => {
    if (wanted === next) return;
    wanted = next;
    mounted.update(current);
  };
  const onClick = (event: MouseEvent) => {
    if (
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey ||
      event.defaultPrevented
    )
      return;
    if (!(event.target instanceof Element)) return;
    const anchor = event.target.closest("a");
    if (!anchor || anchor.target) return;
    const href = anchor.getAttribute("href") ?? "";
    const page = href === "/" || href === "/resume";
    if (!page && !CASE_STUDY_PATH.test(href)) return;
    event.preventDefault();
    // The editor opens a case study: it owns which one is open.
    if (page) show(href);
    for (const listener of listeners) listener(href);
  };
  element.addEventListener("click", onClick);
  return {
    update: mounted.update,
    // The editor opens a page, such as a case study or the portfolio.
    show,
    // A page link the owner followed in the preview.
    listen(listener: (path: string) => void) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    dispose() {
      listeners.clear();
      element.removeEventListener("click", onClick);
      mounted.dispose();
    },
  };
}
export type PreviewPageOptions = PreviewOptions & {
  // Where the preview mounts its pages, such as `/preview`. Page links point
  // there instead of at the published site's root-relative paths.
  pageBase: string;
  // Tab-scoped storage for the visitor toggle, so the choice follows the
  // owner across preview pages like the published origin storage does.
  storage?: Pick<Storage, "getItem" | "setItem" | "removeItem"> | undefined;
};
const MODE_KEY = "hasaweb-preview-color-mode";
function sessionStore(
  storage: PreviewPageOptions["storage"],
  savedMode: () => string | undefined,
): ModeStore & { reset(): void } {
  const memory = memoryStore();
  return {
    read() {
      try {
        const stored = storage?.getItem(MODE_KEY);
        if (stored) {
          const [saved, mode] = stored.split(":");
          if (saved === savedMode() && (mode === "light" || mode === "dark"))
            return mode;
        }
      } catch {
        // Fall back to the in-memory choice.
      }
      return memory.read();
    },
    write(mode) {
      memory.write(mode);
      try {
        storage?.setItem(MODE_KEY, `${savedMode()}:${mode}`);
      } catch {
        // The toggle still works for this page.
      }
    },
    reset() {
      memory.reset();
      try {
        storage?.removeItem(MODE_KEY);
      } catch {
        // Nothing stored to reset.
      }
    },
  };
}
/**
 * Mounts one full-page preview document: the published page types, rendered
 * from the saved draft. Page links are rewritten under `pageBase`.
 */
export function mountPreviewPage(
  element: HTMLElement,
  input: PreviewPageModel,
  options: PreviewPageOptions,
) {
  const pageBase = options.pageBase.replace(/\/$/, "");
  return mountDocument(
    element,
    input,
    (value) => {
      const next = trustedPage(value, options);
      return (
        next && {
          model: next.model,
          node: <PortfolioPage model={next.model} page={next.page} />,
        }
      );
    },
    (savedMode) => sessionStore(options.storage, savedMode),
    () => {
      for (const link of element.querySelectorAll<HTMLAnchorElement>(
        "a.pf-page-link",
      )) {
        // Header and profile links can carry a section fragment (/#contact).
        const [path = "", fragment] = (link.getAttribute("href") ?? "").split(
          "#",
          2,
        );
        if (pagePathSchema.safeParse(path).success)
          link.setAttribute(
            "href",
            (path === "/" ? pageBase : pageBase + path) +
              (fragment === undefined ? "" : `#${fragment}`),
          );
      }
    },
  );
}
export type { CanvasField } from "./editable";
export type {
  CanvasFieldIssue,
  MountRichField,
  RichFieldEditor,
  RichFieldLoader,
} from "./preview-fields";
export type {
  PreviewAction,
  PreviewIdentity,
  PreviewOverlay,
  PreviewOverlayFactory,
  PreviewScheme,
  PreviewSelection,
  PreviewShortcut,
  PreviewState,
} from "./preview-transport";
export {
  attachPreviewReceiver as attachPreviewBridge,
  connectPreviewBridge,
  FIELD_TEXT_MAX,
  RICH_TEXT_JSON_MAX,
} from "./preview-transport";
