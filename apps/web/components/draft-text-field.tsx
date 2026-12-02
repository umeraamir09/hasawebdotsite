"use client";

import { useId } from "react";
import { useStore } from "zustand";
import type { DraftController } from "../lib/draft/controller";
import type { FieldPath } from "../lib/draft/types";
import { editEditorField, readEditorField } from "../lib/editor/fields";

export function DraftTextField({
  controller,
  disabled,
  label,
  path,
  multiline = false,
  error,
  onEdited,
}: {
  controller: DraftController;
  disabled: boolean;
  label: string;
  path: FieldPath;
  multiline?: boolean;
  error?: string | undefined;
  onEdited?: (() => void) | undefined;
}) {
  const id = useId();
  const state = useStore(controller.store);
  const raw = Boolean(state.inputs[JSON.stringify(path)]);
  const props = {
    id,
    value: readEditorField(state, path),
    disabled,
    "aria-invalid": raw || Boolean(error),
    "aria-describedby": raw || error ? `${id}-note` : undefined,
    onChange: (
      event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
    ) => {
      if (editEditorField(controller, path, event.target.value)) onEdited?.();
    },
  };
  return (
    <div
      className="wb-field"
      data-invalid={raw || error ? "" : undefined}
      data-publication-field={
        path[0] === "profile" ? String(path[1]) : undefined
      }
    >
      <label className="wb-field-label" htmlFor={id}>
        {label}
      </label>
      <div className="wb-field-box" data-multiline={multiline ? "" : undefined}>
        {multiline ? (
          <textarea {...props} className="wb-field-input" rows={4} />
        ) : (
          <input {...props} className="wb-field-input" />
        )}
      </div>
      {(raw || error) && (
        <p className="wb-field-error" id={`${id}-note`}>
          {raw
            ? "Unfinished input stays in this browser. The preview keeps the last valid value."
            : error}
        </p>
      )}
    </div>
  );
}
