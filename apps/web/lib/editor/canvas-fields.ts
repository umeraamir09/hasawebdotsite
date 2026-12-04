import {
  type CanvasField,
  type CanvasFieldIssue,
  FIELD_TEXT_MAX,
  RICH_TEXT_JSON_MAX,
} from "@hasaweb/components/browser";
import {
  canvasFieldSchema,
  caseStudyBodyField,
  entryField,
  isCaseStudyField,
  isRichField,
  profileField,
  sectionBodyField,
  sectionTitleField,
} from "@hasaweb/components/editable";
import { BIO_MAX, type DraftDoc, emptyRichText } from "@hasaweb/schema";
import type { DraftController } from "../draft/controller";
import { getAt, resolveField } from "../draft/planner";
import type { DraftState, FieldPath } from "../draft/types";
import { editEditorField, UNFINISHED_INPUT } from "./fields";

const PROFILE = new Set(["name", "bio", "location"]);
const ENTRY_FIELDS: Partial<Record<string, ReadonlySet<string>>> = {
  projects: new Set(["title", "summary", "contribution"]),
  "work-experience": new Set(["role", "organization", "description"]),
};

/**
 * The draft field a canvas field names, or null. This is the allowlist for
 * the preview's `edit` messages: only the text fields the canvas shows, on a
 * section and entry that exist in this draft and have that field.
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
  // A case study body, on a project that has a case study.
  if (parts.length === 6 && key === "caseStudy")
    return entryId &&
      component.type === "projects" &&
      component.data.entries.some(
        (entry) => entry.id === entryId && entry.caseStudy,
      )
      ? [
          "components",
          { id: componentId },
          "data",
          "entries",
          { id: entryId },
          "caseStudy",
          "body",
        ]
      : null;
  if ((part === "title" || part === "body") && parts.length === 3)
    return component.type === "text"
      ? ["components", { id: componentId }, "data", part]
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
  const [root, component, data, collection, entry, key, part] = path;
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
    else if (path.length === 4 && collection === "body")
      field = sectionBodyField(component.id);
    else if (
      path.length === 7 &&
      collection === "entries" &&
      typeof entry === "object" &&
      key === "caseStudy" &&
      part === "body"
    )
      field = caseStudyBodyField(component.id, entry.id);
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
    if (!path) continue;
    if (isRichField(path)) {
      // A body goes whole or not at all: clipped JSON would not parse.
      const value = JSON.stringify(input.value);
      issues.push({
        path,
        message: UNFINISHED_INPUT,
        ...(value.length <= RICH_TEXT_JSON_MAX ? { value } : {}),
      });
    } else if (typeof input.value === "string")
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

// The asset ids a case study body holds.
function bodyImages(value: unknown): string[] {
  if (!value || typeof value !== "object" || !("content" in value)) return [];
  const { content } = value;
  if (!Array.isArray(content)) return [];
  return content.flatMap((node: unknown) =>
    node &&
    typeof node === "object" &&
    "type" in node &&
    node.type === "image" &&
    "attrs" in node &&
    node.attrs &&
    typeof node.attrs === "object" &&
    "assetId" in node.attrs &&
    typeof node.attrs.assetId === "string"
      ? [node.attrs.assetId]
      : [],
  );
}

/**
 * Applies a canvas field's proposed value through the controller, which runs
 * the schema, the byte budget, history and autosave. A body arrives as JSON.
 * Returns the draft field it changed, or null when the field is not on the
 * allowlist, the body is not JSON, or a case study body names an image that
 * is neither in it already nor one the editor uploaded (`uploaded`).
 */
export function applyCanvasEdit(
  controller: DraftController,
  path: string,
  value: string,
  uploaded: ReadonlySet<string> = new Set(),
): FieldPath | null {
  const draft = controller.store.getState().working;
  const field = draft ? canvasDraftField(draft, path) : null;
  if (!draft || !field) return null;
  let proposed: unknown = value;
  if (isRichField(path as CanvasField)) {
    try {
      proposed = JSON.parse(value);
    } catch {
      return null;
    }
  }
  if (isCaseStudyField(path as CanvasField)) {
    let current: unknown;
    try {
      current = getAt(draft, resolveField(draft, field));
    } catch {
      return null;
    }
    // A body kept in this browser after it did not fit counts as its own.
    const unfinished =
      controller.store.getState().inputs[JSON.stringify(field)]?.value;
    const known = new Set([
      ...bodyImages(current),
      ...bodyImages(unfinished),
      ...uploaded,
    ]);
    if (bodyImages(proposed).some((id) => !known.has(id))) return null;
  }
  const [, component, , key] = field;
  const sampleText =
    typeof component === "object" &&
    draft.samples[`components.${component.id}`] !== undefined &&
    draft.components.find((item) => item.id === component.id)?.type === "text";
  if (!sampleText || typeof component !== "object") {
    editEditorField(controller, field, proposed);
    return field;
  }
  // The canvas shows an untouched sample text section as empty fields.
  // Typing in one accepts the section with the other field empty, in the
  // same history step.
  if (!controller.edit(field, proposed)) return field;
  const next = structuredClone(controller.store.getState().working);
  const section = next?.components.find((item) => item.id === component.id);
  if (next && section?.type === "text") {
    if (key === "title") section.data.body = emptyRichText();
    else section.data.title = "";
    delete next.samples[`components.${component.id}`];
    controller.update(next);
  }
  return field;
}
