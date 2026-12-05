import type { CaseStudyDocument, RichTextDocument } from "@hasaweb/schema";
import {
  type CanvasField,
  type FieldEditing,
  isCaseStudyField,
  isRichField,
} from "./editable";

type RichDocument = RichTextDocument | CaseStudyDocument;

/** The canvas editor for a rich text slot, loaded on first focus. */
export type RichFieldEditor = {
  // The element that takes focus and keys.
  readonly dom: HTMLElement;
  // A new model document, or the owner's unfinished one after a reload. The
  // editor takes it unless the owner is typing in it.
  sync(document: RichDocument): void;
  setEditable(editable: boolean): void;
  // Puts the caret at a viewport point, such as the click that opened the
  // editor, or at the end.
  focus(at?: { x: number; y: number }): void;
  destroy(): void;
};
export type MountRichField = (options: {
  host: HTMLElement;
  document: RichDocument;
  label: string;
  // Shown while the field is empty. The label when absent.
  placeholder?: string | undefined;
  editable: boolean;
  // A case study body: it takes images, which `upload` sends to the editor.
  // It resolves with the uploaded asset's id, or rejects with the message to
  // show.
  images: boolean;
  upload(file: File): Promise<string>;
  // The owner changed the body. The value is the editor's JSON, unchecked.
  change(document: unknown): void;
  history(direction: "undo" | "redo"): void;
  // Escape: back to the section.
  leave(): void;
  // Tab and Shift+Tab that the editor did not use. True when focus moved.
  tab(back: boolean): boolean;
}) => RichFieldEditor;
export type RichFieldLoader = () => Promise<MountRichField>;

// The model value each field element last rendered, so the canvas can put it
// back when the owner leaves a field.
const rendered = new WeakMap<Element, string>();
// Focused fields waiting for an undo or redo. The next model value that
// differs from the typed text replaces it, because it did not come from
// typing.
const resyncing = new WeakSet<Element>();
function resyncField(element: Element, waiting: boolean) {
  if (waiting) resyncing.add(element);
  else resyncing.delete(element);
}
function caretToEnd(element: HTMLElement) {
  const selection = element.ownerDocument.getSelection();
  if (!selection) return;
  const range = element.ownerDocument.createRange();
  range.selectNodeContents(element);
  range.collapse(false);
  selection.removeAllRanges();
  selection.addRange(range);
}
/**
 * A field's plain text as typed: text nodes, line breaks, and the block
 * wrappers some browsers insert on Enter. A single-line field joins lines
 * with a space.
 */
export function fieldText(element: HTMLElement, multiline: boolean): string {
  let text = "";
  const walk = (node: Node) => {
    for (const child of node.childNodes) {
      if (child.nodeType === Node.TEXT_NODE) text += (child as Text).data;
      else if (child.nodeName === "BR") text += "\n";
      else if (child.nodeType === Node.ELEMENT_NODE) {
        if (
          (child.nodeName === "DIV" || child.nodeName === "P") &&
          text &&
          !text.endsWith("\n")
        )
          text += "\n";
        walk(child);
      }
    }
  };
  walk(element);
  // A trailing break only holds the caret on an empty last line.
  if (element.lastChild?.nodeName === "BR" && text.endsWith("\n"))
    text = text.slice(0, -1);
  return multiline ? text : text.replace(/\n+/g, " ");
}
// The model document each rich slot last rendered, and its mounted editor.
const richRendered = new WeakMap<Element, RichDocument>();
const richEditors = new WeakMap<Element, RichFieldEditor>();

// A field being edited keeps its DOM: an update writes the text only while
// the field is not focused, or after an undo or redo from inside it.
export const fieldEditing: FieldEditing = {
  rich(slot, document) {
    richRendered.set(slot, document);
    richEditors.get(slot)?.sync(document);
  },
  sync(element, value, multiline) {
    rendered.set(element, value);
    if (fieldText(element, multiline) === value) return;
    if (element.ownerDocument.activeElement !== element)
      element.textContent = value;
    else if (resyncing.has(element)) {
      resyncing.delete(element);
      element.textContent = value;
      caretToEnd(element);
    }
  },
};

// A field the draft could not take as typed, or that blocks Publish as it
// is. `value` is the owner's unfinished text, shown instead of the model's.
export type CanvasFieldIssue = {
  path: CanvasField;
  message: string;
  value?: string | undefined;
};
const FIELD = "[data-field]";
const RICH = "[data-rich-field]";
const VIEW = "[data-rich-view]";
const SECTION = "[data-component-id], [data-component=profile]";

/**
 * Plain text editing in the editor's canvas. The fields only propose values:
 * each change goes to the parent as `edit`, and the parent decides. The
 * parent also says whether the draft is editable and which fields have
 * issues.
 */
