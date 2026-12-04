// The TipTap extensions both rich text editors use: the panel's case study
// editor and the canvas editor in the preview iframe. Each one produces only
// what `packages/schema/src/rich-text.ts` stores. This module imports from
// `@tiptap/core`, not `@tiptap/react`, so the iframe's lazy chunk stays small.
import { idSchema, safeLinkSchema } from "@hasaweb/schema";
import {
  type Extensions,
  InputRule,
  mergeAttributes,
  Node,
  textblockTypeInputRule,
} from "@tiptap/core";
import Heading from "@tiptap/extension-heading";
import Link from "@tiptap/extension-link";
import { ListItem, OrderedList } from "@tiptap/extension-list";
import StarterKit from "@tiptap/starter-kit";
import { privateImageUrl } from "../assets/browser";

export const HEADING_LEVELS = [2, 3, 4, 5, 6] as const;

// Persist only the destination. Browser-only link attributes belong to rendering.
export const SafeLink = Link.extend({
  addAttributes() {
    return { href: { default: null } };
  },
  // `[label](url)` becomes a link when the destination is one the schema
  // stores. Anything else stays as typed.
  addInputRules() {
    return [
      new InputRule({
        find: /\[([^\]\n]+)\]\(([^)\s]+)\)$/,
        handler: ({ state, range, match }) => {
          const [, label, href] = match;
          const parsed = safeLinkSchema.safeParse(href);
          if (!label || !parsed.success) return null;
          state.tr
            .replaceWith(
              range.from,
              range.to,
              state.schema.text(label, [
                this.type.create({ href: parsed.data }),
              ]),
            )
            .removeStoredMark(this.type);
        },
      }),
    ];
  },
}).configure({
  openOnClick: false,
  autolink: false,
  linkOnPaste: false,
  isAllowedUri: (url) => safeLinkSchema.safeParse(url).success,
});

export const SafeListItem = ListItem.extend({
  content: "paragraph (paragraph | bulletList | orderedList)*",
});

export const SafeOrderedList = OrderedList.extend({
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

// Stored heading levels start at 2, because the section title is the page's
// h2. Typing `#`, `##` or `###` and a space makes levels 2, 3 and 4.
export const SafeHeading = Heading.extend({
  addInputRules() {
    return [1, 2, 3].map((hashes) =>
      textblockTypeInputRule({
        find: new RegExp(`^(#{${hashes}})\\s$`),
        type: this.type,
        getAttributes: { level: hashes + 1 },
      }),
    );
  },
}).configure({ levels: [...HEADING_LEVELS] });

// The canvas draws headings with the tags the published page uses: stored
// level 2 is an h3 under the section's h2. Pasted HTML still parses by tag.
const CanvasHeading = SafeHeading.extend({
  renderHTML({ node, HTMLAttributes }) {
    const level = Math.min(Number(node.attrs.level) + 1, 6);
    return [`h${level}`, mergeAttributes(HTMLAttributes), 0];
  },
});

// Case-study image blocks hold only an uploaded asset ID and description, as
// the saved schema requires. No parse rule exists, so pasted or dropped HTML
// (including <img src>) can never create an image node; only a ready upload
// inserted by the editor's controls can. List items and headings cannot
// contain it.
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

/**
 * The extension set for a rich text body. `canvas` draws headings with the
 * published page's tags and leaves undo to the draft history, so the canvas
 * has one undo stack.
 */
export function richTextExtensions({
  images = false,
  canvas = false,
}: {
  images?: boolean;
  canvas?: boolean;
} = {}): Extensions {
  return [
    StarterKit.configure({
      heading: false,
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
      ...(canvas ? { undoRedo: false, dropcursor: false } : {}),
    }),
    canvas ? CanvasHeading : SafeHeading,
    SafeLink,
    SafeOrderedList,
    SafeListItem,
    ...(images ? [CaseStudyImage] : []),
  ];
}
