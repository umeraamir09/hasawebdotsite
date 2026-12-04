// The canvas rich text editor. The preview child loads this module the first
// time a text section's body takes focus, so the preview's first load does
// not carry TipTap. It mounts a plain `@tiptap/core` editor in the body's
// slot, with the portfolio's own styles, and a format bar in the editor's
// pixel look, docked at the bottom of the canvas outside `#preview-root`.
import type {
  MountRichField,
  RichFieldEditor,
} from "@hasaweb/components/browser";
import {
  caseStudyRichTextContentSchema,
  richTextContentSchema,
  safeLinkSchema,
} from "@hasaweb/schema";
import { Editor, Extension, type JSONContent } from "@tiptap/core";
import { type ResolvedPos, Slice } from "@tiptap/pm/model";
import { NodeSelection } from "@tiptap/pm/state";
import { Marked } from "marked";
import { richTextExtensions } from "../rich-text/extensions";
import { type FormatIconName, formatIcon } from "./format-icons";

const escapeHtml = (text: string) =>
  text.replace(
    /[&<>"']/g,
    (character) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[character] ?? character,
  );

// Markdown pasted as plain text becomes HTML, which the editor's schema then
// parses like any pasted HTML. Raw HTML and images in the markdown stay as
// their text, so nothing is dropped and no markup is trusted.
const markdown = new Marked({
  gfm: true,
  breaks: false,
  renderer: {
    // `#` is the body's top heading, stored as level 2 like the shortcut.
    heading({ tokens, depth }) {
      const level = Math.min(depth + 1, 6);
      return `<h${level}>${this.parser.parseInline(tokens)}</h${level}>`;
    },
    html: ({ text }) => escapeHtml(text),
    image: ({ text }) => escapeHtml(text),
  },
});
export function markdownToHtml(text: string): string {
  return markdown.parse(text, { async: false });
}

/**
 * A copied line pastes into the line at the caret, as text does in any
 * editor, instead of as a block of its own. A whole-line copy is one closed
 * textblock, often with the empty start of the next one. A heading pasted
 * on an empty line stays a heading.
 */
export function pasteInline(slice: Slice, $from: ResolvedPos): Slice {
  let content = slice.content;
  const last = content.lastChild;
  if (content.childCount === 2 && last?.isTextblock && !last.content.size)
    content = content.cut(0, content.size - last.nodeSize);
  const block = content.firstChild;
  if (
    content.childCount !== 1 ||
    !block?.isTextblock ||
    !$from.parent.isTextblock ||
    (block.type !== $from.parent.type && !$from.parent.content.size)
  )
    return slice;
  return new Slice(content, 1, 1);
}

/**
 * A document in the schema's key order, for comparison, or null. A case
 * study body (`images`) can also hold images.
 */
export function canonicalDocument(
  value: unknown,
  images = false,
): string | null {
  const parsed = (
    images ? caseStudyRichTextContentSchema : richTextContentSchema
  ).safeParse(value);
  return parsed.success ? JSON.stringify(parsed.data) : null;
}

/**
 * Where an image goes in the body: the top-level position after the block
 * that holds `$pos`, never inside a list or a paragraph.
 */
export function imageIndex($pos: ResolvedPos): number {
  return $pos.depth > 0 ? $pos.index(0) + 1 : $pos.index(0);
}

// What the format bar does with a case study body's images.
type ImageTools = {
  // Uploads each file and inserts it after the block at the caret.
  insert(files: File[]): void;
  // Uploads the file in place of the image at `pos`.
  replace(file: File, pos: number): void;
  uploading(): boolean;
};
// The image the selection holds, if any.
function selectedImage(editor: Editor) {
  const { selection } = editor.state;
  return selection instanceof NodeSelection &&
    selection.node.type.name === "image"
    ? { node: selection.node, pos: selection.from }
    : null;
}

// Each tool's hint names the shortcut or markdown that does the same, so the
// bar teaches the keyboard.
const BLOCKS = [
  { label: "Paragraph", icon: "paragraph", hint: "Mod+Alt+0", level: 0 },
  { label: "Heading", icon: "heading-2", hint: "# ", level: 2 },
  { label: "Subheading", icon: "heading-3", hint: "## ", level: 3 },
  { label: "Small heading", icon: "heading-4", hint: "### ", level: 4 },
] as const;
const MAC = /Mac|iPhone|iPad/.test(globalThis.navigator?.platform ?? "");
function hinted(label: string, hint: string) {
  if (!hint) return label;
  const keys = MAC
    ? hint.replace("Mod+", "⌘").replace("Alt+", "⌥").replace("Shift+", "⇧")
    : hint.replace("Mod+", "Ctrl+");
  return `${label}  ${keys.trim()}`;
}
const LINK_INVALID = "Use a complete http://, https:// or mailto: destination.";

type Toolbar = ReturnType<typeof createToolbar>;
let shared: Toolbar | null = null;

// One toolbar serves whichever body has focus.
function createToolbar(document: Document) {
  let editor: Editor | null = null;
  let images: ImageTools | null = null;
  const bar = document.createElement("div");
  bar.className = "hw-format";
  bar.hidden = true;
  const tools = document.createElement("div");
  tools.className = "hw-format-tools";
  tools.setAttribute("role", "toolbar");
  tools.setAttribute("aria-label", "Text formatting");
  bar.appendChild(tools);
  const divider = () => {
    const line = document.createElement("span");
    line.className = "hw-format-divider";
    line.setAttribute("aria-hidden", "true");
    tools.appendChild(line);
  };
  const button = (
    label: string,
    name: FormatIconName,
    hint: string,
    run: () => void,
  ) => {
    const item = document.createElement("button");
    item.type = "button";
    item.className = "hw-format-button";
    item.setAttribute("aria-label", label);
    item.setAttribute("aria-pressed", "false");
    item.title = hinted(label, hint);
    item.replaceChildren(formatIcon(name));
    // The editor keeps focus and its selection.
    item.addEventListener("mousedown", (event) => event.preventDefault());
    item.addEventListener("click", run);
    tools.appendChild(item);
    return item;
  };
  // Focuses the editor now. TipTap's focus() waits a frame, and hiding the
  // link form in that frame would leave the field.
  const chain = () => {
    if (!editor) throw new Error("No body is being edited");
    editor.view.focus();
    return editor.chain();
  };
  const blocks = BLOCKS.map((block) => ({
    block,
    element: button(block.label, block.icon, block.hint, () =>
      block.level
        ? chain().toggleHeading({ level: block.level }).run()
        : chain().setParagraph().run(),
    ),
  }));
  divider();
  const bold = button("Bold", "bold", "Mod+B", () =>
    chain().toggleBold().run(),
  );
  const italic = button("Italic", "italic", "Mod+I", () =>
    chain().toggleItalic().run(),
  );
  divider();
  const bullets = button("Bulleted list", "list-bullet", "- ", () =>
    chain().toggleBulletList().run(),
  );
  const numbers = button("Numbered list", "list-number", "1. ", () =>
    chain().toggleOrderedList().run(),
  );
  divider();
  const link = button("Link", "link", "Mod+K", () => openLink());
  // A case study body's images: one picker serves insert and replace.
  const imageDivider = document.createElement("span");
  imageDivider.className = "hw-format-divider";
  imageDivider.setAttribute("aria-hidden", "true");
  tools.appendChild(imageDivider);
  const picker = document.createElement("input");
  picker.type = "file";
  picker.accept = "image/jpeg,image/png,image/webp";
  picker.hidden = true;
  picker.tabIndex = -1;
  let picked: ((file: File) => void) | null = null;
  picker.addEventListener("change", () => {
    const file = picker.files?.[0];
    picker.value = "";
    if (file) picked?.(file);
    picked = null;
  });
  function choose(then: (file: File) => void) {
    picked = then;
    picker.click();
  }
  const image = button("Image", "photo", "", () =>
    choose((file) => images?.insert([file])),
  );
  bar.appendChild(picker);

  // The link form opens above the bar.
  const form = document.createElement("div");
  form.className = "hw-format-link";
  form.hidden = true;
  const field = document.createElement("label");
  field.className = "hw-format-link-field";
  const caption = document.createElement("span");
  caption.textContent = "Link destination";
  const input = document.createElement("input");
  input.type = "url";
  input.spellcheck = false;
  input.autocomplete = "off";
  field.replaceChildren(caption, input);
  const error = document.createElement("p");
  error.className = "hw-format-link-error";
  error.id = "hw-format-link-error";
  error.hidden = true;
  const actions = document.createElement("div");
  actions.className = "hw-format-link-actions";
  const remove = document.createElement("button");
  remove.type = "button";
  remove.className = "hw-format-link-remove";
  remove.textContent = "Remove link";
  const apply = document.createElement("button");
  apply.type = "button";
  apply.className = "hw-format-link-apply";
  apply.textContent = "Apply link";
  actions.replaceChildren(remove, apply);
  form.replaceChildren(field, error, actions);
  bar.appendChild(form);

  // A selected image: its description, which is also its caption, and
  // replace and remove.
  const figure = document.createElement("div");
  figure.className = "hw-format-link hw-format-image";
  figure.hidden = true;
  const altField = document.createElement("label");
  altField.className = "hw-format-link-field";
  const altCaption = document.createElement("span");
  altCaption.textContent = "Image description";
  const alt = document.createElement("input");
  alt.type = "text";
  alt.autocomplete = "off";
  altField.replaceChildren(altCaption, alt);
  const figureActions = document.createElement("div");
  figureActions.className = "hw-format-link-actions";
  const removeImage = document.createElement("button");
  removeImage.type = "button";
  removeImage.className = "hw-format-link-remove";
  removeImage.textContent = "Remove image";
  const replaceImage = document.createElement("button");
  replaceImage.type = "button";
  replaceImage.className = "hw-format-link-apply";
  replaceImage.textContent = "Replace image";
  figureActions.replaceChildren(removeImage, replaceImage);
  figure.replaceChildren(altField, figureActions);
  bar.appendChild(figure);
  document.body.appendChild(bar);
  alt.addEventListener("input", () => {
    const selected = editor && selectedImage(editor);
    if (!editor || !selected) return;
    // The editor keeps the image selected, so typing goes on here.
    editor.view.dispatch(
      editor.state.tr.setNodeMarkup(selected.pos, undefined, {
        ...selected.node.attrs,
        alt: alt.value,
      }),
    );
  });
  removeImage.addEventListener("click", () => {
    const selected = editor && selectedImage(editor);
    if (!editor || !selected) return;
    editor.view.dispatch(
      editor.state.tr.delete(
        selected.pos,
        selected.pos + selected.node.nodeSize,
      ),
    );
    editor.commands.focus();
  });
  replaceImage.addEventListener("click", () => {
    const selected = editor && selectedImage(editor);
    if (!selected) return;
    choose((file) => images?.replace(file, selected.pos));
  });

  function fail(message: string) {
    error.textContent = message;
    error.hidden = false;
    input.setAttribute("aria-invalid", "true");
    input.setAttribute("aria-describedby", error.id);
  }
  function clearError() {
    error.hidden = true;
    input.removeAttribute("aria-invalid");
    input.removeAttribute("aria-describedby");
  }
  // The image panel follows the selection; the link form wins.
  function showFigure() {
    const selected = editor && images && selectedImage(editor);
    figure.hidden = !selected || !form.hidden;
    if (selected && document.activeElement !== alt)
      alt.value =
        typeof selected.node.attrs.alt === "string"
          ? selected.node.attrs.alt
          : "";
    const off = !editor?.isEditable || Boolean(images?.uploading());
    alt.disabled = off;
    removeImage.disabled = off;
    replaceImage.disabled = off;
  }
  function closeLink(refocus: boolean) {
    form.hidden = true;
    clearError();
    if (refocus) editor?.commands.focus();
    place();
  }
  function openLink() {
    if (!editor) return;
    input.value = editor.getAttributes("link").href ?? "";
    clearError();
    form.hidden = false;
    place();
    input.focus();
  }
  function applyLink() {
    if (!editor) return;
    const parsed = safeLinkSchema.safeParse(input.value.trim());
    if (!parsed.success) return fail(LINK_INVALID);
    // With nothing selected, the destination itself becomes the linked text.
    if (editor.state.selection.empty && !editor.isActive("link"))
      chain()
        .insertContent({
          type: "text",
          text: parsed.data,
          marks: [{ type: "link", attrs: { href: parsed.data } }],
        })
        .unsetMark("link")
        .run();
    else chain().extendMarkRange("link").setLink({ href: parsed.data }).run();
    closeLink(false);
  }
  apply.addEventListener("click", applyLink);
  remove.addEventListener("click", () => {
    chain().extendMarkRange("link").unsetLink().run();
    closeLink(false);
  });
  input.addEventListener("input", clearError);
  bar.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      if (event.target instanceof Node && figure.contains(event.target)) {
        editor?.commands.focus();
        return;
      }
      closeLink(true);
    } else if (event.key === "Enter" && event.target === input) {
      event.preventDefault();
      applyLink();
    }
  });

  function update() {
    if (!editor) return;
    const level = BLOCKS.find(
      (block) =>
        block.level && editor?.isActive("heading", { level: block.level }),
    )?.level;
    for (const { block, element } of blocks)
      element.setAttribute(
        "aria-pressed",
        String(
          block.level
            ? block.level === level
            : !level && editor.isActive("paragraph"),
        ),
      );
    bold.setAttribute("aria-pressed", String(editor.isActive("bold")));
    italic.setAttribute("aria-pressed", String(editor.isActive("italic")));
    bullets.setAttribute("aria-pressed", String(editor.isActive("bulletList")));
    numbers.setAttribute(
      "aria-pressed",
      String(editor.isActive("orderedList")),
    );
    link.setAttribute("aria-pressed", String(editor.isActive("link")));
    // A tool that cannot apply here, such as a heading inside a list, is off.
    const can = editor.can();
    for (const { block, element } of blocks)
      element.disabled = block.level
        ? !can.toggleHeading({ level: block.level })
        : !can.setParagraph();
    bullets.disabled = !can.toggleBulletList();
    numbers.disabled = !can.toggleOrderedList();
    if (!editor.isEditable)
      for (const item of tools.querySelectorAll("button")) item.disabled = true;
    else for (const item of [bold, italic, link]) item.disabled = false;
    image.hidden = !images;
    imageDivider.hidden = !images;
    image.disabled = !editor.isEditable || Boolean(images?.uploading());
    image.setAttribute("aria-busy", String(Boolean(images?.uploading())));
    showFigure();
    place();
  }
  // Docked at the bottom centre of what the owner can see of the canvas, so
  // it never covers the line being written and never jumps between blocks.
  // On a phone the on-screen keyboard shrinks the editor page's visual
  // viewport, not this frame's, so the bottom is measured there.
  function place() {
    if (!editor || bar.hidden) return;
    let bottom = window.innerHeight;
    const frame = window.frameElement?.getBoundingClientRect();
    const outer = window.parent.visualViewport;
    // The canvas scales the frame to fit, so the parent's pixels convert
    // by the frame's scale.
    if (frame?.height && outer) {
      const scale = frame.height / window.innerHeight;
      bottom = Math.min(
        bottom,
        (outer.offsetTop + outer.height - frame.top) / scale,
      );
    }
    bar.style.bottom = `${Math.max(0, window.innerHeight - bottom) + 16}px`;
  }
  addEventListener("resize", place);
  addEventListener("scroll", place, { passive: true });
  window.parent.visualViewport?.addEventListener("resize", place);
  window.parent.visualViewport?.addEventListener("scroll", place);
  return {
    element: bar,
    show(next: Editor, tools: ImageTools | null) {
      if (editor !== next) closeLink(false);
      editor = next;
      images = tools;
      bar.hidden = false;
      update();
    },
    hide(from: Editor) {
      if (editor !== from) return;
      closeLink(false);
      bar.hidden = true;
      figure.hidden = true;
      editor = null;
      images = null;
    },
    update,
    openLink,
    // Alt+F10 moves focus to the first tool.
    enter() {
      tools.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus();
    },
    contains(node: unknown) {
      return node instanceof Node && bar.contains(node);
    },
  };
}