export function attachCanvasFields(options: {
  root: HTMLElement;
  // A plain field's text, or a rich field's document as JSON.
  edit(path: CanvasField, value: string): void;
  // The canvas rich text editor, loaded the first time a body takes focus.
  loadRich?: RichFieldLoader | undefined;
  // A field took focus. Its section becomes the selection.
  enter(section: HTMLElement): void;
  // An image for a case study body, uploaded by the editor.
  upload(path: CanvasField, file: File): Promise<string>;
  history(direction: "undo" | "redo"): void;
}) {
  const { root } = options;
  const document = root.ownerDocument;
  let editable = false;
  let issues = new Map<string, CanvasFieldIssue>();
  let pendingFocus: CanvasField | null = null;
  // The last value each field proposed, so leaving a field does not put back
  // a model value that is about to catch up.
  const proposed = new WeakMap<Element, string>();
  const layer = document.createElement("div");
  layer.className = "hw-field-issues";
  root.insertAdjacentElement("afterend", layer);
  let messages: { field: HTMLElement; message: HTMLElement }[] = [];

  const fieldOf = (target: EventTarget | null) =>
    target instanceof Element ? target.closest<HTMLElement>(FIELD) : null;
  const multiline = (field: HTMLElement) =>
    field.hasAttribute("data-multiline");
  const path = (field: HTMLElement) => field.dataset.field as CanvasField;
  const find = (value: string) =>
    root.querySelector<HTMLElement>(`[data-field="${CSS.escape(value)}"]`);
  const findRich = (value: string) =>
    root.querySelector<HTMLElement>(`[data-rich-field="${CSS.escape(value)}"]`);
  const slotOf = (target: EventTarget | null) =>
    target instanceof Element ? target.closest<HTMLElement>(RICH) : null;
  const richPath = (slot: HTMLElement) => slot.dataset.richField as CanvasField;
  // The owner's unfinished body, kept in this browser, replaces the model's.
  const richIssue = (slot: HTMLElement): RichDocument | undefined => {
    const value = issues.get(richPath(slot))?.value;
    if (value === undefined) return undefined;
    try {
      return JSON.parse(value) as RichDocument;
    } catch {
      return undefined;
    }
  };
  // Editors mounted by this canvas, so a removed slot's editor is destroyed.
  const mounted = new Set<HTMLElement>();
  const opening = new Map<HTMLElement, Promise<RichFieldEditor | null>>();
  let loader: Promise<MountRichField> | null = null;
  function openRich(slot: HTMLElement): Promise<RichFieldEditor | null> {
    const existing = richEditors.get(slot);
    if (existing) return Promise.resolve(existing);
    const pending = opening.get(slot);
    if (pending) return pending;
    if (!options.loadRich) return Promise.resolve(null);
    loader ??= options.loadRich();
    const opened = loader.then((mount) => {
      opening.delete(slot);
      const document = richIssue(slot) ?? richRendered.get(slot);
      if (!slot.isConnected || !document || richEditors.has(slot)) return null;
      const host = slot.ownerDocument.createElement("div");
      host.className = "pf-rich-host";
      slot.appendChild(host);
      const path = richPath(slot);
      const view = slot.querySelector<HTMLElement>(VIEW);
      const editor = mount({
        host,
        document,
        label: view?.getAttribute("aria-label") ?? "Section body",
        placeholder: view?.getAttribute("data-placeholder") ?? undefined,
        editable,
        images: isCaseStudyField(path) && slot.hasAttribute("data-rich-images"),
        upload: (file) => options.upload(path, file),
        change(value) {
          options.edit(path, JSON.stringify(value));
        },
        history: options.history,
        leave() {
          leave(editor.dom);
        },
        tab(back) {
          return move(editor.dom, back);
        },
      });
      editor.dom.dataset.richEditor = path;
      if (view) view.hidden = true;
      richEditors.set(slot, editor);
      mounted.add(slot);
      mark(slot);
      return editor;
    });
    opening.set(slot, opened);
    return opened;
  }
  function sweep() {
    for (const slot of mounted) {
      if (slot.isConnected) continue;
      richEditors.get(slot)?.destroy();
      richEditors.delete(slot);
      mounted.delete(slot);
    }
  }
  // Editable state and issue marks on a rich slot's view and editor.
  function mark(slot: HTMLElement) {
    const editor = richEditors.get(slot);
    const view = slot.querySelector<HTMLElement>(VIEW);
    const issue = issues.get(richPath(slot));
    for (const target of [view, editor?.dom]) {
      if (!target) continue;
      if (editable) target.removeAttribute("aria-disabled");
      else target.setAttribute("aria-disabled", "true");
      if (issue) target.setAttribute("aria-invalid", "true");
      else {
        target.removeAttribute("aria-invalid");
        target.removeAttribute("aria-describedby");
      }
    }
    editor?.setEditable(editable);
    const recovered = richIssue(slot);
    if (recovered && editor) editor.sync(recovered);
  }
  // The element a field takes focus on: a plain field, a rich slot's editor,
  // or its static view before the editor loads.
  const focusTarget = (field: HTMLElement) =>
    field.matches(RICH)
      ? (richEditors.get(field)?.dom ??
        field.querySelector<HTMLElement>(VIEW) ??
        field)
      : field;
  // Tab and Shift+Tab move between the fields of one section.
  function move(from: HTMLElement, back: boolean) {
    const section = from.closest(SECTION);
    const siblings = [
      ...root.querySelectorAll<HTMLElement>(`${FIELD}, ${RICH}`),
    ].filter((item) => item.closest(SECTION) === section);
    const current = siblings.findIndex(
      (item) => item === from || item.contains(from),
    );
    const next = siblings[current + (back ? -1 : 1)];
    if (!next) return false;
    const target = focusTarget(next);
    target.focus();
    if (target.matches(FIELD)) caretToEnd(target);
    return true;
  }

  function place() {
    for (const { field, message } of messages) {
      const box = field.getBoundingClientRect();
      Object.assign(message.style, {
        left: `${Math.max(2, box.left + scrollX)}px`,
        top: `${box.bottom + scrollY + 4}px`,
      });
    }
  }
  function refresh() {
    messages = [];
    const shown: HTMLElement[] = [];
    let serial = 0;
    for (const field of root.querySelectorAll<HTMLElement>(FIELD)) {
      if (editable) {
        field.setAttribute("contenteditable", "plaintext-only");
        field.removeAttribute("aria-disabled");
      } else {
        field.removeAttribute("contenteditable");
        field.setAttribute("aria-disabled", "true");
      }
      field.spellcheck = true;
      const issue = issues.get(path(field));
      if (!issue) {
        field.removeAttribute("aria-invalid");
        field.removeAttribute("aria-describedby");
        continue;
      }
      if (
        issue.value !== undefined &&
        document.activeElement !== field &&
        fieldText(field, multiline(field)) !== issue.value
      )
        field.textContent = issue.value;
      const message = document.createElement("p");
      message.className = "hw-field-issue";
      message.id = `hw-field-issue-${++serial}`;
      message.textContent = issue.message;
      field.setAttribute("aria-invalid", "true");
      field.setAttribute("aria-describedby", message.id);
      messages.push({ field, message });
      shown.push(message);
    }
    sweep();
    for (const slot of root.querySelectorAll<HTMLElement>(RICH)) {
      const issue = issues.get(richPath(slot));
      // An unfinished body shows in the editor, so the owner can repair it.
      if (issue?.value !== undefined && !richEditors.has(slot))
        void openRich(slot);
      mark(slot);
      if (!issue) continue;
      const message = document.createElement("p");
      message.className = "hw-field-issue";
      message.id = `hw-field-issue-${++serial}`;
      message.textContent = issue.message;
      const target = focusTarget(slot);
      target.setAttribute("aria-describedby", message.id);
      messages.push({ field: slot, message });
      shown.push(message);
    }
    layer.replaceChildren(...shown);
    place();
    if (pendingFocus) focus(pendingFocus);
  }
  function focus(value: CanvasField) {
    if (isRichField(value)) {
      const slot = findRich(value);
      if (!slot) {
        pendingFocus = value;
        return;
      }
      pendingFocus = null;
      reveal(slot);
      void openRich(slot).then((editor) => editor?.focus());
      return;
    }
    const field = find(value);
    if (!field) {
      // The field's section or entry is still rendering.
      pendingFocus = value;
      return;
    }
    pendingFocus = null;
    reveal(field);
    field.focus({ preventScroll: true });
    caretToEnd(field);
  }
  function reveal(field: HTMLElement) {
    const box = field.getBoundingClientRect();
    if (box.top < 0 || box.bottom > window.innerHeight)
      window.scrollTo({
        top: Math.max(0, scrollY + box.top - window.innerHeight / 3),
        behavior: "instant",
      });
  }
  // Escape, or Enter in a single-line field, returns to the section.
  function leave(field: HTMLElement) {
    const section = field.closest<HTMLElement>(SECTION);
    field.blur();
    section?.focus({ preventScroll: true });
  }
  function input(event: Event) {
    const field = fieldOf(event.target);
    if (!field || !editable) return;
    resyncField(field, false);
    const value = fieldText(field, multiline(field));
    // An emptied field can keep a stray break, which hides the placeholder.
    if (!value && field.childNodes.length) field.replaceChildren();
    proposed.set(field, value);
    options.edit(path(field), value);
  }
  function beforeInput(event: InputEvent) {
    const field = fieldOf(event.target);
    if (!field) return;
    if (
      event.inputType === "historyUndo" ||
      event.inputType === "historyRedo"
    ) {
      event.preventDefault();
      resyncField(field, true);
      options.history(event.inputType === "historyUndo" ? "undo" : "redo");
    } else if (
      !multiline(field) &&
      (event.inputType === "insertParagraph" ||
        event.inputType === "insertLineBreak")
    )
      event.preventDefault();
  }
  function keydown(event: KeyboardEvent) {
    const field = fieldOf(event.target);
    if (!field || event.isComposing) return;
    const mod = event.metaKey || event.ctrlKey;
    if (mod && !event.altKey && event.key.toLowerCase() === "z") {
      // One undo stack: the draft history, not the browser's.
      event.preventDefault();
      resyncField(field, true);
      options.history(event.shiftKey ? "redo" : "undo");
    } else if (
      event.key === "Escape" ||
      (event.key === "Enter" && !multiline(field) && !mod)
    ) {
      event.preventDefault();
      leave(field);
    } else if (event.key === "Tab" && !mod && !event.altKey) {
      if (move(field, event.shiftKey)) event.preventDefault();
    }
  }
  function paste(event: ClipboardEvent) {
    const field = fieldOf(event.target);
    if (!field) return;
    event.preventDefault();
    if (!editable) return;
    let text = (event.clipboardData?.getData("text/plain") ?? "").replace(
      /\r\n?/g,
      "\n",
    );
    if (!multiline(field)) text = text.replace(/\s*\n\s*/g, " ");
    document.execCommand("insertText", false, text);
  }
  function focusIn(event: FocusEvent) {
    const field = fieldOf(event.target) ?? slotOf(event.target);
    const section = field?.closest<HTMLElement>(SECTION);
    if (section) options.enter(section);
    // A body's static view loads the editor and hands it focus.
    const view =
      event.target instanceof HTMLElement && event.target.matches(VIEW)
        ? event.target
        : null;
    const slot = view && slotOf(view);
    // A click on the static view puts the caret where it landed.
    const at = pointer?.view === view ? pointer : undefined;
    pointer = null;
    if (slot && editable)
      void openRich(slot).then((editor) => {
        if (editor && slot.ownerDocument.activeElement === view)
          editor.focus(at && { x: at.x, y: at.y });
      });
  }
  let pointer: { view: Element; x: number; y: number } | null = null;
  function pointerDown(event: PointerEvent) {
    const view =
      event.target instanceof Element ? event.target.closest(VIEW) : null;
    pointer = view ? { view, x: event.clientX, y: event.clientY } : null;
  }
  function focusOut(event: FocusEvent) {
    const field = fieldOf(event.target);
    if (!field) return;
    resyncField(field, false);
    const issue = issues.get(path(field));
    const model = rendered.get(field);
    const typed = proposed.get(field);
    const shown =
      issue?.value ??
      (typed === undefined || typed === model ? model : undefined);
    if (shown !== undefined && fieldText(field, multiline(field)) !== shown)
      field.textContent = shown;
  }
  // A field inside a link, such as an organization with its site, edits
  // instead of following the link.
  function click(event: MouseEvent) {
    if (fieldOf(event.target)?.closest("a")) event.preventDefault();
  }
  const resize = new ResizeObserver(place);
  resize.observe(root);
  root.addEventListener("input", input);
  root.addEventListener("beforeinput", beforeInput);
  root.addEventListener("keydown", keydown);
  root.addEventListener("paste", paste);
  root.addEventListener("focusin", focusIn);
  root.addEventListener("pointerdown", pointerDown);
  root.addEventListener("focusout", focusOut);
  root.addEventListener("click", click);
  addEventListener("resize", place);
  return {
    refresh,
    focus,
    state(next: { editable: boolean; issues: readonly CanvasFieldIssue[] }) {
      editable = next.editable;
      issues = new Map(next.issues.map((issue) => [issue.path, issue]));
      refresh();
    },
    dispose() {
      for (const slot of mounted) {
        richEditors.get(slot)?.destroy();
        richEditors.delete(slot);
      }
      mounted.clear();
      resize.disconnect();
      root.removeEventListener("input", input);
      root.removeEventListener("beforeinput", beforeInput);
      root.removeEventListener("keydown", keydown);
      root.removeEventListener("paste", paste);
      root.removeEventListener("focusin", focusIn);
      root.removeEventListener("pointerdown", pointerDown);
      root.removeEventListener("focusout", focusOut);
      root.removeEventListener("click", click);
      removeEventListener("resize", place);
      layer.remove();
    },
  };
}
