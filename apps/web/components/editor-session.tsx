"use client";

import type {
  CanvasField,
  PreviewAction,
  PreviewIdentity,
  PreviewScheme,
  PreviewSelection,
  PreviewShortcut,
} from "@hasaweb/components/browser";
import { isCaseStudyField } from "@hasaweb/components/editable";
import {
  caseStudyPath,
  type DraftDoc,
  type PublicationIssue,
  type PublishedCaseStudy,
} from "@hasaweb/schema";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { useStore } from "zustand";
import { watchAccountDeletion } from "../lib/account-deletion";
import { privateImageUrl, uploadImage } from "../lib/assets/browser";
import {
  createDraftController,
  type DraftController,
} from "../lib/draft/controller";
import { getAt } from "../lib/draft/planner";
import {
  createRecoveryCoordinator,
  type RecoveryCoordinator,
} from "../lib/draft/recovery-coordinator";
import { canRetrySave, draftStatusLabels } from "../lib/draft/status-labels";
import type { FieldPath } from "../lib/draft/types";
import {
  applyCanvasEdit,
  canvasFieldIssues,
  canvasFieldOf,
} from "../lib/editor/canvas-fields";
import {
  caseStudyImageFits,
  readCaseStudyAddresses,
  syncCaseStudySlug,
} from "../lib/editor/case-studies";
import {
  moveEditorItem,
  removeEditorComponent,
} from "../lib/editor/components";
import { withdrawGraphAccess } from "../lib/editor/github-graph";
import { historyKey } from "../lib/editor/history-keys";
import { leaveEditor } from "../lib/editor/leave";
import {
  activeSelection,
  moveTarget,
  sectionLabel,
  sectionTitle,
} from "../lib/editor/sections";
import { shortcutKey } from "../lib/editor/shortcuts";
import { redoEdit, undoEdit } from "../lib/editor/undo";
import {
  siteHost,
  usePublicationSite,
} from "../lib/editor/use-publication-site";
import {
  clearLinkReturn,
  GRAPH_LINK,
  linkReturnNotice,
} from "../lib/sign-in-methods";
import { AccountDeleted } from "./account-deletion";
import { AccountOpening } from "./account-opening";
import { AppearanceControls } from "./appearance-controls";
import { CanvasFocus } from "./canvas-focus";
import { CaseStudyPanel, OpenCaseStudy } from "./case-study-controls";
import { DraftRecovery } from "./draft-recovery";
import { EditorFields } from "./editor-fields";
import { EditorPreview, type PreviewDevice } from "./editor-preview";
import { PageOutline } from "./page-outline";
import {
  type ChecklistRow,
  PublicationChecklist,
  PublicationCorrection,
  SitePill,
} from "./publication-checklist";
import { ReadinessMeter } from "./readiness-meter";
import { ComponentRemovalDialog } from "./section-removal-dialog";
import { SharingControls } from "./sharing-controls";
import { ShortcutsDialog } from "./shortcuts-dialog";
import { useRemovalToast } from "./use-removal-toast";
import {
  Button,
  Glyph,
  type GlyphName,
  IconButton,
  Popover,
  SegmentedControl,
  StatusPill,
  ToastProvider,
  useToast,
} from "./workbench";
import "./account-menu.css";
import "./editor.css";
import "./editor-shell.css";