export const mountRichField: MountRichField = (options) => {
  const page = options.host.ownerDocument;
  shared ??= createToolbar(page);
  if (!shared.element.isConnected) page.body.appendChild(shared.element);
  const toolbar = shared;
  let model = options.document;
  const canonical = (value: unknown) =>
    canonicalDocument(value, options.images);
  // A change from inside the editor is waiting for the draft history's
  // version: the next model document replaces the editor's.
  let resync = false;
  let converting = false;
  // The bodies the editor proposed that no model document has echoed yet,
  // oldest first. Models arrive in order, so an echo drops every proposal
  // before it. While any is waiting, a model is older than what the owner
  // sees, so leaving the field does not put it back. Capped, because an
  // oversized body is never echoed.
  let unechoed: string[] = [];
  const history = (direction: "undo" | "redo") => {
    resync = true;
    options.history(direction);
    return true;
  };
  const CanvasKeys = Extension.create({
    name: "canvasKeys",
    // After list items, which sink and lift on Tab when they can.
    priority: 0,
    addKeyboardShortcuts() {
      return {
        "Mod-z": () => history("undo"),
        "Shift-Mod-z": () => history("redo"),
        "Mod-y": () => history("redo"),
        "Mod-k": () => {
          toolbar.openLink();
          return true;
        },
        "Alt-F10": () => {
          toolbar.enter();
          return true;
        },
        Escape: () => {
          options.leave();
          return true;
        },
        Tab: () => options.tab(false),
        "Shift-Tab": () => options.tab(true),
      };
    },
  });
  const editor = new Editor({
    element: options.host,
    injectCSS: false,
    extensions: [
      ...richTextExtensions({ canvas: true, images: options.images }),
      CanvasKeys,
    ],
    // The model document passed the schema. TipTap's types do not allow the
    // schema's explicit optional attributes.
    content: options.document as JSONContent,
    editable: options.editable,
    editorProps: {
      attributes: {
        class: "pf-rich-text",
        role: "textbox",
        "aria-label": options.label,
        "aria-multiline": "true",
        "data-placeholder": options.label,
      },
      // Typing scrolls the caret clear of the docked format bar.
      scrollMargin: { top: 16, right: 0, bottom: 96, left: 0 },
      scrollThreshold: { top: 16, right: 0, bottom: 96, left: 0 },
      handleDOMEvents: {
        beforeinput: (_view, event) => {
          if (
            event.inputType !== "historyUndo" &&
            event.inputType !== "historyRedo"
          )
            return false;
          event.preventDefault();
          history(event.inputType === "historyUndo" ? "undo" : "redo");
          return true;
        },
      },
      // Image files dropped on a case study body upload and go in where
      // they land. A text section's body takes no files.
      handleDrop: (view, event) => {
        const files = [...(event.dataTransfer?.files ?? [])];
        if (!files.length) return false;
        event.preventDefault();
        if (!options.images || !editor.isEditable) return true;
        const at = view.posAtCoords({
          left: event.clientX,
          top: event.clientY,
        });
        void upload(
          files,
          at ? imageIndex(view.state.doc.resolve(at.pos)) : undefined,
        );
        return true;
      },
      transformPasted: (slice, view) =>
        pasteInline(slice, view.state.selection.$from),
      handlePaste: (view, event) => {
        const data = event.clipboardData;
        if (!data) return true;
        if (data.files.length) {
          if (options.images && editor.isEditable) void upload([...data.files]);
          return true;
        }
        // A link pasted over selected words links them.
        const { from, to, empty } = view.state.selection;
        const href = safeLinkSchema.safeParse(
          data.getData("text/plain").trim(),
        );
        const link = view.state.schema.marks.link;
        if (!empty && link && href.success && !/\s/.test(href.data)) {
          view.dispatch(
            view.state.tr.addMark(from, to, link.create({ href: href.data })),
          );
          return true;
        }
        // HTML parses through the schema as it is.
        if (data.types.includes("text/html")) return false;
        const text = data.getData("text/plain");
        // pasteHTML runs this handler again with the same event.
        if (!text || converting) return false;
        converting = true;
        try {
          view.pasteHTML(markdownToHtml(text.replace(/\r\n?/g, "\n")), event);
        } finally {
          converting = false;
        }
        return true;
      },
    },
  });
  const empty = () =>
    editor.view.dom.toggleAttribute("data-empty", editor.isEmpty);
  empty();
  editor.on("update", () => {
    empty();
    const proposed = editor.getJSON();
    unechoed = [
      ...unechoed.slice(-49),
      canonical(proposed) ?? JSON.stringify(proposed),
    ];
    options.change(proposed);
  });
  editor.on("transaction", () => {
    if (editor.isFocused) toolbar.update();
  });
  // Images upload one at a time, through the editor. Each goes in at its
  // place in the body when its upload is done.
  let uploading = 0;
  const refreshBar = () => {
    if (!editor.isDestroyed && editor.isFocused) toolbar.update();
  };
  // The position before the top-level block at `index`.
  const blockStart = (index: number) => {
    const { doc } = editor.state;
    let pos = 0;
    for (let child = 0; child < Math.min(index, doc.childCount); child++)
      pos += doc.child(child).nodeSize;
    return pos;
  };
  async function upload(files: File[], index?: number) {
    let at = index ?? imageIndex(editor.state.selection.$from);
    for (const file of files) {
      uploading++;
      refreshBar();
      try {
        const assetId = await options.upload(file);
        if (editor.isDestroyed) return;
        at = Math.min(at, editor.state.doc.childCount);
        const node = editor.schema.nodes.image?.create({ assetId, alt: "" });
        if (node)
          editor.view.dispatch(editor.state.tr.insert(blockStart(at), node));
        at++;
      } catch {
        // The editor shows why the upload failed.
      } finally {
        uploading--;
        refreshBar();
      }
    }
  }
  async function replaceImage(file: File, pos: number) {
    const before = editor.state.doc.nodeAt(pos);
    if (before?.type.name !== "image") return;
    const index = editor.state.doc.resolve(pos).index(0);
    uploading++;
    refreshBar();
    try {
      const assetId = await options.upload(file);
      if (editor.isDestroyed) return;
      // Text may have moved the image while it uploaded. It is replaced
      // only if it is still the same image at the same block.
      const at = blockStart(index);
      const node = editor.state.doc.nodeAt(at);
      if (
        node?.type.name === "image" &&
        node.attrs.assetId === before.attrs.assetId
      )
        editor.view.dispatch(
          editor.state.tr.setNodeMarkup(at, undefined, {
            ...node.attrs,
            assetId,
          }),
        );
    } catch {
      // The editor shows why the upload failed.
    } finally {
      uploading--;
      refreshBar();
    }
  }
  const imageTools: ImageTools | null = options.images
    ? {
        insert: (files) => void upload(files),
        replace: (file, pos) => void replaceImage(file, pos),
        uploading: () => uploading > 0,
      }
    : null;
  editor.on("focus", () => toolbar.show(editor, imageTools));
  editor.on("blur", ({ event }) => {
    if (toolbar.contains(event.relatedTarget)) return;
    toolbar.hide(editor);
    resync = false;
    if (!unechoed.length) replace(model);
  });
  // The toolbar's own buttons take focus only from the keyboard; leaving the
  // toolbar for elsewhere also leaves the field.
  const leaveToolbar = (event: FocusEvent) => {
    if (
      toolbar.contains(event.target) &&
      !toolbar.contains(event.relatedTarget) &&
      event.relatedTarget !== editor.view.dom
    ) {
      toolbar.hide(editor);
      if (!unechoed.length) replace(model);
    }
  };
  toolbar.element.addEventListener("focusout", leaveToolbar);

  function replace(next: Parameters<RichFieldEditor["sync"]>[0]) {
    const wanted = canonical(next);
    if (wanted === null || wanted === canonical(editor.getJSON())) return;
    const { from, to } = editor.state.selection;
    editor.commands.setContent(next as JSONContent, { emitUpdate: false });
    empty();
    if (editor.isFocused) {
      const size = editor.state.doc.content.size;
      editor.commands.setTextSelection({
        from: Math.min(from, size),
        to: Math.min(to, size),
      });
    }
  }
  const field: RichFieldEditor = {
    dom: editor.view.dom,
    sync(next) {
      model = next;
      const wanted = canonical(next);
      const echo = wanted === null ? -1 : unechoed.indexOf(wanted);
      if (echo >= 0) unechoed = unechoed.slice(echo + 1);
      const typing = editor.isFocused || toolbar.contains(page.activeElement);
      if (typing && !resync) return;
      if (resync) {
        // An echo of the owner's own typing, even an older one that was
        // still on its way, is not the history's document yet.
        if (echo >= 0 || wanted === canonical(editor.getJSON())) return;
        resync = false;
        unechoed = [];
      } else if (unechoed.length) return;
      replace(next);
    },
    setEditable(editable) {
      if (editor.isEditable !== editable) editor.setEditable(editable, false);
    },
    focus(at) {
      const found = at && editor.view.posAtCoords({ left: at.x, top: at.y });
      editor.commands.focus(found ? found.pos : "end");
    },
    destroy() {
      toolbar.element.removeEventListener("focusout", leaveToolbar);
      toolbar.hide(editor);
      editor.destroy();
      options.host.remove();
    },
  };
  return field;
};
