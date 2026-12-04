"use client";

import {
  type CaseStudyDocument,
  caseStudyRichTextContentSchema,
  clearSample,
  idSchema,
  type RichTextDocument,
  richTextContentSchema,
  safeLinkSchema,
} from "@hasaweb/schema";
import Link from "@tiptap/extension-link";
import { ListItem, OrderedList } from "@tiptap/extension-list";
import { Selection } from "@tiptap/pm/state";
import {
  type Editor,
  EditorContent,
  type JSONContent,
  mergeAttributes,
  Node,
  useEditor,
} from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { useEffect, useMemo, useState } from "react";
import { useStore } from "zustand";
import { privateImageUrl } from "../lib/assets/browser";
import type { DraftController } from "../lib/draft/controller";
import { getAt, resolveField } from "../lib/draft/planner";
import type { FieldPath } from "../lib/draft/types";
import { ImageUpload } from "./image-upload";
import {
  Button,
  Field,
  Glyph,
  IconButton,
  Menu,
  MenuItem,
  Popover,
} from "./workbench";
import "./rich-text-editor.css";

// Persist only the destination. Browser-only link attributes belong to rendering.
const SafeLink = Link.extend({
  addAttributes() {
    return { href: { default: null } };
  },
}).configure({
  openOnClick: false,
  autolink: false,
  linkOnPaste: false,
  isAllowedUri: (url) => safeLinkSchema.safeParse(url).success,
});

const SafeListItem = ListItem.extend({
  content: "paragraph (paragraph | bulletList | orderedList)*",
});

const SafeOrderedList = OrderedList.extend({
  addAttributes() {
    return {
      start: {
        default: 1,
        parseHTML: (element: HTMLElement) => {
          const start = Number(element.getAttribute("start") ?? 1);
          return Number.isSafeInteger(start) && start > 0 ? start : 1;
        },
      },
    };
  },
});

// Case-study image blocks hold only an uploaded asset ID and description, as
// the saved schema requires. No parse rule exists, so pasted or dropped HTML
// (including <img src>) can never create an image node; only a ready upload
// inserted by these controls can. List items and headings cannot contain it.
export const CaseStudyImage = Node.create({
  name: "image",
  group: "block",
  atom: true,
  selectable: true,
  draggable: false,
  addAttributes() {
    return {
      assetId: { default: null, rendered: false },
      alt: { default: "", rendered: false },
    };
  },
  parseHTML() {
    return [];
  },
  renderHTML({ node, HTMLAttributes }) {
    const assetId = idSchema.safeParse(node.attrs.assetId);
    return [
      "figure",
      mergeAttributes(HTMLAttributes, { class: "rich-text-image" }),
      assetId.success
        ? [
            "img",
            {
              src: privateImageUrl(assetId.data, "case_study"),
              alt: typeof node.attrs.alt === "string" ? node.attrs.alt : "",
            },
          ]
        : ["span", {}, "Image unavailable"],
    ];
  },
});

// Top-level positions of image blocks, in document order.
function imagePositions(editor: Editor) {
  const positions: number[] = [];
  editor.state.doc.forEach((node, offset) => {
    if (node.type.name === "image") positions.push(offset);
  });
  return positions;
}

