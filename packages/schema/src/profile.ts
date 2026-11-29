import { z } from "zod";
import {
  idSchema,
  imageReferenceSchema,
  pdfReferenceSchema,
} from "./primitives";

// A bio longer than this blocks setup continuation and Publish. The draft
// still loads and saves a longer bio, so an older draft is never rejected.
export const BIO_MAX = 160;
export const ROLES_MAX = 5;
export const ROLE_MAX = 40;
// An IANA zone name such as "Asia/Karachi" or "UTC". Runtimes ship different
// zone lists, so whether a zone is known is checked where the time is shown.
export const timeZoneSchema = z
  .string()
  .max(64)
  .regex(/^[A-Za-z][A-Za-z0-9_+-]*(?:\/[A-Za-z0-9_+-]+){0,2}$/);

export const profileSchema = z.strictObject({
  name: z.string(),
  bio: z.string(),
  roles: z.array(z.string().max(ROLE_MAX)).max(ROLES_MAX).optional(),
  location: z.string().optional(),
  timeZone: timeZoneSchema.optional(),
  clock: z.boolean().optional(),
  avatar: imageReferenceSchema.extend({ accepted: z.boolean() }).optional(),
  banner: imageReferenceSchema.optional(),
  decorationId: idSchema.optional(),
  faceReveal: z.strictObject({
    enabled: z.boolean(),
    image: imageReferenceSchema.optional(),
  }),
  resume: pdfReferenceSchema.optional(),
});
export type Profile = z.infer<typeof profileSchema>;
export const profileDefinition = {
  type: "profile",
  version: 1,
  singleton: true,
  fixed: true,
  schema: profileSchema,
  defaults: (): Profile => ({
    name: "",
    bio: "",
    faceReveal: { enabled: false },
  }),
};
