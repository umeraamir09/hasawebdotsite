// @vitest-environment jsdom
import type { RichFieldEditor } from "@hasaweb/components/browser";
import {
  type CaseStudyDocument,
  caseStudyRichTextContentSchema,
  type RichTextDocument,
  richTextContentSchema,
} from "@hasaweb/schema";
import type { Editor } from "@tiptap/core";
import { NodeSelection } from "@tiptap/pm/state";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  canonicalDocument,
  markdownToHtml,
  mountRichField,
} from "./canvas-rich-text";

const empty: RichTextDocument = {
  type: "doc",
  content: [{ type: "paragraph" }],
};
const paragraph = (text: string): RichTextDocument => ({
  type: "doc",
  content: [{ type: "paragraph", content: [{ type: "text", text }] }],
});

let host: HTMLElement;
let field: RichFieldEditor;
let changes: unknown[];
let history: ReturnType<typeof vi.fn<(direction: "undo" | "redo") => void>>;

function mount(
  document: RichTextDocument | CaseStudyDocument = empty,
  images?: { upload(file: File): Promise<string> },
) {
  changes = [];
  history = vi.fn<(direction: "undo" | "redo") => void>();
  field = mountRichField({
    host,
    document,
    label: "Section body",
    editable: true,
    images: Boolean(images),
    upload: images?.upload ?? (() => Promise.reject(new Error("No images"))),
    change: (value) => changes.push(value),
    history,
    leave: () => {},
    tab: () => false,
  });
  return field;
}
// What the editor last proposed, as the schema stores it.
function stored() {
  const parsed = richTextContentSchema.safeParse(changes.at(-1));
  if (!parsed.success)
    throw new Error(
      `The editor proposed an invalid body: ${JSON.stringify(changes.at(-1))} ${parsed.error.message}`,
    );
  return parsed.data;
}
// Types text the way the keyboard does, so input rules run.
function type(text: string) {
  const { view } = editorOf();
  for (const character of text) {
    const { from, to } = view.state.selection;
    const handled = view.someProp("handleTextInput", (handler) =>
      handler(view, from, to, character, () =>
        view.state.tr.insertText(character, from, to),
      ),
    );
    if (!handled) view.dispatch(view.state.tr.insertText(character, from, to));
  }
}
function editorOf() {
  const dom = field.dom as HTMLElement & {
    editor?: { view: import("@tiptap/pm/view").EditorView };
  };
  if (!dom.editor) throw new Error("No editor on the field");
  return dom.editor;
}
function paste(data: Record<string, string>) {
  const { view } = editorOf();
  const event = new Event("paste", { bubbles: true, cancelable: true });
  Object.defineProperty(event, "clipboardData", {
    value: {
      files: [],
      types: Object.keys(data),
      getData: (kind: string) => data[kind] ?? "",
    },
  });
  view.dom.dispatchEvent(event);
}

beforeEach(() => {
  host = document.createElement("div");
  document.body.appendChild(host);
});
afterEach(() => {
  field?.destroy();
  document.body.replaceChildren();
});

