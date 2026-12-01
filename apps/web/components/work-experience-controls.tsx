"use client";

import { useState } from "react";
import { useStore } from "zustand";
import type { DraftController } from "../lib/draft/controller";
import type { FieldPath } from "../lib/draft/types";
import { moveEditorItem } from "../lib/editor/components";
import { editEditorField, readEditorField } from "../lib/editor/fields";
import {
  addWorkEntry,
  duplicateWorkEntry,
  removeWorkEntry,
  setCurrentRole,
} from "../lib/editor/work-experience";
import { DraftTextField } from "./draft-text-field";
import { EntryList } from "./entry-card";
import { WorkLogoControl } from "./work-logo-control";
import { Button, Field, Toggle } from "./workbench";

const REVERSED = "End date must not precede start date.";
const MONTH = "Enter a month as YYYY-MM.";

function MonthField({
  controller,
  disabled,
  label,
  path,
  error,
  reveal = false,
}: {
  controller: DraftController;
  disabled: boolean;
  label: string;
  path: FieldPath;
  error?: string | undefined;
  reveal?: boolean;
}) {
  const [touched, setTouched] = useState(false);
  const state = useStore(controller.store);
  const raw = Boolean(state.inputs[JSON.stringify(path)]);
  const shown = error && (touched || reveal) ? error : undefined;
  return (
    <Field
      label={label}
      type="month"
      value={readEditorField(state, path)}
      disabled={disabled}
      error={shown ?? (raw ? MONTH : undefined)}
      onChange={(event) => {
        if (document.activeElement !== event.currentTarget) return;
        setTouched(true);
        editEditorField(controller, path, event.target.value);
      }}
      onBlur={() => setTouched(true)}
    />
  );
}

export function WorkExperienceControls({
  controller,
  componentId,
  disabled,
  reveal = false,
}: {
  controller: DraftController;
  componentId: string;
  disabled: boolean;
  reveal?: boolean;
}) {
  const state = useStore(controller.store);
  const [removing, setRemoving] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [openIds, setOpenIds] = useState<Record<string, boolean>>({});
  const component = state.working?.components.find(
    (item) => item.id === componentId,
  );
  if (component?.type !== "work-experience") return null;
  const inactive =
    disabled || state.suspended || state.error === "owner_changed";
  return (
    <section aria-label="Work experience controls" className="work-controls">
      <EntryList
        label="Work experience"
        disabled={inactive}
        onMove={(id, target) =>
          moveEditorItem(controller, id, target, {
            componentId,
            collection: "entries",
          })
        }
        items={component.data.entries.map((entry, index) => {
          const path: FieldPath = [
            "components",
            { id: componentId },
            "data",
            "entries",
            { id: entry.id },
          ];
          const blank = (key: string) =>
            !readEditorField(state, [...path, key]).trim();
          const start = readEditorField(state, [...path, "startDate"]);
          const end = readEditorField(state, [...path, "endDate"]);
          const reversed = Boolean(start && end && end < start);
          const summary = entry.role || `Role ${index + 1}`;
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
            extra: { "data-work-id": entry.id },
            actions: (
              <>
                <Button
                  kind="secondary"
                  size="s"
                  disabled={inactive}
                  onClick={() => {
                    const id = duplicateWorkEntry(
                      controller,
                      componentId,
                      entry.id,
                    );
                    setMessage(
                      id
                        ? "Role copied."
                        : "This draft cannot fit another role. Shorten text or remove unused content and try again.",
                    );
                    if (id)
                      setOpenIds((current) => ({ ...current, [id]: true }));
                  }}
                >
                  Duplicate role
                </Button>
                <Button
                  kind="secondary"
                  size="s"
                  onClick={() => setRemoving(entry.id)}
                >
                  Remove role
                </Button>
                {removing === entry.id && (
                  <fieldset aria-label="Confirm role removal">
                    <p>
                      Remove this role and its entered content? Your public site
                      changes after Publish.
                    </p>
                    <Button
                      kind="danger"
                      size="s"
                      onClick={() => {
                        removeWorkEntry(controller, componentId, entry.id);
                        setRemoving(null);
                        document
                          .querySelector<HTMLButtonElement>("[data-add-work]")
                          ?.focus();
                      }}
                    >
                      Confirm remove role
                    </Button>
                    <Button
                      kind="secondary"
                      size="s"
                      onClick={() => setRemoving(null)}
                    >
                      Keep role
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
                  label="Role"
                  path={[...path, "role"]}
                  deferError
                  reveal={reveal}
                  error={
                    blank("role") ? "Add a role before Publish." : undefined
                  }
                />
                <DraftTextField
                  controller={controller}
                  disabled={inactive}
                  label="Organization"
                  path={[...path, "organization"]}
                  deferError
                  reveal={reveal}
                  error={
                    blank("organization")
                      ? "Add an organization before Publish."
                      : undefined
                  }
                />
                <DraftTextField
                  controller={controller}
                  disabled={inactive}
                  label="Organization link (optional)"
                  path={[...path, "organizationUrl"]}
                />
                <WorkLogoControl
                  controller={controller}
                  componentId={componentId}
                  entry={entry}
                  disabled={inactive}
                />
                <MonthField
                  controller={controller}
                  disabled={inactive}
                  label="Start date"
                  path={[...path, "startDate"]}
                  reveal={reveal}
                  error={
                    !start ? "Add a start date before Publish." : undefined
                  }
                />
                <div className="work-current">
                  <span>I currently work here</span>
                  <Toggle
                    checked={entry.current}
                    disabled={inactive}
                    aria-label="I currently work here"
                    onCheckedChange={(checked) =>
                      setCurrentRole(controller, componentId, entry.id, checked)
                    }
                  />
                </div>
                {!entry.current && (
                  <MonthField
                    controller={controller}
                    disabled={inactive}
                    label="End date"
                    path={[...path, "endDate"]}
                    reveal={reveal}
                    error={
                      reversed
                        ? REVERSED
                        : !end
                          ? "Add an end date or mark this as your current role."
                          : undefined
                    }
                  />
                )}
                <DraftTextField
                  controller={controller}
                  disabled={inactive}
                  label="Description"
                  multiline
                  path={[...path, "description"]}
                  deferError
                  reveal={reveal}
                  error={
                    blank("description")
                      ? "Add a description before Publish."
                      : undefined
                  }
                />
              </>
            ),
          };
        })}
      />
      <Button
        kind="secondary"
        data-add-work
        disabled={inactive}
        onClick={() => {
          const id = addWorkEntry(controller, componentId);
          setMessage(
            id
              ? "Role ready to edit."
              : "This draft cannot fit another role. Shorten text or remove unused content and try again.",
          );
          if (id) {
            setOpenIds((current) => ({ ...current, [id]: true }));
            const opener = document.activeElement;
            requestAnimationFrame(() => {
              // A click that has already moved into the new card keeps that
              // field. Focus the first field only when Add role is still active.
              if (opener !== document.activeElement) return;
              document
                .querySelector<HTMLInputElement>(
                  `[data-work-id="${CSS.escape(id)}"] input`,
                )
                ?.focus();
            });
          }
        }}
      >
        Add role
      </Button>
      <p role="status">{message}</p>
    </section>
  );
}
