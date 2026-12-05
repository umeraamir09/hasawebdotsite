import { z } from "zod";
import { boundedJsonSchema } from "./json";
import { imageReferenceSchema, safeLinkSchema } from "./primitives";

const linkMarkSchema = z.strictObject({
  type: z.literal("link"),
  attrs: z.strictObject({ href: safeLinkSchema }),
});
const boldMarkSchema = z.strictObject({ type: z.literal("bold") });
const italicMarkSchema = z.strictObject({ type: z.literal("italic") });
// Each mark appears at most once on a text node, in any order.
const marksSchema = z
  .array(z.union([boldMarkSchema, italicMarkSchema, linkMarkSchema]))
  .max(3)
  .refine(
    (marks) => new Set(marks.map((mark) => mark.type)).size === marks.length,
    {
      message: "A text node can carry each mark once",
    },
  );
const textNodeSchema = z.strictObject({
  type: z.literal("text"),
  text: z.string().min(1),
  marks: marksSchema.optional(),
});
const paragraphSchema = z.strictObject({
  type: z.literal("paragraph"),
  content: z.array(textNodeSchema).optional(),
});
const headingSchema = z.strictObject({
  type: z.literal("heading"),
  attrs: z.strictObject({
    level: z.union([
      z.literal(2),
      z.literal(3),
      z.literal(4),
      z.literal(5),
      z.literal(6),
    ]),
  }),
  content: z.array(textNodeSchema).optional(),
});

type TextNode = z.infer<typeof textNodeSchema>;
type Paragraph = z.infer<typeof paragraphSchema>;
type Heading = z.infer<typeof headingSchema>;
type ListItems = {
  type: "listItem";
  content: [Paragraph, ...(Paragraph | RichList)[]];
}[];
export type RichList =
  | {
      type: "bulletList";
      content: ListItems;
    }
  | {
      type: "orderedList";
      attrs?: { start: number } | undefined;
      content: ListItems;
    };
const listSchema: z.ZodType<RichList> = z.lazy(() => {
  const content = z
    .array(
      z.strictObject({
        type: z.literal("listItem"),
        content: z.tuple(
          [paragraphSchema],
          z.union([paragraphSchema, listSchema]),
        ),
      }),
    )
    .min(1);
  return z.union([
    z.strictObject({ type: z.literal("bulletList"), content }),
    z.strictObject({
      type: z.literal("orderedList"),
      attrs: z.strictObject({ start: z.number().int().positive() }).optional(),
      content,
    }),
  ]);
});
const imageNodeSchema = z.strictObject({
  type: z.literal("image"),
  attrs: imageReferenceSchema,
});
export type RichTextDocument = {
  type: "doc";
  content: (Paragraph | Heading | RichList)[];
};
export type CaseStudyDocument = {
  type: "doc";
  content: (Paragraph | Heading | RichList | z.infer<typeof imageNodeSchema>)[];
};
// All objects are strict. HTML, inline styles, src URLs, event handlers, embeds,
// arbitrary marks and serializer-controlled attributes cannot enter the document.
export const richTextContentSchema = z.strictObject({
  type: z.literal("doc"),
  content: z.array(z.union([paragraphSchema, headingSchema, listSchema])),
});
export const caseStudyRichTextContentSchema = z.strictObject({
  type: z.literal("doc"),
  content: z.array(
    z.union([paragraphSchema, headingSchema, listSchema, imageNodeSchema]),
  ),
});
// Standalone consumers still need the JSON depth/size/value guard. Draft parsing
// uses the same content rules after checking the entire tree once.
export const richTextSchema = boundedJsonSchema.pipe(richTextContentSchema);
export const caseStudyRichTextSchema = boundedJsonSchema.pipe(
  caseStudyRichTextContentSchema,
);

export function emptyRichText(): RichTextDocument {
  return { type: "doc", content: [] };
}

export function richText(text: string): RichTextDocument {
  const content: TextNode[] = text ? [{ type: "text", text }] : [];
  return { type: "doc", content: [{ type: "paragraph", content }] };
}
