"use client";

import { clearSample } from "@hasaweb/schema";
import { useCallback, useEffect, useRef, useState } from "react";
import { useStore } from "zustand";
import type { DraftController } from "../lib/draft/controller";
import {
  readCaseStudyAddresses,
  reconcileCaseStudies,
  syncCaseStudySlug,
} from "../lib/editor/case-studies";
import { moveEditorItem } from "../lib/editor/components";
import { editEditorField, readEditorField } from "../lib/editor/fields";
import {
  addProject,
  duplicateProject,
  removeProject,
} from "../lib/editor/projects";
import {
  type CaseStudyAddressState,
  CaseStudyControls,
} from "./case-study-controls";
import { DraftTextField } from "./draft-text-field";
import { EntryList } from "./entry-card";
import { ImageUpload } from "./image-upload";
import { Area, Button } from "./workbench";

export function ProjectControls(props: {
  controller: DraftController;
  componentId: string;
  disabled: boolean;
  publicationKey?: string | undefined;
  reveal?: boolean;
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
  reveal = false,
}: {
  controller: DraftController;
  componentId: string;
  disabled: boolean;
  publicationKey?: string | undefined;
  reveal?: boolean;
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
  const section = useRef<HTMLElement>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [openIds, setOpenIds] = useState<Record<string, boolean>>({});
  const component = state.working?.components.find(
    (item) => item.id === componentId,
  );
  if (component?.type !== "projects") return null;
  const inactive =
    disabled || state.suspended || state.error === "owner_changed";
  return (
    <section
      ref={section}
      aria-label="Projects controls"
      className="project-controls"
    >
      <EntryList
        label="Projects"
        disabled={inactive}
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
          const summary = entry.title || `Project ${index + 1}`;
          const raw = (id: string) =>
            Object.keys(state.inputs).some((key) => key.includes(id));
          return {
            id: entry.id,
            summary,
            expanded: openIds[entry.id] ?? raw(entry.id),
            onToggle: () =>
              setOpenIds((current) => ({
                ...current,
                [entry.id]: !(current[entry.id] ?? raw(entry.id)),
              })),
            extra: { "data-project-id": entry.id },
            actions: (
              <>
                <Button
                  kind="secondary"
                  size="s"
                  disabled={inactive}
                  onClick={() => {
                    const id = duplicateProject(
                      controller,
                      componentId,
                      entry.id,
                    );
                    setMessage(
                      id
                        ? "Project copied."
                        : "This draft cannot fit another project. Shorten text or remove unused content and try again.",
                    );
                    if (id)
                      setOpenIds((current) => ({ ...current, [id]: true }));
                  }}
                >
                  Duplicate project
                </Button>
                <Button
                  kind="secondary"
                  size="s"
                  onClick={() => setRemoving(entry.id)}
                >
                  Remove project
                </Button>
                {removing === entry.id && (
                  <fieldset aria-label="Confirm project removal">
                    <p>
                      Remove this project and its entered content? Your public
                      site changes after Publish.
                    </p>
                    <Button
                      kind="danger"
                      size="s"
                      onClick={() => {
                        removeProject(controller, componentId, entry.id);
                        setRemoving(null);
                        section.current
                          ?.querySelector<HTMLButtonElement>(
                            "[data-add-project]",
                          )
                          ?.focus();
                      }}
                    >
                      Confirm remove project
                    </Button>
                    <Button
                      kind="secondary"
                      size="s"
                      onClick={() => setRemoving(null)}
                    >
                      Keep project
                    </Button>
                  </fieldset>
                )}
              </>
            ),
            body: (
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
                  deferError
                  reveal={reveal}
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
                  deferError
                  reveal={reveal}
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
                <Area
                  label="Technologies (optional, one per line)"
                  rows={3}
                  value={technologies}
                  error={
                    rawTechnologies
                      ? "Unfinished technologies stay in this browser. Shorten the draft and edit again."
                      : undefined
                  }
                  onChange={(event) => {
                    const value = event.target.value;
                    const accepted = editEditorField(
                      controller,
                      technologyPath,
                      value ? value.split("\n") : [],
                    );
                    if (!accepted) controller.setInput(technologyPath, value);
                  }}
                />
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
              </>
            ),
          };
        })}
      />
      <Button
        kind="secondary"
        data-add-project
        disabled={inactive}
        onClick={() => {
          const id = addProject(controller, componentId);
          setMessage(
            id
              ? "Project ready to edit."
              : "This draft cannot fit another project. Shorten text or remove unused content and try again.",
          );
          if (id) {
            setOpenIds((current) => ({ ...current, [id]: true }));
            requestAnimationFrame(() =>
              section.current
                ?.querySelector<HTMLInputElement>(
                  `[data-project-id="${id}"] input`,
                )
                ?.focus(),
            );
          }
        }}
      >
        Add project
      </Button>
      <p role="status">{message}</p>
    </section>
  );
}