export function RichTextEditor({
  controller,
  path,
  sampleKey,
  label,
  inactive,
  images = false,
}: {
  controller: DraftController;
  path: FieldPath;
  sampleKey: string;
  label: string;
  inactive: boolean;
  images?: boolean;
}) {
  const state = useStore(controller.store);
  const schema = images
    ? caseStudyRichTextContentSchema
    : richTextContentSchema;
  const raw = state.inputs[JSON.stringify(path)];
  // Use the store's own reference for the saved body: the sync effect below
  // must see a stable object, or each render would reset the editor content.
  let saved: RichTextDocument | CaseStudyDocument | undefined;
  try {
    const value = state.working
      ? getAt(state.working, resolveField(state.working, path))
      : undefined;
    if (value && typeof value === "object" && "type" in value)
      saved = value as RichTextDocument | CaseStudyDocument;
  } catch {
    saved = undefined;
  }
  // Raw input is JSON checked by the controller, but may exceed the draft
  // byte budget. Keep it editable so the owner can shorten it after reload.
  const recovered = useMemo(
    () => (raw ? schema.safeParse(raw.value) : null),
    [raw, schema],
  );
  const body: RichTextDocument | CaseStudyDocument | undefined =
    recovered?.success ? recovered.data : saved;
  const [linking, setLinking] = useState(false);
  const [destination, setDestination] = useState("");
  const [linkError, setLinkError] = useState("");
  const editor = useEditor({
    immediatelyRender: false,
    shouldRerenderOnTransaction: true,
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3, 4, 5, 6] },
        strike: false,
        underline: false,
        code: false,
        codeBlock: false,
        blockquote: false,
        horizontalRule: false,
        hardBreak: false,
        link: false,
        trailingNode: false,
        orderedList: false,
        listItem: false,
      }),
      SafeLink,
      SafeOrderedList,
      SafeListItem,
      ...(images ? [CaseStudyImage] : []),
    ],
    // Saved/recovered documents have passed the schema. Tiptap types do not
    // permit explicit undefined optional attributes used by the schema types.
    content: body as JSONContent,
    editable: !inactive,
    editorProps: {
      attributes: {
        role: "textbox",
        "aria-label": label,
        "aria-multiline": "true",
        class: "rich-text-input",
      },
      // Files dropped or pasted into the body never upload implicitly.
      handleDrop: (_view, event) => Boolean(event.dataTransfer?.files.length),
      handlePaste: (_view, event) => Boolean(event.clipboardData?.files.length),
    },
    onUpdate: ({ editor }) => {
      // Tiptap JSON is external input. The controller owns full-draft validation
      // and retains rejected edits in owner-scoped recovery.
      if (controller.edit(path, editor.getJSON())) {
        const draft = controller.store.getState().working;
        if (draft?.samples[sampleKey])
          controller.update(clearSample(draft, sampleKey));
      }
    },
  });
  useEffect(() => {
    editor?.setEditable(!inactive, false);
  }, [editor, inactive]);
  useEffect(() => {
    // Compare in the schema's key order. Tiptap emits text-node keys in a
    // different order, and a raw string comparison would reset the document
    // (and the cursor) after every edit that contains a link.
    const canonical = (value: unknown) => {
      const parsed = schema.safeParse(value);
      return JSON.stringify(parsed.success ? parsed.data : value);
    };
    if (editor && body && canonical(editor.getJSON()) !== canonical(body))
      editor.commands.setContent(body as JSONContent, { emitUpdate: false });
  }, [editor, body, schema]);
  const blocks = body?.content.flatMap((node) =>
    node.type === "image" ? [node.attrs] : [],
  );
  function changeImage(
    index: number,
    attrs: { assetId?: string; alt?: string },
  ) {
    if (!editor) return;
    const position = imagePositions(editor)[index];
    const node =
      position === undefined ? null : editor.state.doc.nodeAt(position);
    if (position === undefined || !node) return;
    editor.view.dispatch(
      editor.state.tr.setNodeMarkup(position, undefined, {
        ...node.attrs,
        ...attrs,
      }),
    );
  }
  function removeImage(index: number) {
    if (!editor) return;
    const position = imagePositions(editor)[index];
    const node =
      position === undefined ? null : editor.state.doc.nodeAt(position);
    if (position === undefined || !node) return;
    editor.view.dispatch(
      editor.state.tr.delete(position, position + node.nodeSize),
    );
  }
  function insertImage(assetId: string) {
    if (!editor) throw new Error("The editor is not ready. Retry the upload.");
    // Insert after the top-level block holding the cursor, never inside a list.
    const { $from } = editor.state.selection;
    const position =
      $from.depth > 0 ? $from.after(1) : editor.state.doc.content.size;
    const inserted = editor
      .chain()
      .insertContentAt(
        position,
        { type: "image", attrs: { assetId, alt: "" } },
        { updateSelection: false },
      )
      // Keep the cursor in the text before the image. A selection on the new
      // atom would let the next keystroke or paste replace the image.
      .command(({ tr }) => {
        tr.setSelection(Selection.near(tr.doc.resolve(position), -1));
        return true;
      })
      .run();
    if (!inserted) throw new Error("The image could not be added. Retry.");
    if (controller.store.getState().inputs[JSON.stringify(path)]) {
      // The body no longer fits the draft. Keep the previous saved body.
      editor.commands.undo();
      throw new Error(
        "The image is ready but cannot fit in your draft. Shorten content and retry.",
      );
    }
  }
  const blockLevel = ([2, 3, 4, 5, 6] as const).find((level) =>
    editor?.isActive("heading", { level }),
  );
  const blockName = blockLevel ? `Heading ${blockLevel}` : "Paragraph";
  const off = inactive || !editor;
  // Focuses the editor now. TipTap's focus() waits a frame, which would take
  // focus back from a popover that opened in between.
  const chain = () => {
    editor?.view.focus();
    return editor?.chain();
  };
  return (
    <>
      <div className="rich-text">
        <div
          className="rich-text-tools"
          role="toolbar"
          aria-label="Text formatting"
        >
          <Menu
            label="Block type"
            align="start"
            trigger={(props) => (
              <Button
                {...props}
                kind="ghost"
                size="s"
                className="rich-text-block"
                aria-label={`Block type: ${blockName}`}
                disabled={off}
              >
                {blockName}
                <Glyph name="chevron-down" size={14} />
              </Button>
            )}
          >
            <MenuItem onSelect={() => chain()?.setParagraph().run()}>
              Paragraph
            </MenuItem>
            {([2, 3, 4] as const).map((level) => (
              <MenuItem
                key={level}
                onSelect={() => chain()?.setHeading({ level }).run()}
              >
                {`Heading ${level}`}
              </MenuItem>
            ))}
          </Menu>
          <span className="rich-text-divider" aria-hidden="true" />
          <IconButton
            icon="bold"
            label="Bold"
            aria-pressed={editor?.isActive("bold") ?? false}
            disabled={off}
            onClick={() => chain()?.toggleBold().run()}
          />
          <IconButton
            icon="italic"
            label="Italic"
            aria-pressed={editor?.isActive("italic") ?? false}
            disabled={off}
            onClick={() => chain()?.toggleItalic().run()}
          />
          <IconButton
            icon="list-bullet"
            label="Bullet list"
            aria-pressed={editor?.isActive("bulletList") ?? false}
            disabled={off}
            onClick={() => chain()?.toggleBulletList().run()}
          />
          <IconButton
            icon="list-number"
            label="Numbered list"
            aria-pressed={editor?.isActive("orderedList") ?? false}
            disabled={off}
            onClick={() => chain()?.toggleOrderedList().run()}
          />
          <Popover
            label="Link"
            open={linking}
            onOpenChange={(next) => {
              setLinking(next);
              if (next)
                setDestination(editor?.getAttributes("link").href ?? "");
              setLinkError("");
            }}
            trigger={(props) => (
              <IconButton
                {...props}
                icon="link"
                label="Link"
                aria-pressed={editor?.isActive("link") ?? false}
                disabled={off}
              />
            )}
          >
            <div className="rich-text-link">
              <Field
                label="Link destination"
                type="url"
                value={destination}
                error={linkError || undefined}
                onChange={(event) => {
                  setDestination(event.target.value);
                  setLinkError("");
                }}
              />
              <div className="rich-text-link-actions">
                <Button
                  kind="ghost"
                  size="s"
                  onClick={() => {
                    chain()?.extendMarkRange("link").unsetLink().run();
                    setLinking(false);
                  }}
                >
                  Remove link
                </Button>
                <Button
                  kind="primary"
                  size="s"
                  onClick={() => {
                    const parsed = safeLinkSchema.safeParse(destination);
                    if (!parsed.success) {
                      setLinkError(
                        "Use a complete http://, https:// or mailto: destination.",
                      );
                      return;
                    }
                    if (
                      editor?.state.selection.empty &&
                      !editor.isActive("link")
                    ) {
                      setLinkError("Select the text to link first.");
                      return;
                    }
                    chain()
                      ?.extendMarkRange("link")
                      .setLink({ href: parsed.data })
                      .run();
                    setDestination("");
                    setLinking(false);
                  }}
                >
                  Apply link
                </Button>
              </div>
            </div>
          </Popover>
          <span className="rich-text-divider" aria-hidden="true" />
          <IconButton
            icon="undo"
            label="Undo"
            disabled={off}
            onClick={() => chain()?.undo().run()}
          />
          <IconButton
            icon="redo"
            label="Redo"
            disabled={off}
            onClick={() => chain()?.redo().run()}
          />
        </div>
        <EditorContent editor={editor} />
      </div>
      {raw && (
        <p className="wb-field-error" role="status">
          This body has unfinished content saved only in this browser. Shorten
          or repair it before Publish.
        </p>
      )}
      {images && (
        <section className="case-study-images" aria-label="Case study images">
          {blocks?.map((image, index) => (
            <ImageUpload
              // Asset IDs are immutable, so a replacement remounts the control.
              // The position disambiguates a repeated asset after undo.
              // biome-ignore lint/suspicious/noArrayIndexKey: see above.
              key={`${index}:${image.assetId}`}
              label={`Case study ${index + 1}`}
              noun="image"
              purpose="case_study"
              ownerId={controller.identity.ownerId}
              disabled={inactive || !editor}
              value={image}
              description={image.alt ?? ""}
              onPendingChange={(pending) =>
                controller.store.setState((current) => ({
                  pendingImages: {
                    ...current.pendingImages,
                    [`case-study:${JSON.stringify(path)}:${index}`]: pending,
                  },
                }))
              }
              onReady={(assetId) => changeImage(index, { assetId })}
              onRemove={() => removeImage(index)}
              onDescription={(alt) => changeImage(index, { alt })}
            />
          ))}
          <ImageUpload
            key={`new:${blocks?.length ?? 0}`}
            label="New case study"
            noun="image"
            purpose="case_study"
            ownerId={controller.identity.ownerId}
            disabled={inactive || !editor}
            value={undefined}
            description=""
            onPendingChange={(pending) =>
              controller.store.setState((current) => ({
                pendingImages: {
                  ...current.pendingImages,
                  [`case-study:${JSON.stringify(path)}:new`]: pending,
                },
              }))
            }
            onReady={insertImage}
            onRemove={() => {}}
            onDescription={() => {}}
          />
        </section>
      )}
    </>
  );
}