export function EditorSession(props: {
  owner: PreviewIdentity;
  previewDocument: string;
  onReady?(recovery: RecoveryCoordinator): void;
  // The activated `/editor` route supplies sign-out; fixtures omit it.
  onSignOut?: () => Promise<void>;
}) {
  return <Session key={JSON.stringify(props.owner)} {...props} />;
}
function Session({
  owner,
  previewDocument,
  onReady,
  onSignOut,
}: Parameters<typeof EditorSession>[0]) {
  const readyCallback = useRef(onReady);
  readyCallback.current = onReady;
  const [scope] = useState(owner);
  const [recovery, setRecovery] = useState<RecoveryCoordinator | null>(null);
  const [deleted, setDeleted] = useState(false);
  useEffect(() => {
    let active = true;
    const options = { ...scope, context: "content" as const };
    const controller = createDraftController(options);
    const coordinator = createRecoveryCoordinator({ ...options, controller });
    setRecovery(coordinator);
    void controller
      .initialize()
      .catch(() => {})
      .finally(() => {
        if (active) readyCallback.current?.(coordinator);
      });
    // Phase 49: another tab deleted this account. Stop writing at once; the
    // owner tombstone refuses anything still in flight.
    const stopWatching = watchAccountDeletion(scope.ownerId, () => {
      void coordinator.dispose();
      setDeleted(true);
    });
    return () => {
      active = false;
      stopWatching();
      void coordinator.dispose();
    };
  }, [scope]);
  if (deleted) return <AccountDeleted elsewhere />;
  if (!recovery) return <AccountOpening label="Opening your editor..." />;
  return (
    <ToastProvider>
      <Workspace
        recovery={recovery}
        owner={scope}
        previewDocument={previewDocument}
        onSignOut={onSignOut}
      />
    </ToastProvider>
  );
}
type ScopeProps = {
  recovery: RecoveryCoordinator;
  owner: PreviewIdentity;
  previewDocument: string;
  onSignOut?: (() => Promise<void>) | undefined;
};
// The project whose case study the canvas shows, while it has one.
function caseStudyEntry(
  draft: DraftDoc,
  page: { componentId: string; entryId: string },
) {
  const component = draft.components.find(
    (item) => item.id === page.componentId,
  );
  const entry =
    component?.type === "projects"
      ? component.data.entries.find((item) => item.id === page.entryId)
      : undefined;
  return entry?.caseStudy ? entry : undefined;
}
function Workspace(props: ScopeProps) {
  const recoveryState = useStore(props.recovery.store);
  return <Scope key={recoveryState.controller.scopeKey} {...props} />;
}
function Scope({ recovery, owner, previewDocument, onSignOut }: ScopeProps) {
  const recoveryState = useStore(recovery.store);
  const controller = recoveryState.controller;
  const state = useStore(controller.store);
  const compact = useCompact();
  const toast = useToast();
  const removed = useRemovalToast(controller);
  const [selection, setSelection] = useState<PreviewSelection>({
    kind: "profile",
  });
  // The case study the canvas shows, by its project. Null is the portfolio.
  const [casePage, setCasePage] = useState<{
    componentId: string;
    entryId: string;
  } | null>(null);
  const casePageRef = useRef(casePage);
  casePageRef.current = casePage;
  // Another page the owner followed in the canvas, such as /resume.
  const [canvasPath, setCanvasPath] = useState("/");
  // The outline's heading to scroll the canvas to.
  const [heading, setHeading] = useState<{
    index: number;
    instant: boolean;
  } | null>(null);
  // Case study images uploaded in this editor. A body edit from the canvas
  // may add only these, or images the body already has.
  const uploadedImages = useRef(new Set<string>());
  // A GitHub link started from the graph section returns to
  // `/editor?account=…&github=link`: success shows as the connected graph,
  // and a failure as the section's alert. Other links return to Settings.
  const [graphReturn] = useState(() =>
    typeof location !== "undefined" &&
    new URLSearchParams(location.search).get(GRAPH_LINK.param) ===
      GRAPH_LINK.value
      ? linkReturnNotice(location.search, "GitHub")
      : null,
  );
  // Cleared after the graph section's own effects have read the return.
  useEffect(() => {
    if (graphReturn) clearLinkReturn();
  }, [graphReturn]);
  const githubNotice = graphReturn?.kind === "error" ? graphReturn.text : "";
  // Reload can restore a scroll offset from the last visit. The shell is the
  // viewport, so that offset would slide it up over the page background.
  useEffect(() => {
    const previous = history.scrollRestoration;
    history.scrollRestoration = "manual";
    window.scrollTo(0, 0);
    return () => {
      history.scrollRestoration = previous;
    };
  }, []);
  const [panel, setPanel] = useState<Panel>("build");
  // Build shows the page outline or one section's editor under a back
  // header (Figma 409:2175). The editor opens on the page outline.
  const [view, setView] = useState<BuildView>("page");
  // On a phone or tablet the preview comes first; the outline, editors and
  // the Style and Share panels open as a bottom sheet over it.
  const [sheet, setSheet] = useState(false);
  const [docked, setDocked] = useState(false);
  const [deviceChoice, setDevice] = useState<PreviewDevice | null>(null);
  const device = deviceChoice ?? (compact ? "mobile" : "desktop");
  const [scheme, setScheme] = useState<PreviewScheme | null>(null);
  const [publishOpen, setPublishOpen] = useState(false);
  const [adding, setAdding] = useState(false);
  const [help, setHelp] = useState(false);
  const [issueCount, setIssueCount] = useState(0);
  const [readiness, setReadiness] = useState<{
    rows: ChecklistRow[];
    hasMoreIssues: boolean;
  } | null>(null);
  // The saved draft differs from the live site, or nothing is live yet.
  const [changed, setChanged] = useState(false);
  const site = usePublicationSite(controller);
  const [removing, setRemoving] = useState<string | null>(null);
  // The list row a canvas issue points at, opened beside the canvas field.
  const [openRow, setOpenRow] = useState<string | null>(null);
  const [correction, setCorrection] = useState<{
    issue: PublicationIssue;
    componentId: string | null;
    target: FieldPath;
  } | null>(null);
  const [publicationKey, setPublicationKey] = useState("");
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState("");
  const panelRef = useRef<HTMLElement>(null);
  const publishRef = useRef<HTMLElement>(null);
  const publishTrigger = () =>
    document.querySelector<HTMLElement>('[aria-controls="editor-publish"]');
  // The Publish popover closes on a click outside it. Dialogs it opens, such
  // as the crop dialog, count as inside.
  useEffect(() => {
    if (!publishOpen) return;
    publishRef.current?.focus({ preventScroll: true });
    const close = (event: PointerEvent) => {
      if (
        event.target instanceof Element &&
        !event.target.closest(
          "#editor-publish, [aria-controls='editor-publish'], [role=dialog], dialog",
        )
      )
        setPublishOpen(false);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [publishOpen]);
  async function signOut() {
    if (!onSignOut || signingOut) return;
    setSigningOut(true);
    setSignOutError("");
    try {
      await onSignOut();
    } catch {
      setSigningOut(false);
      setSignOutError(
        "We couldn't sign you out. Check your connection and retry sign-out.",
      );
    }
  }
  const draft = state.working;
  // The open case study, while its project still has one.
  const openEntry =
    casePage && draft ? caseStudyEntry(draft, casePage) : undefined;
  const caseOpen = openEntry ? casePage : null;
  useEffect(() => {
    if (casePage && !caseOpen) setCasePage(null);
  }, [casePage, caseOpen]);
  const addressPath = openEntry?.caseStudy
    ? caseStudyPath(openEntry.caseStudy.slug)
    : canvasPath === "/"
      ? ""
      : canvasPath;
  // A save that fails also shows in the top bar; the toast tells the owner
  // when they are looking at the page.
  const lastStatus = useRef(state.status);
  useEffect(() => {
    if (lastStatus.current !== state.status && state.status === "failed")
      toast({ message: "Couldn't save your changes", tone: "error" });
    lastStatus.current = state.status;
  }, [state.status, toast]);
  const active = activeSelection(draft, selection);
  const selected =
    active.kind === "component"
      ? draft?.components.find((component) => component.id === active.id)
      : undefined;
  const activeLabel = selected ? sectionLabel(selected) : "Profile";
  const disabled =
    state.suspended ||
    Boolean(recoveryState.review) ||
    recoveryState.busy ||
    !draft ||
    state.error === "owner_changed";
  // Ctrl/Cmd+Z undoes and Shift+Ctrl/Cmd+Z redoes the last draft change.
  // The preview forwards the same keys. A blur ends the typing step.
  const replay = useRef<(direction: "undo" | "redo") => void>(() => {});
  replay.current = (direction) => {
    if (disabled) return;
    void (direction === "undo" ? undoEdit(controller) : redoEdit(controller));
  };
  useEffect(() => {
    const keys = (event: KeyboardEvent) => {
      if (document.querySelector("dialog[open], [aria-modal=true]")) return;
      const direction = historyKey(event);
      if (!direction) return;
      event.preventDefault();
      replay.current(direction);
    };
    const blur = () => controller.history.seal();
    document.addEventListener("keydown", keys);
    document.addEventListener("focusout", blur);
    return () => {
      document.removeEventListener("keydown", keys);
      document.removeEventListener("focusout", blur);
    };
  }, [controller]);
  const sheetOpen = compact && sheet;
  function openPanel(next: Panel, nextView?: BuildView) {
    setPanel(next);
    if (nextView) setView(nextView);
    if (compact) {
      setSheet(true);
      setPublishOpen(false);
    }
  }
  // The canvas edits the text it shows. A phone closes the sheet first, so
  // the field is in view under the keyboard.
  const [focusField, setFocusField] = useState<{ path: CanvasField } | null>(
    null,
  );
  function focusCanvas(path: CanvasField) {
    if (compact) {
      setSheet(false);
      setDocked(true);
    }
    setFocusField({ path });
  }
  const issuesKey = JSON.stringify(canvasFieldIssues(state));
  const canvasFields = useMemo(
    () => ({ editable: !disabled, issues: JSON.parse(issuesKey) }),
    [disabled, issuesKey],
  );
  // A project title edit moves an unpublished case study's address with it.
  // The live addresses come from the server once per Publish.
  const caseStudyAddresses = useRef<{
    key: string;
    list: Promise<PublishedCaseStudy[]>;
  } | null>(null);
  function editCanvas(path: CanvasField, value: string) {
    if (disabled) return;
    // On a phone the dock offers Edit for the section being typed in.
    if (compact && !casePageRef.current) setDocked(true);
    const field = applyCanvasEdit(
      controller,
      path,
      value,
      uploadedImages.current,
    );
    const [, component, , collection, entry, key] = field ?? [];
    if (
      typeof component !== "object" ||
      collection !== "entries" ||
      typeof entry !== "object" ||
      key !== "title"
    )
      return;
    const project = controller.store
      .getState()
      .working?.components.find((item) => item.id === component.id);
    if (
      project?.type !== "projects" ||
      !project.data.entries.find((item) => item.id === entry.id)?.caseStudy
    )
      return;
    if (caseStudyAddresses.current?.key !== publicationKey)
      caseStudyAddresses.current = {
        key: publicationKey,
        list: readCaseStudyAddresses(controller),
      };
    const pending = caseStudyAddresses.current;
    pending.list
      .then((list) =>
        syncCaseStudySlug(controller, component.id, entry.id, list),
      )
      .catch(() => {
        // Read the addresses again on the next title edit.
        if (caseStudyAddresses.current === pending)
          caseStudyAddresses.current = null;
      });
  }
  function openIssue(issue: PublicationIssue) {
    setPublishOpen(false);
    // Entry ids instead of positions, so the target survives a reorder.
    const fieldTarget: FieldPath = issue.path.map((part, position) => {
      const value =
        typeof part === "number"
          ? getAt(draft, issue.path.slice(0, position + 1))
          : undefined;
      return value &&
        typeof value === "object" &&
        "id" in value &&
        typeof value.id === "string"
        ? { id: value.id }
        : part;
    });
    // Text that the canvas shows is fixed in the canvas.
    const canvas = draft ? canvasFieldOf(draft, fieldTarget) : null;
    if (canvas) {
      const [root, component, , , entry] = fieldTarget;
      // A case study body is on its own page; anything else is on the
      // portfolio.
      if (
        isCaseStudyField(canvas) &&
        typeof component === "object" &&
        typeof entry === "object"
      )
        showCaseStudy(component.id, entry.id);
      else showPortfolio();
      setCorrection(null);
      setOpenRow(correctionItem(fieldTarget));
      setSelection(
        root === "components" && typeof component === "object"
          ? { kind: "component", id: component.id }
          : { kind: "profile" },
      );
      setPanel("build");
      if (!compact) setView("edit");
      focusCanvas(canvas);
      return;
    }
    const target =
      issue.path[0] === "seo" || issue.path[0] === "requestedSubdomain"
        ? "share"
        : issue.path[0] === "appearance"
          ? "style"
          : "build";
    openPanel(target, target === "build" ? "edit" : undefined);
    const index =
      issue.path[0] === "components" && typeof issue.path[1] === "number"
        ? issue.path[1]
        : null;
    const component = index === null ? undefined : draft?.components[index];
    setSelection(
      component ? { kind: "component", id: component.id } : { kind: "profile" },
    );
    if (
      (issue.code === "catalog" && issue.path[0] !== "appearance") ||
      component ||
      issue.path[1] === "faceReveal" ||
      issue.path[0] === "seo"
    )
      setCorrection({
        issue,
        componentId: component?.id ?? null,
        target: fieldTarget,
      });
    else {
      setCorrection(null);
      requestAnimationFrame(() => {
        const key =
          issue.path[0] === "requestedSubdomain"
            ? "address"
            : issue.path[0] === "links"
              ? "links"
              : String(issue.path[1]);
        const control = document.querySelector<HTMLElement>(
          `[data-publication-field="${key}"]`,
        );
        const scroller = control?.closest(".editor-panel, .editor-publish");
        if (control && scroller instanceof HTMLElement) {
          const next =
            control.getBoundingClientRect().top -
            scroller.getBoundingClientRect().top +
            scroller.scrollTop -
            (scroller.clientHeight - control.offsetHeight) / 2;
          scroller.scrollTo({ top: next });
        }
        (
          control?.querySelector<HTMLElement>("input,textarea,button") ??
          control
        )?.focus({ preventScroll: true });
        if (control) {
          control.dataset.readinessFlash = "";
          setTimeout(() => delete control.dataset.readinessFlash, 1400);
        }
      });
    }
  }
  // Moves focus to the new view's first control: the back button of an
  // editor, or the selected outline row. A field focused before the next
  // frame keeps focus, so keys typed into it are not sent to the button.
  function focusView(next: BuildView) {
    requestAnimationFrame(() => {
      if (document.activeElement?.matches("input, textarea, select")) return;
      panelRef.current
        ?.querySelector<HTMLElement>(
          next === "edit"
            ? ".editor-section-editor .editor-panel-header button"
            : '.page-outline [aria-current="true"]',
        )
        ?.focus();
    });
  }
  const [reveal, setReveal] = useState<{
    selection: PreviewSelection;
    instant: boolean;
  } | null>(null);
  function showCaseStudy(componentId: string, entryId: string) {
    setCasePage({ componentId, entryId });
    setCanvasPath("/");
    setSelection({ kind: "component", id: componentId });
    setHeading(null);
  }
  function showPortfolio() {
    setCasePage(null);
    setCanvasPath("/");
  }
  // "Write case study" in a project row: the page fills the canvas, and the
  // panel shows its outline. A phone closes the sheet to show the page.
  function openCaseStudy(componentId: string, entryId: string) {
    showCaseStudy(componentId, entryId);
    setPanel("build");
    setDocked(false);
    if (compact) setSheet(false);
  }
  // Back to the portfolio, with the project's section selected.
  function leaveCaseStudy() {
    const open = casePageRef.current;
    showPortfolio();
    if (!open) return;
    const section: PreviewSelection = {
      kind: "component",
      id: open.componentId,
    };
    setSelection(section);
    setReveal({ selection: section, instant: true });
    setPanel("build");
    if (!compact) setView("edit");
  }
  // A page link the owner followed in the canvas.
  function followPage(path: string) {
    if (path === "/") {
      if (casePageRef.current) leaveCaseStudy();
      else setCanvasPath("/");
      return;
    }
    if (path === "/resume") {
      setCasePage(null);
      setCanvasPath(path);
      return;
    }
    const current = controller.store.getState().working;
    for (const component of current?.components ?? []) {
      if (component.type !== "projects") continue;
      const entry = component.data.entries.find(
        (item) => item.caseStudy && caseStudyPath(item.caseStudy.slug) === path,
      );
      if (entry) {
        openCaseStudy(component.id, entry.id);
        return;
      }
    }
  }
  // An image for the open case study, through the private upload path. It
  // is offered to the canvas only if one more image fits the draft, so the
  // canvas never inserts one that would not.
  async function uploadCaseImage(file: Blob): Promise<string> {
    const open = casePageRef.current;
    if (!open || disabled)
      throw new Error("Open the case study to add images.");
    const key = `case-study:canvas:${crypto.randomUUID()}`;
    controller.store.setState((current) => ({
      pendingImages: { ...current.pendingImages, [key]: true },
    }));
    try {
      const assetId = await uploadImage({
        blob: file,
        purpose: "case_study",
        ownerId: controller.identity.ownerId,
        signal: AbortSignal.timeout(60_000),
        onProgress: () => {},
      });
      const current = controller.store.getState().working;
      if (
        casePageRef.current?.componentId !== open.componentId ||
        casePageRef.current.entryId !== open.entryId
      )
        throw new Error("The case study closed. Open it and retry.");
      if (
        !current ||
        !caseStudyImageFits(current, open.componentId, open.entryId, assetId)
      )
        throw new Error(
          "The image is ready but cannot fit in your draft. Shorten content and retry.",
        );
      uploadedImages.current.add(assetId);
      toast({ message: "Image uploaded" });
      return assetId;
    } catch (cause) {
      toast({
        message:
          cause instanceof Error && cause.message
            ? cause.message
            : "Upload failed",
        tone: "error",
      });
      throw cause;
    } finally {
      controller.store.setState((current) => ({
        pendingImages: { ...current.pendingImages, [key]: false },
      }));
    }
  }
  const choose = (value: PreviewSelection, from: SelectSource) => {
    if (
      value.kind === "component" &&
      !controller.store
        .getState()
        .working?.components.some((component) => component.id === value.id)
    )
      return;
    setSelection(value);
    setPanel("build");
    if (from === "keyboard") return;
    // The canvas already shows what the owner clicked. A phone hides the
    // preview behind the sheet, so it jumps there before the sheet closes.
    if (from !== "canvas") setReveal({ selection: value, instant: compact });
    if (compact && from === "canvas") {
      // A case study page has no section actions.
      if (!casePageRef.current) setDocked(true);
      return;
    }
    openPanel("build", "edit");
    if (from === "outline") focusView("edit");
    else if (from === "canvas")
      requestAnimationFrame(() => panelRef.current?.scrollTo({ top: 0 }));
  };
  function act(action: PreviewAction, id: string) {
    const current = controller.store.getState().working;
    if (disabled || !current?.components.some((item) => item.id === id)) return;
    if (action === "remove") {
      setRemoving(id);
      return;
    }
    const target = moveTarget(
      current.components.map((item) => item.id),
      id,
      action,
    );
    if (target) moveEditorItem(controller, id, target);
  }
  // GitHub consent returns to `/editor?github=consent`, and a GitHub sign-in
  // linked from the graph to `/editor?…&github=link`. Open the graph section
  // once the draft is loaded so it connects and reports the outcome.
  const consentReturn = useRef(
    typeof location !== "undefined" &&
      ["consent", GRAPH_LINK.value].includes(
        new URLSearchParams(location.search).get("github") ?? "",
      ),
  );
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs once when the draft first loads after the consent return.
  useEffect(() => {
    if (!consentReturn.current || !draft) return;
    consentReturn.current = false;
    const url = new URL(location.href);
    url.searchParams.delete("github");
    history.replaceState(history.state, "", url);
    const graph = draft.components.find((item) => item.type === "github");
    if (graph) choose({ kind: "component", id: graph.id }, "checklist");
  }, [draft]);
  // The sheet is modal: focus moves in when it opens and returns to the
  // control that opened it when it closes.
  const opener = useRef<HTMLElement | null>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: moving between the outline, an editor and a panel inside the open sheet moves focus to the new content.
  useEffect(() => {
    if (!sheetOpen) return;
    if (!opener.current && document.activeElement instanceof HTMLElement)
      opener.current = document.activeElement;
    const element = panelRef.current;
    if (element && !element.contains(document.activeElement))
      (
        element.querySelector<HTMLElement>(
          "button:not(:disabled), [href], input:not(:disabled), textarea:not(:disabled), select:not(:disabled), [tabindex]:not([tabindex='-1'])",
        ) ?? element
      ).focus();
  }, [sheetOpen, view, panel]);
  useEffect(() => {
    if (sheetOpen) return;
    const previous = opener.current;
    opener.current = null;
    if (previous?.isConnected) previous.focus();
  }, [sheetOpen]);
  const closeSheet = () => setSheet(false);
  // Keyboard shortcuts, from the page and forwarded from the preview.
  const run = useRef<(shortcut: PreviewShortcut) => void>(() => {});
  run.current = (shortcut) => {
    if (document.querySelector("dialog[open], [aria-modal=true]")) return;
    switch (shortcut) {
      case "build":
      case "style":
      case "share":
        setPublishOpen(false);
        openPanel(shortcut);
        break;
      case "add":
        if (disabled) break;
        setPublishOpen(false);
        openPanel("build", "page");
        setAdding(true);
        break;
      case "publish":
        setSheet(false);
        setPublishOpen(true);
        break;
      case "device":
        setDevice(device === "desktop" ? "mobile" : "desktop");
        break;
      case "help":
        setHelp(true);
        break;
      case "back":
        if (sheetOpen) break;
        if (publishOpen) {
          setPublishOpen(false);
          publishTrigger()?.focus();
        } else if (casePageRef.current) leaveCaseStudy();
        else if (panel === "build" && view === "edit") {
          setView("page");
          focusView("page");
        }
        break;
      case "up":
      case "down":
        if (selected) act(shortcut, selected.id);
        break;
    }
  };
  useEffect(() => {
    const keys = (event: KeyboardEvent) => {
      const shortcut = shortcutKey(event);
      if (!shortcut) return;
      event.preventDefault();
      run.current(shortcut);
    };
    document.addEventListener("keydown", keys);
    return () => document.removeEventListener("keydown", keys);
  }, []);
  const sheetClose = compact ? (
    <IconButton icon="x" label="Close" onClick={closeSheet} />
  ) : null;
  const removal = draft?.components.find((item) => item.id === removing);
  return (
    <main
      className="workbench owner-editor"
      data-layout={compact ? "compact" : "wide"}
      data-editor-scope={controller.scopeKey}
    >
      <header className="editor-topbar" inert={sheetOpen}>
        <div className="editor-topbar-start">
          <a className="editor-mark" href="/">
            {/* biome-ignore lint/performance/noImgElement: a fixed 32 px pixel sprite from public/landing/town. */}
            <img
              src="/landing/town/s_house.webp"
              alt=""
              width={32}
              height={32}
            />
            <span className="wb-visually-hidden">hasaweb.site home</span>
          </a>
          {caseOpen && (
            <IconButton
              icon="chevron-left"
              label="Back to portfolio"
              className="editor-page-back"
              onClick={leaveCaseStudy}
            />
          )}
          <button
            type="button"
            className="editor-address"
            onClick={() => openPanel("share")}
          >
            <span className="editor-address-name">
              {siteHost(site.site, draft?.requestedSubdomain) ?? "hasaweb.site"}
              {addressPath && (
                <span className="editor-address-path">{addressPath}</span>
              )}
            </span>
            <SitePill status={site.site?.status} />
            <Glyph name="chevron-down" size={14} />
          </button>
        </div>
        <div className="editor-canvas-controls">
          <SegmentedControl
            label="Preview device"
            size="s"
            value={device}
            onChange={setDevice}
            options={[
              { value: "desktop", label: "Desktop", icon: "monitor" },
              { value: "mobile", label: "Mobile", icon: "phone" },
            ]}
          />
          <span className="editor-canvas-divider" aria-hidden="true" />
          <IconButton
            icon={scheme === "dark" ? "moon" : "sun"}
            label="Dark preview"
            aria-pressed={scheme === "dark"}
            disabled={draft?.appearance.modeToggle === false}
            onClick={() => setScheme(scheme === "dark" ? "light" : "dark")}
          />
        </div>
        <div className="editor-topbar-end">
          {!compact && <SaveState controller={controller} />}
          <a
            className="wb-button editor-open-preview"
            data-kind="ghost"
            data-size="m"
            href="/preview"
            target="_blank"
            rel="noopener"
          >
            <Glyph name="arrow-up-right" size={16} />
            Preview
          </a>
          <ReadinessMeter
            readiness={readiness}
            draft={draft}
            disabled={disabled}
            onOpen={openIssue}
          />
          <Button
            kind={changed ? "accent" : "primary"}
            size={compact ? "s" : "m"}
            className="editor-publish-trigger"
            aria-expanded={publishOpen}
            aria-controls="editor-publish"
            aria-describedby={issueCount ? "editor-issue-count" : undefined}
            onClick={() => setPublishOpen(!publishOpen)}
          >
            Publish
            {issueCount > 0 && (
              <span className="editor-issue-count" id="editor-issue-count">
                {issueCount}
                <span className="wb-visually-hidden">
                  {issueCount === 1 ? " issue" : " issues"} to fix
                </span>
              </span>
            )}
          </Button>
        </div>
        {/* Stays mounted while closed so a running publication keeps
            reporting; it closes like a popover. */}
        <section
          id="editor-publish"
          ref={publishRef}
          tabIndex={-1}
          className="editor-publish"
          aria-label="Publish"
          hidden={!publishOpen}
          onKeyDown={(event) => {
            if (event.key !== "Escape" || event.defaultPrevented) return;
            setPublishOpen(false);
            publishTrigger()?.focus();
          }}
        >
          <PublicationChecklist
            controller={controller}
            disabled={disabled}
            open={publishOpen}
            site={site}
            onIssues={setIssueCount}
            onChanged={setChanged}
            onPublished={() => {
              setPublicationKey(crypto.randomUUID());
              const host = siteHost(
                site.site,
                controller.store.getState().working?.requestedSubdomain,
              );
              toast({
                message: host ? `you're live at ${host}` : "you're live",
              });
            }}
            onOpen={openIssue}
            onReadiness={setReadiness}
          />
        </section>
      </header>
      {compact && !sheetOpen && (
        <div className="editor-save-strip">
          <SaveState controller={controller} />
        </div>
      )}
      {signOutError && (
        <p className="editor-sign-out-error" role="alert">
          {signOutError}
        </p>
      )}
      {!compact && (
        <nav className="editor-rail" aria-label="Editor">
          <RailItems panel={panel} onPanel={setPanel} />
          <Account
            draft={draft}
            controller={controller}
            onSignOut={onSignOut ? () => void signOut() : undefined}
            signingOut={signingOut}
            onShortcuts={() => setHelp(true)}
          />
        </nav>
      )}
      {compact && (
        <div className="editor-notices" inert={sheetOpen}>
          <DraftRecovery recovery={recovery} />
        </div>
      )}
      {compact && sheetOpen && (
        <div className="editor-scrim" aria-hidden="true" onClick={closeSheet} />
      )}
      {/* The sheet is modal through `inert` on everything behind it, so the
          crop and removal dialogs inside it stay the only dialogs. */}
      <section
        ref={panelRef}
        className="editor-panel"
        aria-label={panelLabels[panel]}
        hidden={compact && !sheet}
        tabIndex={compact ? -1 : undefined}
        onKeyDown={(event) => {
          if (!compact || event.key !== "Escape" || event.defaultPrevented)
            return;
          if (
            event.target instanceof Element &&
            event.target.closest("dialog, [role=dialog]")
          )
            return;
          closeSheet();
        }}
      >
        {compact && <span className="editor-sheet-handle" aria-hidden="true" />}
        {sheetOpen && (
          <div className="editor-save-strip">
            <SaveState controller={controller} />
          </div>
        )}
        {correction && (
          <PublicationCorrection
            controller={controller}
            key={JSON.stringify(correction)}
            issue={correction.issue}
            componentId={correction.componentId}
            target={correction.target}
            disabled={disabled}
            onClose={() => setCorrection(null)}
          />
        )}
        {panel === "build" && caseOpen ? (
          <CaseStudyPanel
            key={`${caseOpen.componentId}:${caseOpen.entryId}`}
            controller={controller}
            componentId={caseOpen.componentId}
            entryId={caseOpen.entryId}
            disabled={disabled}
            actions={sheetClose}
            onBack={leaveCaseStudy}
            onHeading={(index) => {
              if (compact) setSheet(false);
              setHeading({ index, instant: compact });
            }}
          />
        ) : panel === "build" ? (
          view === "page" ? (
            <PageOutline
              controller={controller}
              selection={active}
              disabled={disabled}
              actions={sheetClose}
              onSelect={(value, from) =>
                choose(value, from === "keyboard" ? "keyboard" : "outline")
              }
              onRemove={setRemoving}
              adding={adding}
              onAdding={setAdding}
              onAdded={(id) => {
                const added = controller.store
                  .getState()
                  .working?.components.find((item) => item.id === id);
                if (added)
                  toast({ message: `${sectionTitle(added.type)} added` });
                choose({ kind: "component", id }, "outline");
              }}
            />
          ) : (
            <div className="editor-section-editor">
              <div className="editor-panel-header">
                <IconButton
                  icon="chevron-left"
                  label="Back to page"
                  onClick={() => {
                    setView("page");
                    focusView("page");
                  }}
                />
                <h2 className="editor-panel-title">{activeLabel}</h2>
                {sheetClose}
              </div>
              <CanvasFocus value={focusCanvas}>
                <OpenCaseStudy value={openCaseStudy}>
                  <EditorFields
                    controller={controller}
                    selection={active}
                    disabled={disabled}
                    publicationKey={publicationKey}
                    githubNotice={githubNotice}
                    openItem={correctionItem(correction?.target) ?? openRow}
                  />
                </OpenCaseStudy>
              </CanvasFocus>
            </div>
          )
        ) : (
          <>
            <div className="editor-panel-header">
              <h2 className="editor-panel-title">{panelLabels[panel]}</h2>
              {sheetClose}
            </div>
            {panel === "style" ? (
              <AppearanceControls controller={controller} disabled={disabled} />
            ) : (
              <SharingControls
                key={publicationKey}
                controller={controller}
                disabled={disabled}
                site={site}
              />
            )}
          </>
        )}
        {!compact && <DraftRecovery recovery={recovery} />}
      </section>
      {draft &&
        !["unauthorized", "owner_changed"].includes(state.error ?? "") && (
          <div className="editor-stage" inert={sheetOpen}>
            <EditorPreview
              owner={owner}
              draft={draft}
              documentUrl={previewDocument}
              // Style and Share do not edit a section, so the canvas
              // drops its outline while they are open.
              selection={
                panel === "build" || (compact && !sheet) ? active : null
              }
              onSelect={(value) => choose(value, "canvas")}
              device={device}
              scheme={scheme}
              onScheme={setScheme}
              onAction={act}
              onHistory={(direction) => replay.current(direction)}
              onShortcut={(shortcut) => run.current(shortcut)}
              canvasActions={!compact}
              reveal={reveal}
              editing
              fields={canvasFields}
              onEdit={editCanvas}
              focusField={focusField}
              page={caseOpen}
              path={canvasPath}
              onPage={followPage}
              heading={heading}
              onUpload={uploadCaseImage}
            />
          </div>
        )}
      {compact && (
        <div className="editor-dock" hidden={sheetOpen}>
          {docked ? (
            <div role="toolbar" aria-label={`${activeLabel} actions`}>
              <Button
                kind="primary"
                icon="pencil"
                onClick={() => openPanel("build", "edit")}
              >
                Edit
              </Button>
              {selected && (
                <>
                  <IconButton
                    icon="arrow-up"
                    label={`Move ${activeLabel} up`}
                    disabled={
                      disabled || draft?.components[0]?.id === selected.id
                    }
                    onClick={() => act("up", selected.id)}
                  />
                  <IconButton
                    icon="arrow-down"
                    label={`Move ${activeLabel} down`}
                    disabled={
                      disabled || draft?.components.at(-1)?.id === selected.id
                    }
                    onClick={() => act("down", selected.id)}
                  />
                  <IconButton
                    icon="trash"
                    label={`Remove ${activeLabel}`}
                    className="editor-dock-danger"
                    disabled={disabled}
                    onClick={() => act("remove", selected.id)}
                  />
                </>
              )}
              <span className="editor-dock-divider" aria-hidden="true" />
              <IconButton
                icon="x"
                label="Close actions"
                onClick={() => setDocked(false)}
              />
            </div>
          ) : (
            <nav aria-label="Editor">
              <RailItems
                panel={sheet ? panel : null}
                onPanel={(next) =>
                  openPanel(next, next === "build" ? "page" : undefined)
                }
              />
              <a
                className="editor-rail-item"
                href="/preview"
                target="_blank"
                rel="noopener"
              >
                <Glyph name="arrow-up-right" />
                Preview
              </a>
              <Account
                draft={draft}
                controller={controller}
                onSignOut={onSignOut ? () => void signOut() : undefined}
                signingOut={signingOut}
                onShortcuts={() => setHelp(true)}
                compact
              />
            </nav>
          )}
        </div>
      )}
      <ShortcutsDialog open={help} onClose={() => setHelp(false)} />
      {removal && (
        <ComponentRemovalDialog
          disabled={disabled}
          withdrawal={removal.type === "github"}
          title={sectionTitle(removal.type)}
          onCancel={() => setRemoving(null)}
          onRemove={async () => {
            // Private access goes first, at once and without Publish. A
            // failure keeps the section so nothing claims a removal.
            if (removal.type === "github") await withdrawGraphAccess();
            if (
              !removeEditorComponent(controller, removal.id, {
                accessWithdrawn: removal.type === "github",
              })
            )
              return;
            // A GitHub section cannot come back: its access is withdrawn.
            if (removal.type === "github") {
              controller.history.clear();
              toast({ message: `${sectionTitle(removal.type)} removed` });
            } else removed(`${sectionTitle(removal.type)} removed`);
            if (active.kind === "component" && active.id === removal.id)
              setSelection({ kind: "profile" });
            setDocked(false);
            setRemoving(null);
          }}
        />
      )}
    </main>
  );
}

type Panel = "build" | "style" | "share";
type BuildView = "page" | "edit";
type SelectSource = "canvas" | "outline" | "keyboard" | "checklist";
const panelLabels: Record<Panel, string> = {
  build: "Build",
  style: "Style",
  share: "Share",
};
const railIcons: Record<Panel, GlyphName> = {
  build: "layout",
  style: "sparkle",
  share: "globe",
};

// Below 1024 px the editor uses the phone layout, so the 768 px tablet in the
// confirmed viewport matrix gets the full-width preview and sheets.
const COMPACT = "(max-width: 1023px)";
function subscribeCompact(change: () => void) {
  const query = matchMedia(COMPACT);
  query.addEventListener("change", change);
  return () => query.removeEventListener("change", change);
}
function useCompact() {
  return useSyncExternalStore(
    subscribeCompact,
    () => matchMedia(COMPACT).matches,
    () => false,
  );
}

function RailItems({
  panel,
  onPanel,
}: {
  panel: Panel | null;
  onPanel(panel: Panel): void;
}) {
  return (["build", "style", "share"] as const).map((item) => (
    <button
      key={item}
      type="button"
      className="editor-rail-item"
      aria-pressed={panel === item}
      onClick={() => onPanel(item)}
    >
      <Glyph name={railIcons[item]} />
      {panelLabels[item]}
    </button>
  ));
}

function Account({
  draft,
  controller,
  onSignOut,
  signingOut,
  onShortcuts,
  compact = false,
}: {
  draft: DraftDoc | null | undefined;
  controller: DraftController;
  onSignOut: (() => void) | undefined;
  signingOut: boolean;
  onShortcuts(): void;
  compact?: boolean;
}) {
  const avatar = draft?.profile.avatar;
  const src = avatar ? privateImageUrl(avatar.assetId, "avatar") : null;
  const [open, setOpen] = useState(false);
  const [leaving, setLeaving] = useState(false);
  // An image that fails to load leaves the empty square, not a broken icon.
  const [failed, setFailed] = useState<string | null>(null);
  const image = (
    <span className="editor-account-image">
      {src && failed !== src && (
        // biome-ignore lint/performance/noImgElement: a private owner image from the authorized asset route.
        <img src={src} alt="" onError={() => setFailed(src)} />
      )}
    </span>
  );
  const name = draft?.profile.name.trim();
  return (
    <span className="editor-account" data-compact={compact ? "" : undefined}>
      <Popover
        label="Account"
        align="start"
        open={open}
        onOpenChange={setOpen}
        trigger={(props) => (
          <button
            {...props}
            type="button"
            className="editor-account-button"
            aria-label="Account"
          >
            {image}
          </button>
        )}
      >
        <div className="account-menu">
          <div className="account-who">
            {image}
            <span className="account-who-text">
              <span className="account-who-name">{name || "Your account"}</span>
              {draft?.requestedSubdomain && (
                <span className="account-who-address">
                  {draft.requestedSubdomain}.hasaweb.site
                </span>
              )}
            </span>
          </div>
          <div className="account-actions">
            <a
              className="wb-menu-item"
              href={SETTINGS_PATH}
              aria-disabled={leaving || undefined}
              onClick={(event) => {
                // A plain click saves first, as a reload would keep the
                // input in local recovery. Other clicks open a new tab.
                if (
                  event.button !== 0 ||
                  event.metaKey ||
                  event.ctrlKey ||
                  event.shiftKey ||
                  event.altKey
                )
                  return;
                event.preventDefault();
                if (leaving) return;
                setLeaving(true);
                void leaveEditor(controller, SETTINGS_PATH);
              }}
            >
              <Glyph name="user" size={16} />
              Settings
            </a>
            <button
              type="button"
              className="wb-menu-item"
              onClick={() => {
                setOpen(false);
                onShortcuts();
              }}
            >
              <Glyph name="code" size={16} />
              Keyboard shortcuts
            </button>
            {onSignOut && (
              <button
                type="button"
                className="wb-menu-item"
                disabled={signingOut}
                onClick={onSignOut}
              >
                <Glyph name="log-out" size={16} />
                {signingOut ? "Signing out..." : "Sign out"}
              </button>
            )}
          </div>
        </div>
      </Popover>
    </span>
  );
}
const SETTINGS_PATH = "/editor/settings";

// The draft status repeats its label to assistive technology in the panel;
// this is the visible copy. A failed save offers Retry beside the pill.
function SaveState({ controller }: { controller: DraftController }) {
  const state = useStore(controller.store);
  const { status } = state;
  const [retrying, setRetrying] = useState(false);
  return (
    <span className="editor-save-state" data-status={status}>
      <StatusPill
        status={
          status === "saved"
            ? "live"
            : status === "saving" || status === "loading"
              ? "pending"
              : "issue"
        }
      >
        {draftStatusLabels[status]}
      </StatusPill>
      {canRetrySave(state) && (
        <Button
          kind="secondary"
          size="s"
          disabled={retrying}
          onClick={async () => {
            setRetrying(true);
            try {
              await controller.retry();
            } catch {
              /* The controller exposes its typed failure. */
            } finally {
              setRetrying(false);
            }
          }}
        >
          Retry
        </Button>
      )}
    </span>
  );
}

// The list row a correction points at: the id after "entries" or "categories".
function correctionItem(target: readonly unknown[] | undefined) {
  const at =
    target?.findIndex((part) => part === "entries" || part === "categories") ??
    -1;
  const next = at < 0 ? undefined : target?.[at + 1];
  return next && typeof next === "object" && "id" in next
    ? String(next.id)
    : null;
}
