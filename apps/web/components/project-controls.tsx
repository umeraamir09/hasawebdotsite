"use client";

import { clearSample } from "@hasaweb/schema";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { useStore } from "zustand";
import { privateImageUrl } from "../lib/assets/browser";
import type { DraftController } from "../lib/draft/controller";
import {
  readCaseStudyAddresses,
  reconcileCaseStudies,
  syncCaseStudySlug,
} from "../lib/editor/case-studies";
import { moveEditorItem } from "../lib/editor/components";
import { editEditorField, readEditorField } from "../lib/editor/fields";
import { addProject, removeProject } from "../lib/editor/projects";
import { sectionSpriteUrl } from "../lib/editor/sections";
import {
  type CaseStudyAddressState,
  CaseStudyControls,
} from "./case-study-controls";
import { ConfirmRemoval } from "./confirm-removal";
import { DraftTextField } from "./draft-text-field";
import { ImageUpload } from "./image-upload";
import { ItemList } from "./item-list";
import { useRemovalToast } from "./use-removal-toast";
import { Button } from "./workbench";

export function ProjectControls(props: {
  controller: DraftController;
  componentId: string;
  disabled: boolean;
  publicationKey?: string | undefined;
  openItem?: string | null | undefined;
}) {
  return (
    <Controls
      key={`${props.controller.scopeKey}:${props.componentId}`}
      {...props}
    />
  );
}
function Controls({
  controller,
  componentId,
  disabled,
  publicationKey = "",
  openItem,
}: {
  controller: DraftController;
  componentId: string;
  disabled: boolean;
  publicationKey?: string | undefined;
  openItem?: string | null | undefined;
}) {
  const state = useStore(controller.store);
  const [addresses, setAddresses] = useState<CaseStudyAddressState>({
    status: "loading",
  });
  const loadAddresses = useCallback(() => {
    let current = true;
    setAddresses({ status: "loading" });
    readCaseStudyAddresses(controller)
      .then((list) => {
        if (!current) return;
        setAddresses({ status: "ready", addresses: list });
        // Restore frozen slugs and move unfrozen ones off still-live URLs.
        // Unfrozen slugs otherwise change only when their title changes.
        try {
          reconcileCaseStudies(controller, componentId, list);
        } catch {
          // A paused or suspended draft is repaired on the next load.
        }
      })
      .catch(() => {
        if (current) setAddresses({ status: "error" });
      });
    return () => {
      current = false;
    };
  }, [controller, componentId]);
  // The live slug set changes only on a successful Publish.
  // biome-ignore lint/correctness/useExhaustiveDependencies: publicationKey is the reload signal.
  useEffect(() => loadAddresses(), [loadAddresses, publicationKey]);
  const prefix = useId();
  const section = useRef<HTMLElement>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  const removed = useRemovalToast(controller);
  const [message, setMessage] = useState("");
  const component = state.working?.components.find(
    (item) => item.id === componentId,
  );
  if (component?.type !== "projects") return null;
  const inactive =
    disabled || state.suspended || state.error === "owner_changed";
  const sprite = <img src={sectionSpriteUrl("projects")} alt="" />;
  return (
    <section
      ref={section}
      aria-label="Projects controls"
      className="section-editor project-controls"
    >
      <ItemList
        label="Entry order"
        disabled={inactive}
        open={openItem}
        onMove={(id, target) =>
          moveEditorItem(controller, id, target, {
            componentId,
            collection: "entries",
          })
        }
        items={component.data.entries.map((entry, index) => {
          const path = [
            "components",
            { id: componentId },
            "data",
            "entries",
            { id: entry.id },
          ];
          const technologyPath = [...path, "technologies"];
          const rawTechnologies = state.inputs[JSON.stringify(technologyPath)];
          const technologies =
            typeof rawTechnologies?.value === "string"
              ? rawTechnologies.value
              : entry.technologies.join("\n");
          return {
            id: entry.id,
            label: entry.title || `Project ${index + 1}`,
            lead: entry.image ? (
              <img
                src={privateImageUrl(entry.image.assetId, "project")}
                alt=""
              />
            ) : (
              sprite
            ),
            attributes: { "data-project-id": entry.id },
            removeLabel: "Remove project",
            onRemove: () => setRemoving(entry.id),
            children: (
              <>
                <DraftTextField
                  controller={controller}
                  disabled={inactive}
                  label="Project title"
                  path={[...path, "title"]}
                  onEdited={() => {
                    if (addresses.status === "ready")
                      syncCaseStudySlug(
                        controller,
                        componentId,
                        entry.id,
                        addresses.addresses,
                      );
                  }}
                  error={
                    !readEditorField(state, [...path, "title"]).trim()
                      ? "Add a project title before Publish."
                      : undefined
                  }
                />
                <DraftTextField
                  controller={controller}
                  disabled={inactive}
                  label="Summary"
                  multiline
                  path={[...path, "summary"]}
                  error={
                    !readEditorField(state, [...path, "summary"]).trim()
                      ? "Add a project summary before Publish."
                      : undefined
                  }
                />
                <DraftTextField
                  controller={controller}
                  disabled={inactive}
                  label="Individual contribution (optional)"
                  multiline
                  path={[...path, "contribution"]}
                />
                <div
                  className="wb-field"
                  data-invalid={rawTechnologies ? "" : undefined}
                >
                  <label
                    className="wb-field-label"
                    htmlFor={`${prefix}-${entry.id}-technologies`}
                  >
                    Technologies (optional, one per line)
                  </label>
                  <div className="wb-field-box" data-multiline="">
                    <textarea
                      id={`${prefix}-${entry.id}-technologies`}
                      className="wb-field-input"
                      rows={3}
                      disabled={inactive}
                      value={technologies}
                      aria-invalid={Boolean(rawTechnologies)}
                      aria-describedby={
                        rawTechnologies
                          ? `${prefix}-${entry.id}-technology-note`
                          : undefined
                      }
                      onChange={(event) => {
                        const value = event.target.value;
                        const accepted = editEditorField(
                          controller,
                          technologyPath,
                          value ? value.split("\n") : [],
                        );
                        if (!accepted)
                          controller.setInput(technologyPath, value);
                      }}
                    />
                  </div>
                  {rawTechnologies && (
                    <p
                      className="wb-field-error"
                      id={`${prefix}-${entry.id}-technology-note`}
                    >
                      Unfinished technologies stay in this browser. Shorten the
                      draft and edit again.
                    </p>
                  )}
                </div>
                <DraftTextField
                  controller={controller}
                  disabled={inactive}
                  label="Code URL (optional)"
                  path={[...path, "codeUrl"]}
                />
                <DraftTextField
                  controller={controller}
                  disabled={inactive}
                  label="Demo URL (optional)"
                  path={[...path, "demoUrl"]}
                />
                <ImageUpload
                  label="Project"
                  purpose="project"
                  ownerId={controller.identity.ownerId}
                  disabled={inactive}
                  value={entry.image}
                  description={readEditorField(state, [
                    ...path,
                    "image",
                    "alt",
                  ])}
                  descriptionInvalid={Boolean(
                    state.inputs[JSON.stringify([...path, "image", "alt"])],
                  )}
                  onPendingChange={(pending) =>
                    controller.store.setState((current) => ({
                      pendingImages: {
                        ...current.pendingImages,
                        [`project:${componentId}:${entry.id}`]: pending,
                      },
                    }))
                  }
                  onReady={(assetId) => {
                    const current = controller.store
                      .getState()
                      .working?.components.find(
                        (item) => item.id === componentId,
                      );
                    const previous =
                      current?.type === "projects"
                        ? current.data.entries.find(
                            (item) => item.id === entry.id,
                          )?.image
                        : undefined;
                    if (
                      !controller.edit([...path, "image"], {
                        assetId,
                        alt: previous?.alt ?? "",
                      })
                    )
                      throw new Error(
                        "The image is ready but cannot fit in your draft. Shorten content and retry.",
                      );
                    const draft = controller.store.getState().working;
                    if (draft)
                      controller.update(
                        clearSample(draft, `components.${componentId}`),
                      );
                  }}
                  onRemove={() => {
                    const draft = controller.store.getState().working;
                    if (!draft) return;
                    controller.update(
                      clearSample(
                        {
                          ...draft,
                          components: draft.components.map((item) =>
                            item.id === componentId && item.type === "projects"
                              ? {
                                  ...item,
                                  data: {
                                    entries: item.data.entries.map(
                                      (project) => {
                                        if (project.id !== entry.id)
                                          return project;
                                        const { image: _image, ...rest } =
                                          project;
                                        return rest;
                                      },
                                    ),
                                  },
                                }
                              : item,
                          ),
                        },
                        `components.${componentId}`,
                      ),
                    );
                    controller.clearInput([...path, "image", "alt"]);
                  }}
                  onDescription={(value) =>
                    editEditorField(
                      controller,
                      [...path, "image", "alt"],
                      value,
                    )
                  }
                />
                <CaseStudyControls
                  controller={controller}
                  componentId={componentId}
                  entry={entry}
                  inactive={inactive}
                  addresses={addresses}
                  onRetry={loadAddresses}
                />
                {removing === entry.id && (
                  <ConfirmRemoval
                    label="Confirm project removal"
                    confirm="Confirm remove project"
                    keep="Keep project"
                    onConfirm={() => {
                      removeProject(controller, componentId, entry.id);
                      removed("Project removed");
                      setRemoving(null);
                      section.current
                        ?.querySelector<HTMLButtonElement>("[data-add-project]")
                        ?.focus();
                    }}
                    onKeep={() => setRemoving(null)}
                  />
                )}
              </>
            ),
          };
        })}
      />
      <Button
        icon="plus"
        data-add-project
        disabled={inactive}
        onClick={() => {
          const id = addProject(controller, componentId);
          setMessage(
            id
              ? "Project ready to edit."
              : "This draft cannot fit another project. Shorten text or remove unused content and try again.",
          );
          if (id)
            requestAnimationFrame(() =>
              section.current
                ?.querySelector<HTMLInputElement>(
                  `[data-project-id="${id}"] input`,
                )
                ?.focus(),
            );
        }}
      >
        Add project
      </Button>
      <p role="status" className="section-editor-status">
        {message}
      </p>
    </section>
  );
}
