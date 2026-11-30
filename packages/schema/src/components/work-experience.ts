import { z } from "zod";
import {
  checkUniqueIds,
  draftMonthSchema,
  draftWebUrlSchema,
  idSchema,
  webUrlSchema,
} from "../primitives";

export const workExperienceSchema = z
  .strictObject({
    entries: z.array(
      z
        .strictObject({
          id: idSchema,
          role: z.string(),
          organization: z.string(),
          startDate: draftMonthSchema,
          endDate: draftMonthSchema.optional(),
          current: z.boolean(),
          description: z.string(),
          organizationUrl: draftWebUrlSchema.optional(),
          // The owner's own logo upload. It replaces the favicon.
          logo: z.strictObject({ assetId: idSchema }).optional(),
          // The icon the server fetched from `sourceUrl`, stored as our own
          // asset. It shows only while `sourceUrl` equals `organizationUrl`.
          favicon: z
            .strictObject({ assetId: idSchema, sourceUrl: webUrlSchema })
            .optional(),
        })
        .superRefine((entry, ctx) => {
          if (
            entry.startDate &&
            entry.endDate &&
            entry.endDate < entry.startDate
          )
            ctx.addIssue({
              code: "custom",
              path: ["endDate"],
              message: "End date must not precede start date",
            });
        }),
    ),
  })
  .superRefine((data, ctx) => checkUniqueIds(data.entries, ctx, ["entries"]));
