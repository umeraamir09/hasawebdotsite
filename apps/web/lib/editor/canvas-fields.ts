import {
  type CanvasField,
  type CanvasFieldIssue,
  FIELD_TEXT_MAX,
} from "@hasaweb/components/browser";
import {
  canvasFieldSchema,
  entryField,
  profileField,
  sectionTitleField,
} from "@hasaweb/components/editable";
import { BIO_MAX, type DraftDoc } from "@hasaweb/schema";
import type { DraftController } from "../draft/controller";
import type { DraftState, FieldPath } from "../draft/types";
import { editEditorField, UNFINISHED_INPUT } from "./fields";

const PROFILE = new Set(["name", "bio", "location"]);
const ENTRY_FIELDS: Partial<Record<string, ReadonlySet<string>>> = {
  projects: new Set(["title", "summary", "contribution"]),
  "work-experience": new Set(["role", "organization", "description"]),
};

/**
 * The draft field a canvas field names, or null. This is the allowlist for
 * the preview's `edit` messages: only the plain text fields the canvas shows,
 * on a section and entry that exist in this draft and have that field.
 */
export function canvasDraftField(
  draft: DraftDoc,
  path: string,
): FieldPath | null {
  if (!canvasFieldSchema.safeParse(path).success) return null;
  const parts = path.split(".");
  if (parts[0] === "profile") {
    const key = parts[1];
    return key && PROFILE.has(key) ? ["profile", key] : null;
  }
  const [, componentId, part, entryId, key] = parts;
  const component = draft.components.find((item) => item.id === componentId);
  if (!component || !componentId) return null;
  if (part === "title" && parts.length === 3)
    return component.type === "text"
      ? ["components", { id: componentId }, "data", "title"]
      : null;
  if (
    !entryId ||
    !key ||
    !ENTRY_FIELDS[component.type]?.has(key) ||
    !(component.type === "projects" || component.type === "work-experience") ||
    !component.data.entries.some((entry) => entry.id === entryId)
  )
    return null;
  return [
    "components",
    { id: componentId },
    "data",
    "entries",
    { id: entryId },
    key,
  ];
}

/** The canvas field for a draft field, when the canvas is where it is edited. */
export function canvasFieldOf(
  draft: DraftDoc,
  path: FieldPath,
): CanvasField | null {
  const [root, component, data, collection, entry, key] = path;
  let field: CanvasField | null = null;
  if (root === "profile" && path.length === 2 && typeof component === "string")
    field = PROFILE.has(component)
      ? profileField(component as "name" | "bio" | "location")
      : null;
  else if (
    root === "components" &&
    typeof component === "object" &&
    data === "data"
  ) {
    if (path.length === 4 && collection === "title")
      field = sectionTitleField(component.id);
    else if (
      path.length === 6 &&
      collection === "entries" &&
      typeof entry === "object" &&
      typeof key === "string"
    )
      field = entryField(
        component.id,
        entry.id,
        key as Parameters<typeof entryField>[2],
      );
  }
  return field && canvasDraftField(draft, field) ? field : null;
}

/**
 * What the canvas marks on its fields: text the draft could not take, kept
 * in this browser, and a bio over the limit Publish accepts. The list and
 * each value are clipped to what the bridge accepts, so one oversized paste
 * cannot leave the canvas read-only.
 */
export function canvasFieldIssues(state: DraftState): CanvasFieldIssue[] {
  const draft = state.working;
  if (!draft) return [];
  const issues: CanvasFieldIssue[] = [];
  for (const input of Object.values(state.inputs)) {
    const path = canvasFieldOf(draft, input.path);
    if (path && typeof input.value === "string")
      issues.push({
        path,
        message: UNFINISHED_INPUT,
        value: input.value.slice(0, FIELD_TEXT_MAX),
      });
  }
  if (
    [...draft.profile.bio].length > BIO_MAX &&
    !issues.some((issue) => issue.path === "profile.bio")
  )
    issues.push({
      path: "profile.bio",
      message: `Shorten your bio to ${BIO_MAX} characters.`,
    });
  return issues.slice(0, 256);
}

/**
 * Applies a canvas field's proposed text through the controller, which runs
 * the schema, the byte budget, history and autosave. Returns the draft field
 * it changed, or null when the field is not on the allowlist.
 */
export function applyCanvasEdit(
  controller: DraftController,
  path: string,
  value: string,
): FieldPath | null {
  const draft = controller.store.getState().working;
  const field = draft ? canvasDraftField(draft, path) : null;
  if (!field) return null;
  editEditorField(controller, field, value);
  return field;
}
