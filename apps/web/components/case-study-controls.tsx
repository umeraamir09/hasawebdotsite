"use client";

import {
  type ComponentOf,
  caseStudyPath,
  type PublishedCaseStudy,
} from "@hasaweb/schema";
import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useState,
} from "react";
import { useStore } from "zustand";
import type { DraftController } from "../lib/draft/controller";
import {
  addCaseStudy,
  caseStudyOutline,
  readCaseStudyAddresses,
  removeCaseStudy,
} from "../lib/editor/case-studies";
import { ConfirmRemoval } from "./confirm-removal";
import { useRemovalToast } from "./use-removal-toast";
import { Button, Glyph, IconButton } from "./workbench";
import "./case-study-controls.css";

type Project = ComponentOf<"projects">["data"]["entries"][number];
export type CaseStudyAddressState =
  | { status: "loading" }
  | { status: "error" }
  | { status: "ready"; addresses: PublishedCaseStudy[] };

// Opens a project's case study page in the editor's canvas. Outside the
// editor it does nothing.
export const OpenCaseStudy = createContext<
  (componentId: string, entryId: string) => void
>(() => {});

const isFrozen = (
  addresses: CaseStudyAddressState,
  entry: Pick<Project, "id" | "caseStudy">,
) =>
  addresses.status === "ready" &&
  addresses.addresses.some(
    (item) =>
      item.projectId === entry.id ||
      (item.projectId === null && item.slug === entry.caseStudy?.slug),
  );

// A project row's case study: one control that adds the case study if the
// project has none, then opens its page in the canvas.
export function CaseStudyControls({
  controller,
  componentId,
  entry,
  inactive,
  addresses,
  onRetry,
}: {
  controller: DraftController;
  componentId: string;
  entry: Project;
  inactive: boolean;
  addresses: CaseStudyAddressState;
  onRetry(): void;
}) {
  const open = useContext(OpenCaseStudy);
  const [message, setMessage] = useState("");
  return (
    <section aria-label="Case study" className="case-study-controls">
      {addresses.status === "error" && !entry.caseStudy && (
        <div role="alert">
          <p>Could not check published case-study addresses.</p>
          <Button size="s" disabled={inactive} onClick={onRetry}>
            Retry address check
          </Button>
        </div>
      )}
      <Button
        icon={entry.caseStudy ? "pencil" : "plus"}
        disabled={
          inactive || (!entry.caseStudy && addresses.status !== "ready")
        }
        onClick={() => {
          if (!entry.caseStudy) {
            if (addresses.status !== "ready") return;
            if (
              !addCaseStudy(
                controller,
                componentId,
                entry.id,
                addresses.addresses,
              )
            ) {
              setMessage(
                "This draft cannot fit a case study. Shorten content and try again.",
              );
              return;
            }
          }
          setMessage("");
          open(componentId, entry.id);
        }}
      >
        Write case study
      </Button>
      <p role="status" className="section-editor-status">
        {message}
      </p>
    </section>
  );
}

// The Build panel while a case study page is open: its address, the
// headings of its body, and remove.
export function CaseStudyPanel({
  controller,
  componentId,
  entryId,
  disabled,
  actions,
  onBack,
  onHeading,
}: {
  controller: DraftController;
  componentId: string;
  entryId: string;
  disabled: boolean;
  // The phone sheet's close button.
  actions?: ReactNode;
  onBack(): void;
  onHeading(index: number): void;
}) {
  const state = useStore(controller.store);
  const removed = useRemovalToast(controller);
  const [removing, setRemoving] = useState(false);
  const [addresses, setAddresses] = useState<CaseStudyAddressState>({
    status: "loading",
  });
  // A published address is frozen; the lock shows it.
  useEffect(() => {
    let current = true;
    readCaseStudyAddresses(controller).then(
      (list) => {
        if (current) setAddresses({ status: "ready", addresses: list });
      },
      () => {
        if (current) setAddresses({ status: "error" });
      },
    );
    return () => {
      current = false;
    };
  }, [controller]);
  const component = state.working?.components.find(
    (item) => item.id === componentId,
  );
  const entry =
    component?.type === "projects"
      ? component.data.entries.find((item) => item.id === entryId)
      : undefined;
  if (!entry?.caseStudy) return null;
  const path = caseStudyPath(entry.caseStudy.slug);
  const frozen = isFrozen(addresses, entry);
  const outline = caseStudyOutline(entry.caseStudy.body);
  return (
    <section className="case-study-panel" aria-label="Case study">
      <div className="editor-panel-header">
        <IconButton
          icon="chevron-left"
          label="Back to portfolio"
          onClick={onBack}
        />
        <h2 className="editor-panel-title">
          {entry.title || "Untitled project"}
        </h2>
        {actions}
      </div>
      <p
        className="case-study-path"
        data-case-study-path={path}
        data-frozen={frozen ? "" : undefined}
      >
        {frozen ? <Glyph name="lock" size={14} /> : null}
        <code>{path}</code>
      </p>
      {outline.length > 0 && (
        <nav aria-label="Case study outline">
          <ol className="case-study-outline">
            {outline.map((heading) => (
              <li key={heading.index} data-level={heading.level}>
                <button type="button" onClick={() => onHeading(heading.index)}>
                  {heading.text || "Untitled heading"}
                </button>
              </li>
            ))}
          </ol>
        </nav>
      )}
      <Button
        kind="ghost"
        icon="trash"
        disabled={disabled}
        onClick={() => setRemoving(true)}
      >
        Remove case study
      </Button>
      {removing && (
        <ConfirmRemoval
          label="Confirm case study removal"
          confirm="Confirm remove case study"
          keep="Keep case study"
          onConfirm={() => {
            removeCaseStudy(controller, componentId, entryId);
            setRemoving(false);
            removed("Case study removed");
            onBack();
          }}
          onKeep={() => setRemoving(false)}
        />
      )}
    </section>
  );
}
