"use client";

import { useState } from "react";
import { useStore } from "zustand";
import type { DraftController } from "../lib/draft/controller";
import type { FieldPath } from "../lib/draft/types";
import { editEditorField, readEditorField } from "../lib/editor/fields";
import { Area, Field } from "./workbench";

const UNFINISHED =
  "Unfinished input stays in this browser. The preview keeps the last valid value.";

export function DraftTextField({
  controller,
  disabled,
  label,
  path,
  multiline = false,
  error,
  reveal = false,
  deferError = false,
  onEdited,
}: {
  controller: DraftController;
  disabled: boolean;
  label: string;
  path: FieldPath;
  multiline?: boolean;
  error?: string | undefined;
  // Publish was opened, so a deferred error shows even before the field is touched.
  reveal?: boolean;
  // An empty new entry stays quiet until the owner edits it or Publish opens.
  deferError?: boolean;
  onEdited?: (() => void) | undefined;
}) {
  const [touched, setTouched] = useState(false);
  const state = useStore(controller.store);
  const raw = Boolean(state.inputs[JSON.stringify(path)]);
  const shown = error && (!deferError || touched || reveal) ? error : undefined;
  const message = raw ? UNFINISHED : shown;
  const value = readEditorField(state, path);
  const onChange = (
    event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
  ) => {
    // A collapsed card keeps its fields mounted. Ignore a change that did not
    // come from the focused control, so hiding the card cannot clear a value.
    if (document.activeElement !== event.currentTarget) return;
    setTouched(true);
    if (editEditorField(controller, path, event.target.value)) onEdited?.();
  };
  const onBlur = () => setTouched(true);
  const publication = path[0] === "profile" ? String(path[1]) : undefined;
  const control = multiline ? (
    <Area
      label={label}
      value={value}
      disabled={disabled}
      rows={4}
      error={message}
      onChange={onChange}
      onBlur={onBlur}
    />
  ) : (
    <Field
      label={label}
      value={value}
      disabled={disabled}
      error={message}
      onChange={onChange}
      onBlur={onBlur}
    />
  );
  return publication ? (
    <div data-publication-field={publication}>{control}</div>
  ) : (
    control
  );
}
