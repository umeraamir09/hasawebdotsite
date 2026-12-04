import type { CaseStudyDocument, RichTextDocument } from "@hasaweb/schema";
import {
  createContext,
  type ReactNode,
  useContext,
  useLayoutEffect,
  useRef,
} from "react";
import { z } from "zod";

// How the editor's preview keeps a field's text. The renderer leaves the
// field element empty and calls `sync` after each render, so React never owns
// the text and a model update cannot move the caret.
export type FieldEditing = {
  sync(element: HTMLSpanElement, value: string, multiline: boolean): void;
  // A rich text slot rendered `document`. The canvas editor, once mounted
  // in the slot, decides whether to take it.
  rich(slot: HTMLElement, document: RichTextDocument | CaseStudyDocument): void;
};
// Editing mode is on only when the editor's preview mounts the renderer with
// it. Published pages, the full-page preview and setup Review never set it,
// so their markup has no field markers.
export const EditingContext = createContext<FieldEditing | null>(null);

const ID = "[a-zA-Z0-9][a-zA-Z0-9_-]{0,127}";
// The fields the canvas edits, named by draft ids: `profile.name`,
// `components.{id}.title` and `components.{id}.body` (a text section) or
// `components.{id}.entries.{id}.{key}` (a project or work entry), and
// `components.{id}.entries.{id}.caseStudy.body` (a project's case study). A
// body is rich text; every other field is plain text.
export const canvasFieldSchema = z
  .string()
  .max(320)
  .regex(
    new RegExp(
      `^(?:profile\\.(?:name|bio|location)|components\\.${ID}\\.(?:title|body|entries\\.${ID}\\.(?:title|summary|contribution|role|organization|description|caseStudy\\.body)))$`,
    ),
  );
export type CanvasField = z.infer<typeof canvasFieldSchema>;
export type ProfileFieldKey = "name" | "bio" | "location";
export type EntryFieldKey =
  | "title"
  | "summary"
  | "contribution"
  | "role"
  | "organization"
  | "description";
export const profileField = (key: ProfileFieldKey): CanvasField =>
  `profile.${key}`;
export const sectionTitleField = (componentId: string): CanvasField =>
  `components.${componentId}.title`;
export const sectionBodyField = (componentId: string): CanvasField =>
  `components.${componentId}.body`;
export const caseStudyBodyField = (
  componentId: string,
  entryId: string,
): CanvasField => `components.${componentId}.entries.${entryId}.caseStudy.body`;
/** Whether a case study body, which can hold images. */
export const isCaseStudyField = (field: CanvasField) =>
  field.endsWith(".caseStudy.body");
/** Whether a canvas field holds rich text, sent over the bridge as JSON. */
export const isRichField = (field: CanvasField) => field.endsWith(".body");
export const entryField = (
  componentId: string,
  entryId: string,
  key: EntryFieldKey,
): CanvasField => `components.${componentId}.entries.${entryId}.${key}`;

function EditableText({
  editing,
  field,
  label,
  value,
  multiline,
}: {
  editing: FieldEditing;
  field: CanvasField;
  label: string;
  value: string;
  multiline: boolean;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    if (ref.current) editing.sync(ref.current, value, multiline);
  });
  return (
    // biome-ignore lint/a11y/useSemanticElements: the field is the portfolio's own text, edited in place; an input would change its layout and type.
    <span
      ref={ref}
      className="pf-field"
      role="textbox"
      tabIndex={0}
      aria-label={label}
      aria-multiline={multiline ? "true" : undefined}
      data-field={field}
      data-placeholder={label}
      data-multiline={multiline ? "" : undefined}
    />
  );
}

/**
 * Owner text that the canvas can edit. Outside editing mode, or without a
 * field address, it is the plain value, or `fallback` when empty.
 */
export function Editable({
  field,
  label,
  value,
  fallback,
  multiline = false,
}: {
  field: CanvasField | undefined;
  label: string;
  value: string;
  fallback: string;
  multiline?: boolean;
}): ReactNode {
  const editing = useContext(EditingContext);
  if (!editing || !field) return value || fallback;
  return (
    <EditableText
      editing={editing}
      field={field}
      label={label}
      value={value}
      multiline={multiline}
    />
  );
}
