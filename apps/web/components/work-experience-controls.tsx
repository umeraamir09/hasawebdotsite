"use client";

import { useId, useRef, useState } from "react";
import { useStore } from "zustand";
import { privateImageUrl } from "../lib/assets/browser";
import type { DraftController } from "../lib/draft/controller";
import type { FieldPath } from "../lib/draft/types";
import { moveEditorItem } from "../lib/editor/components";
import { editEditorField, readEditorField } from "../lib/editor/fields";
import { sectionSpriteUrl } from "../lib/editor/sections";
import {
  addWorkEntry,
  removeWorkEntry,
  setCurrentRole,
} from "../lib/editor/work-experience";
import { ConfirmRemoval } from "./confirm-removal";
import { DraftTextField } from "./draft-text-field";
import { ItemList } from "./item-list";
import { useRemovalToast } from "./use-removal-toast";
import { WorkLogoControl } from "./work-logo-control";
import { Button } from "./workbench";

const REVERSED = "End date must not precede start date.";

function MonthField({
  controller,
  disabled,
  label,
  path,
  error,
}: {
  controller: DraftController;
  disabled: boolean;
  label: string;
  path: FieldPath;
  error?: string | undefined;
}) {
  const id = useId();
  const state = useStore(controller.store);
  const raw = Boolean(state.inputs[JSON.stringify(path)]);
  const note = error ?? (raw ? "Enter a month as YYYY-MM." : undefined);
  return (
    <div className="wb-field" data-invalid={note ? "" : undefined}>
      <label className="wb-field-label" htmlFor={id}>
        {label}
      </label>
      <div className="wb-field-box">
        <input
          id={id}
          className="wb-field-input"
          type="month"
          placeholder="YYYY-MM"
          value={readEditorField(state, path)}
          disabled={disabled}
          aria-invalid={raw || Boolean(error)}
          aria-describedby={note ? `${id}-note` : undefined}
          onChange={(event) =>
            editEditorField(controller, path, event.target.value)
          }
        />
      </div>
      {note && (
        <p className="wb-field-error" id={`${id}-note`}>
          {note}
        </p>
      )}
    </div>
  );
}

export function WorkExperienceControls({
  controller,
  componentId,
  disabled,
  openItem,
}: {
  controller: DraftController;
  componentId: string;
  disabled: boolean;
  openItem?: string | null | undefined;
}) {
  const state = useStore(controller.store);
  const section = useRef<HTMLElement>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  const removed = useRemovalToast(controller);
  const [message, setMessage] = useState("");
  const component = state.working?.components.find(
    (item) => item.id === componentId,
  );
  if (component?.type !== "work-experience") return null;
  const inactive =
    disabled || state.suspended || state.error === "owner_changed";
  return (
    <section
      ref={section}
      aria-label="Work experience controls"
      className="section-editor work-controls"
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
          return {
            id: entry.id,
            label: entry.role || `Role ${index + 1}`,
            lead: entry.logo ? (
              <img src={privateImageUrl(entry.logo.assetId, "logo")} alt="" />
            ) : (
              <img src={sectionSpriteUrl("work-experience")} alt="" />
            ),
            attributes: { "data-work-id": entry.id },
            removeLabel: "Remove role",
            onRemove: () => setRemoving(entry.id),
            children: (
              <>
                <DraftTextField
                  controller={controller}
                  disabled={inactive}
                  label="Role"
                  path={[...path, "role"]}
                  error={
                    blank("role") ? "Add a role before Publish." : undefined
                  }
                />
                <DraftTextField
                  controller={controller}
                  disabled={inactive}
                  label="Organization"
                  path={[...path, "organization"]}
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
                  error={
                    !start ? "Add a start date before Publish." : undefined
                  }
                />
                <div className="editor-check">
                  <label>
                    <input
                      type="checkbox"
                      checked={entry.current}
                      disabled={inactive}
                      onChange={(event) =>
                        setCurrentRole(
                          controller,
                          componentId,
                          entry.id,
                          event.target.checked,
                        )
                      }
                    />{" "}
                    I currently work here
                  </label>
                </div>
                {!entry.current && (
                  <MonthField
                    controller={controller}
                    disabled={inactive}
                    label="End date"
                    path={[...path, "endDate"]}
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
                  error={
                    blank("description")
                      ? "Add a description before Publish."
                      : undefined
                  }
                />
                {removing === entry.id && (
                  <ConfirmRemoval
                    label="Confirm role removal"
                    confirm="Confirm remove role"
                    keep="Keep role"
                    onConfirm={() => {
                      removeWorkEntry(controller, componentId, entry.id);
                      removed("Role removed");
                      setRemoving(null);
                      section.current
                        ?.querySelector<HTMLButtonElement>("[data-add-work]")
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
        data-add-work
        disabled={inactive}
        onClick={() => {
          const id = addWorkEntry(controller, componentId);
          setMessage(
            id
              ? "Role ready to edit."
              : "This draft cannot fit another role. Shorten text or remove unused content and try again.",
          );
          if (id)
            requestAnimationFrame(() =>
              section.current
                ?.querySelector<HTMLInputElement>(
                  `[data-work-id="${id}"] input`,
                )
                ?.focus(),
            );
        }}
      >
        Add role
      </Button>
      <p role="status" className="section-editor-status">
        {message}
      </p>
    </section>
  );
}
