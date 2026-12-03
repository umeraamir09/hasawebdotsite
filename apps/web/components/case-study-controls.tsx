"use client";

import {
  type ComponentOf,
  caseStudyPath,
  type PublishedCaseStudy,
} from "@hasaweb/schema";
import { useState } from "react";
import type { DraftController } from "../lib/draft/controller";
import { addCaseStudy, removeCaseStudy } from "../lib/editor/case-studies";
import { ConfirmRemoval } from "./confirm-removal";
import { RichTextEditor } from "./rich-text-editor";
import { useRemovalToast } from "./use-removal-toast";
import { Button, Glyph } from "./workbench";

type Project = ComponentOf<"projects">["data"]["entries"][number];
export type CaseStudyAddressState =
  | { status: "loading" }
  | { status: "error" }
  | { status: "ready"; addresses: PublishedCaseStudy[] };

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
  const [removing, setRemoving] = useState(false);
  const removed = useRemovalToast(controller);
  const [message, setMessage] = useState("");
  const path = [
    "components",
    { id: componentId },
    "data",
    "entries",
    { id: entry.id },
    "caseStudy",
    "body",
  ];
  const frozen =
    addresses.status === "ready" &&
    addresses.addresses.some(
      (item) =>
        item.projectId === entry.id ||
        (item.projectId === null && item.slug === entry.caseStudy?.slug),
    );
  return (
    <section aria-label="Case study" className="case-study-controls">
      <h3 className="section-editor-kicker">Case study</h3>
      {addresses.status === "loading" && (
        <p role="status">Checking published case-study addresses...</p>
      )}
      {addresses.status === "error" && (
        <div role="alert">
          <p>Could not check published case-study addresses.</p>
          <Button size="s" disabled={inactive} onClick={onRetry}>
            Retry address check
          </Button>
        </div>
      )}
      {!entry.caseStudy ? (
        <>
          <Button
            icon="plus"
            disabled={inactive || addresses.status !== "ready"}
            onClick={() => {
              if (addresses.status !== "ready") return;
              setMessage(
                addCaseStudy(
                  controller,
                  componentId,
                  entry.id,
                  addresses.addresses,
                )
                  ? "Case study ready to edit."
                  : "This draft cannot fit a case study. Shorten content and try again.",
              );
            }}
          >
            Add case study
          </Button>
        </>
      ) : (
        <>
          <p
            className="case-study-path"
            data-case-study-path={caseStudyPath(entry.caseStudy.slug)}
            data-frozen={frozen ? "" : undefined}
          >
            {frozen ? <Glyph name="lock" size={14} /> : null}
            <code>{caseStudyPath(entry.caseStudy.slug)}</code>
          </p>
          <RichTextEditor
            controller={controller}
            path={path}
            sampleKey={`components.${componentId}`}
            label="Case study body"
            inactive={inactive}
            images
          />
          <Button
            kind="ghost"
            icon="trash"
            disabled={inactive}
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
                removeCaseStudy(controller, componentId, entry.id);
                setRemoving(false);
                setMessage("Case study removed from your draft.");
                removed("Case study removed");
              }}
              onKeep={() => setRemoving(false)}
            />
          )}
        </>
      )}
      <p role="status" className="section-editor-status">
        {message}
      </p>
    </section>
  );
}
