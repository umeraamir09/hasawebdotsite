// The TipTap extensions of the canvas editor in the preview iframe. Each one
// produces only what `packages/schema/src/rich-text.ts` stores. This module
// imports from `@tiptap/core`, so the iframe's lazy chunk stays small.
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

// The canvas draws headings with the tags the published page uses. In a
// text section stored level 2 is an h3 under the section's h2; on a case
// study page it is an h2 under the page's h1. The stored level is
// kept in `data-level`, so copying or moving a heading inside the body keeps
// it. HTML pasted from elsewhere still parses by tag, and a pasted h1 is the
// biggest heading the body stores.
const canvasHeading = (shift: 0 | 1) =>
  SafeHeading.extend({
    parseHTML() {
      return [
        {
          tag: "h2[data-level], h3[data-level], h4[data-level], h5[data-level], h6[data-level]",
          priority: 60,
          getAttrs: (element: HTMLElement) => {
            const level = Number(element.dataset.level);
            return (HEADING_LEVELS as readonly number[]).includes(level)
              ? { level }
              : false;
          },
        },
        { tag: "h1", attrs: { level: 2 } },
        ...HEADING_LEVELS.map((level) => ({
          tag: `h${level}`,
          attrs: { level },
        })),
      ];
    },
    renderHTML({ node, HTMLAttributes }) {
      const level = Number(node.attrs.level);
      return [
        `h${Math.min(level + shift, 6)}`,
        mergeAttributes(HTMLAttributes, { "data-level": String(level) }),
        0,
      ];
    },
  });
const SectionHeading = canvasHeading(1);
const PageHeading = canvasHeading(0);

// Case-study image blocks hold only an uploaded asset ID and description, as
// the saved schema requires. No parse rule exists, so pasted or dropped HTML
// (including <img src>) can never create an image node; only a ready upload
// inserted by the editor can. List items and headings cannot contain it. It
// draws as the published page does: the picture, with its description as
// the caption.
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
  renderHTML({ node }) {
    const assetId = idSchema.safeParse(node.attrs.assetId);
    const alt = typeof node.attrs.alt === "string" ? node.attrs.alt : "";
    return [
      "figure",
      { class: "pf-figure" },
      [
        "div",
        {
          class: "pf-image pf-image-image",
          "data-asset-state": assetId.success ? "ready" : "unavailable",
        },
        ...(assetId.success
          ? [
              [
                "img",
                { src: privateImageUrl(assetId.data, "case_study"), alt: "" },
              ],
            ]
          : []),
      ],
      ...(alt.trim() ? [["figcaption", {}, alt]] : []),
    ];
  },
});

/**
 * The canvas editor's extension set for a rich text body. Undo is the draft
 * history's, so the canvas has one undo stack. A case study body (`images`)
 * also takes images, and its headings are drawn for a page whose h1 is the
 * title.
 */
export function richTextExtensions({
  images = false,
}: {
  images?: boolean;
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
      undoRedo: false,
      dropcursor: false,
    }),
    images ? PageHeading : SectionHeading,
    SafeLink,
    SafeOrderedList,
    SafeListItem,
    ...(images ? [CaseStudyImage] : []),
  ];
}
