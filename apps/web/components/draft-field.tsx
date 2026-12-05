"use client";

import { useStore } from "zustand";
import type { DraftController } from "../lib/draft/controller";
import type { FieldPath } from "../lib/draft/types";
import {
  editEditorField,
  readEditorField,
  UNFINISHED_INPUT as UNFINISHED,
} from "../lib/editor/fields";
import { Area, Field, type IconName } from "./workbench";

// A Workbench Field or Area bound to one draft text value. Input the draft
// cannot take yet stays in this browser and is marked on the field.
export function DraftField({
  controller,
  disabled,
  label,
  path,
  multiline = false,
  lead,
  maxLength,
  publicationField,
  error,
  onEdited,
}: {
  controller: DraftController;
  disabled: boolean;
  label: string;
  path: FieldPath;
  multiline?: boolean;
  lead?: IconName | undefined;
  // Shows the live count against this limit. The field still holds a longer
  // saved value, so the owner can see and shorten it.
  maxLength?: number | undefined;
  // The key the publication checklist focuses this field by.
  publicationField?: string | undefined;
  // Shown when the field holds no unfinished input.
  error?: string | undefined;
  // Runs after an edit the draft accepted.
  onEdited?: (() => void) | undefined;
}) {
  const state = useStore(controller.store);
  const common = {
    label,
    disabled,
    value: readEditorField(state, path),
    error: state.inputs[JSON.stringify(path)] ? UNFINISHED : error,
    onChange: (
      event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
    ) => {
      if (editEditorField(controller, path, event.target.value)) onEdited?.();
    },
  };
  return (
    <div data-publication-field={publicationField}>
      {multiline ? (
        <Area {...common} rows={4} maxLength={maxLength} />
      ) : (
        <Field {...common} lead={lead} />
      )}
    </div>
  );
}
