import type { CanvasField, FieldEditing } from "./editable";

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
// A field being edited keeps its DOM: an update writes the text only while
// the field is not focused, or after an undo or redo from inside it.
export const fieldEditing: FieldEditing = {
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
const SECTION = "[data-component-id], [data-component=profile]";

/**
 * Plain text editing in the editor's canvas. The fields only propose values:
 * each change goes to the parent as `edit`, and the parent decides. The
 * parent also says whether the draft is editable and which fields have
 * issues.
 */
export function attachCanvasFields(options: {
  root: HTMLElement;
  edit(path: CanvasField, value: string): void;
  // A field took focus. Its section becomes the selection.
  enter(section: HTMLElement): void;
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
    layer.replaceChildren(...shown);
    place();
    if (pendingFocus) focus(pendingFocus);
  }
  function focus(value: CanvasField) {
    const field = find(value);
    if (!field) {
      // The field's section or entry is still rendering.
      pendingFocus = value;
      return;
    }
    pendingFocus = null;
    const box = field.getBoundingClientRect();
    if (box.top < 0 || box.bottom > window.innerHeight)
      window.scrollTo({
        top: Math.max(0, scrollY + box.top - window.innerHeight / 3),
        behavior: "instant",
      });
    field.focus({ preventScroll: true });
    caretToEnd(field);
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
      const section = field.closest(SECTION);
      const siblings = [...root.querySelectorAll<HTMLElement>(FIELD)].filter(
        (item) => item.closest(SECTION) === section,
      );
      const next =
        siblings[siblings.indexOf(field) + (event.shiftKey ? -1 : 1)];
      if (!next) return;
      event.preventDefault();
      next.focus();
      caretToEnd(next);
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
    const field = fieldOf(event.target);
    const section = field?.closest<HTMLElement>(SECTION);
    if (section) options.enter(section);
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
      resize.disconnect();
      root.removeEventListener("input", input);
      root.removeEventListener("beforeinput", beforeInput);
      root.removeEventListener("keydown", keydown);
      root.removeEventListener("paste", paste);
      root.removeEventListener("focusin", focusIn);
      root.removeEventListener("focusout", focusOut);
      root.removeEventListener("click", click);
      removeEventListener("resize", place);
      layer.remove();
    },
  };
}