describe("canvas rich text", () => {
  it("draws headings with the published page's tags and names the field", () => {
    mount({
      type: "doc",
      content: [
        {
          type: "heading",
          attrs: { level: 2 },
          content: [{ type: "text", text: "How I work" }],
        },
      ],
    });
    expect(field.dom.querySelector("h3")?.textContent).toBe("How I work");
    expect(field.dom.getAttribute("role")).toBe("textbox");
    expect(field.dom.getAttribute("aria-label")).toBe("Section body");
    expect(document.head.querySelector("style")).toBeNull();
  });

  it("draws a case study's top heading as an h2 under the page's h1", () => {
    mount(
      {
        type: "doc",
        content: [
          {
            type: "heading",
            attrs: { level: 2 },
            content: [{ type: "text", text: "Why" }],
          },
          { type: "paragraph" },
        ],
      },
      { upload: async () => "11111111-1111-4111-8111-111111111111" },
    );
    expect(field.dom.querySelector("h2")?.textContent).toBe("Why");
    expect(field.dom.querySelector("h3")).toBeNull();
    // A pasted h1 is the biggest heading the body stores.
    const editor = editorOf() as unknown as Editor;
    editor.commands.setTextSelection(editor.state.doc.content.size - 1);
    paste({ "text/html": "<h1>Pasted</h1><p>After</p>" });
    expect(
      caseStudyRichTextContentSchema
        .parse(changes.at(-1))
        .content.filter((node) => node.type === "heading")
        .map((node) => node.attrs.level),
    ).toEqual([2, 2]);
  });

  it("keeps a heading's stored level when it is copied inside the body", () => {
    mount({
      type: "doc",
      content: [
        {
          type: "heading",
          attrs: { level: 2 },
          content: [{ type: "text", text: "Moved" }],
        },
        { type: "paragraph", content: [{ type: "text", text: "after" }] },
      ],
    });
    // The editor's own markup, as a copy inside the body puts it on the
    // clipboard, parsed back in at the end of the body.
    const copied = field.dom.innerHTML;
    const editor = (field.dom as HTMLElement & { editor: Editor }).editor;
    editor.commands.insertContentAt(editor.state.doc.content.size, copied);
    const levels = stored().content.flatMap((node) =>
      node.type === "heading" ? [node.attrs.level] : [],
    );
    expect(levels).toEqual([2, 2]);
  });

  it.each([
    ["# ", 2],
    ["## ", 3],
    ["### ", 4],
  ])("turns %j into a stored level %i heading", (prefix, level) => {
    mount();
    type(`${prefix}Title`);
    expect(stored().content[0]).toEqual({
      type: "heading",
      attrs: { level },
      content: [{ type: "text", text: "Title" }],
    });
  });

  it("starts lists and marks from markdown typed in the body", () => {
    mount();
    type("- one");
    expect(stored().content[0]?.type).toBe("bulletList");
    field.destroy();
    host = document.createElement("div");
    document.body.appendChild(host);
    mount();
    type("1. one");
    expect(stored().content[0]?.type).toBe("orderedList");
    field.destroy();
    host = document.createElement("div");
    document.body.appendChild(host);
    mount();
    type("a **bold** and *italic* ");
    expect(stored().content[0]).toEqual({
      type: "paragraph",
      content: [
        { type: "text", text: "a " },
        { type: "text", text: "bold", marks: [{ type: "bold" }] },
        { type: "text", text: " and " },
        { type: "text", text: "italic", marks: [{ type: "italic" }] },
        { type: "text", text: " " },
      ],
    });
  });

  it("links `[label](url)` only to a destination the schema stores", () => {
    mount();
    type("[site](https://example.com/a)");
    expect(stored().content[0]).toEqual({
      type: "paragraph",
      content: [
        {
          type: "text",
          text: "site",
          marks: [{ type: "link", attrs: { href: "https://example.com/a" } }],
        },
      ],
    });
    field.destroy();
    host = document.createElement("div");
    document.body.appendChild(host);
    mount();
    type("[bad](javascript:alert(1))");
    expect(JSON.stringify(stored())).not.toContain('"link"');
    expect(JSON.stringify(stored())).toContain("[bad](javascript:alert(1))");
  });

  it("converts pasted markdown to the schema and keeps what it cannot store as text", () => {
    mount();
    paste({
      "text/plain":
        "# Plan\n\nA **bold** [link](https://example.com) and <script>x()</script>.\n\n- one\n- two\n\n3. three\n\n![a photo](https://example.com/p.png)\n\n> quoted",
    });
    const body = stored();
    expect(body.content.map((node) => node.type)).toEqual([
      "heading",
      "paragraph",
      "bulletList",
      "orderedList",
      "paragraph",
      "paragraph",
    ]);
    const text = JSON.stringify(body);
    expect(text).toContain('"level":2');
    expect(text).toContain("<script>x()</script>");
    expect(text).toContain("a photo");
    expect(text).toContain("quoted");
    expect(text).toContain('"start":3');
    expect(text).toContain('"href":"https://example.com"');
    expect(text).not.toContain("**");
  });

  it("parses pasted HTML through the schema and drops nothing but markup", () => {
    mount();
    paste({
      "text/html":
        '<h2>How I work</h2><p style="color:red" onclick="x()">A <b>careful</b> <a href="javascript:alert(1)">process</a></p><h1>Top</h1><img src="/x" onerror="x()">',
      "text/plain": "ignored",
    });
    const text = JSON.stringify(stored());
    expect(text).toContain("How I work");
    expect(text).toContain('"marks":[{"type":"bold"}]');
    expect(text).toContain("process");
    expect(text).toContain("Top");
    expect(text).not.toMatch(/javascript:|onclick|onerror|style|"image"/);
  });

  it.each([
    ["a whole copied line", '<p data-pm-slice="0 0 []">again </p>'],
    [
      "a line copied with the start of the next",
      '<p data-pm-slice="0 1 []">again </p><p></p>',
    ],
  ])("pastes %s into the line at the caret", (_name, html) => {
    mount(paragraph("Hello world"));
    const editor = (field.dom as HTMLElement & { editor: Editor }).editor;
    editor.commands.setTextSelection(7);
    paste({ "text/html": html });
    expect(stored()).toEqual(paragraph("Hello again world"));
  });

  it("pastes one line of markdown into the line at the caret", () => {
    mount(paragraph("Hello "));
    const editor = (field.dom as HTMLElement & { editor: Editor }).editor;
    editor.commands.setTextSelection(7);
    paste({ "text/plain": "again" });
    expect(stored()).toEqual(paragraph("Hello again"));
  });

  it("links selected words when a link is pasted over them", () => {
    mount(paragraph("Read the docs"));
    const editor = (field.dom as HTMLElement & { editor: Editor }).editor;
    editor.commands.setTextSelection({ from: 10, to: 14 });
    paste({ "text/plain": " https://example.com/docs " });
    expect(stored().content[0]).toEqual({
      type: "paragraph",
      content: [
        { type: "text", text: "Read the " },
        {
          type: "text",
          text: "docs",
          marks: [
            { type: "link", attrs: { href: "https://example.com/docs" } },
          ],
        },
      ],
    });
  });

  it("inserts the destination as linked text when nothing is selected", () => {
    mount(paragraph("See "));
    const { view } = editorOf();
    view.focus();
    const editor = (field.dom as HTMLElement & { editor: Editor }).editor;
    editor.commands.setTextSelection(5);
    view.dom.dispatchEvent(
      new KeyboardEvent("keydown", { key: "k", ctrlKey: true, bubbles: true }),
    );
    const input = document.querySelector<HTMLInputElement>(
      ".hw-format-link input",
    );
    if (!input) throw new Error("No link form");
    input.value = "mailto:owner@example.com";
    document.querySelector<HTMLButtonElement>(".hw-format-link-apply")?.click();
    expect(stored().content[0]).toEqual({
      type: "paragraph",
      content: [
        { type: "text", text: "See " },
        {
          type: "text",
          text: "mailto:owner@example.com",
          marks: [
            { type: "link", attrs: { href: "mailto:owner@example.com" } },
          ],
        },
      ],
    });
  });

  it("keeps markdown escaped as HTML text", () => {
    expect(markdownToHtml("<b>x</b>")).not.toContain("<b>");
  });

  it("sends undo and redo to the draft history and then takes its document", () => {
    mount(paragraph("Before"));
    const dom = field.dom;
    dom.focus();
    type("!");
    dom.dispatchEvent(
      new KeyboardEvent("keydown", { key: "z", ctrlKey: true, bubbles: true }),
    );
    expect(history).toHaveBeenCalledWith("undo");
    // The history's echo of the typed text changes nothing.
    field.sync(changes.at(-1) as RichTextDocument);
    expect(dom.textContent).toContain("!");
    field.sync(paragraph("Before"));
    expect(dom.textContent).toBe("Before");
  });

  it("takes the history's document even after an older echo of the typing", () => {
    mount(paragraph("A"));
    const { view } = editorOf();
    view.focus();
    (
      field.dom as HTMLElement & { editor: Editor }
    ).editor.commands.setTextSelection(2);
    type("bc");
    const [typedB] = changes;
    view.dom.dispatchEvent(
      new KeyboardEvent("keydown", { key: "z", ctrlKey: true, bubbles: true }),
    );
    expect(history).toHaveBeenCalledWith("undo");
    // The model for "Ab" was still on its way when the owner pressed undo.
    field.sync(typedB as RichTextDocument);
    expect(field.dom.textContent).toBe("Abc");
    field.sync(paragraph("A"));
    expect(field.dom.textContent).toBe("A");
  });

  it("leaves a focused body alone and takes a new model when it is not focused", () => {
    mount(paragraph("Typing"));
    field.dom.focus();
    const { view } = editorOf();
    view.focus();
    field.sync(paragraph("Remote"));
    if (view.hasFocus()) expect(field.dom.textContent).toBe("Typing");
    view.dom.blur();
    field.sync(paragraph("Remote"));
    expect(field.dom.textContent).toBe("Remote");
  });

  it("keeps typed text when an older model arrives after leaving the field", () => {
    mount(paragraph("A"));
    const { view } = editorOf();
    view.focus();
    type("!");
    const typed = field.dom.textContent ?? "";
    expect(typed).not.toBe("A");
    view.dom.blur();
    // The model for the text before the typing arrives late.
    field.sync(paragraph("A"));
    expect(field.dom.textContent).toBe(typed);
    field.sync(paragraph(typed));
    // Caught up: a later change from elsewhere, such as an undo from the
    // page, replaces it.
    field.sync(paragraph("Elsewhere"));
    expect(field.dom.textContent).toBe("Elsewhere");
  });

  it("compares documents in the schema's key order", () => {
    expect(
      canonicalDocument({
        content: [
          { content: [{ text: "a", type: "text" }], type: "paragraph" },
        ],
        type: "doc",
      }),
    ).toBe(canonicalDocument(paragraph("a")));
  });

  describe("case study images", () => {
    const first = "11111111-1111-4111-8111-111111111111";
    const second = "22222222-2222-4222-8222-222222222222";
    const png = () => new File(["png"], "shot.png", { type: "image/png" });
    const pasteFile = (file: File) => {
      const { view } = editorOf();
      const event = new Event("paste", { bubbles: true, cancelable: true });
      Object.defineProperty(event, "clipboardData", {
        value: { files: [file], types: ["Files"], getData: () => "" },
      });
      view.dom.dispatchEvent(event);
    };
    const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
    const body = (): CaseStudyDocument => ({
      type: "doc",
      content: [
        { type: "paragraph", content: [{ type: "text", text: "One" }] },
        { type: "image", attrs: { assetId: first, alt: "Before" } },
        { type: "paragraph", content: [{ type: "text", text: "Two" }] },
      ],
    });
    const proposed = () =>
      caseStudyRichTextContentSchema.parse(changes.at(-1)).content;
    // Selects the image in the second block and shows its panel.
    const selectImage = () => {
      const editor = editorOf() as unknown as Editor;
      const pos = editor.state.doc.child(0).nodeSize;
      editor.view.dispatch(
        editor.state.tr.setSelection(
          NodeSelection.create(editor.state.doc, pos),
        ),
      );
      // Focus shows the format bar for this body.
      editor.view.dom.dispatchEvent(new FocusEvent("focus"));
      const panel = document.querySelector<HTMLElement>(".hw-format-image");
      if (!panel || panel.hidden) throw new Error("Image panel hidden");
      return panel;
    };
    const button = (panel: HTMLElement, name: string) => {
      const found = [...panel.querySelectorAll("button")].find(
        (item) => item.textContent === name,
      );
      if (!found) throw new Error(`No ${name} button`);
      return found;
    };

    it("puts an uploaded image after the block at the caret", async () => {
      const upload = vi.fn(async () => second);
      mount(body(), { upload });
      (editorOf() as unknown as Editor).commands.setTextSelection(2);
      pasteFile(png());
      await settle();
      expect(upload).toHaveBeenCalledOnce();
      expect(proposed().map((node) => node.type)).toEqual([
        "paragraph",
        "image",
        "image",
        "paragraph",
      ]);
      expect(proposed()[1]).toEqual({
        type: "image",
        attrs: { assetId: second, alt: "" },
      });
    });

    it("takes no files in a text section and no images from HTML", async () => {
      const upload = vi.fn(async () => second);
      mount(paragraph("Text"));
      pasteFile(png());
      await settle();
      expect(changes).toEqual([]);
      field.destroy();
      mount(body(), { upload });
      paste({ "text/html": `<p>Hi</p><img src="https://evil.example/x.png">` });
      expect(upload).not.toHaveBeenCalled();
      expect(proposed().filter((node) => node.type === "image")).toHaveLength(
        1,
      );
    });

    it("edits, replaces and removes the selected image in place", async () => {
      const upload = vi.fn(async () => second);
      mount(body(), { upload });
      const panel = selectImage();
      const alt = panel.querySelector("input");
      if (!alt) throw new Error("No description field");
      expect(alt.value).toBe("Before");
      alt.value = "The mixer";
      alt.dispatchEvent(new Event("input"));
      expect(proposed()[1]).toEqual({
        type: "image",
        attrs: { assetId: first, alt: "The mixer" },
      });

      const picker = document.querySelector<HTMLInputElement>(
        ".hw-format input[type=file]",
      );
      if (!picker) throw new Error("No file picker");
      picker.click = () => {};
      button(panel, "Replace image").click();
      Object.defineProperty(picker, "files", {
        value: [png()],
        configurable: true,
      });
      picker.dispatchEvent(new Event("change"));
      await settle();
      expect(proposed()[1]).toEqual({
        type: "image",
        attrs: { assetId: second, alt: "The mixer" },
      });

      button(selectImage(), "Remove image").click();
      expect(proposed().map((node) => node.type)).toEqual([
        "paragraph",
        "paragraph",
      ]);
    });
  });

  it("checks a case study body against the schema that takes images", () => {
    const withImage = {
      type: "doc",
      content: [
        {
          type: "image",
          attrs: { assetId: "11111111-1111-4111-8111-111111111111", alt: "" },
        },
      ],
    };
    expect(canonicalDocument(withImage)).toBeNull();
    expect(canonicalDocument(withImage, true)).toBe(JSON.stringify(withImage));
  });
});
