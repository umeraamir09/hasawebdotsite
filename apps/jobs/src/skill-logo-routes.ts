import { privateJson, SaveError } from "@hasaweb/db";
import { skillIconIdSchema } from "@hasaweb/schema";
import type { Hono } from "hono";
import { z } from "zod";
import { readBody } from "./draft-routes";
import type { OwnerBindings } from "./owner-api";
import { resolveSkillLogo, searchSkillLogos } from "./skill-logos";

const resolveSchema = z.strictObject({
  name: z.string().max(200),
  iconId: skillIconIdSchema.optional(),
});
const searchSchema = z.string().max(100);

// The editor's two reads of the skill logo cache. Both return cleaned SVG only.
// A resolve fetches at most two icons and a search at most one request per
// set; see skill-logos.ts for the limits on each outbound request.
export function addSkillLogoRoutes(app: Hono<OwnerBindings>) {
  app.post("/api/owner/skill-logos/resolve", async (c) => {
    let entry: z.infer<typeof resolveSchema>;
    try {
      entry = resolveSchema.parse(await readBody(c.req.raw, 1024));
    } catch (error) {
      if (error instanceof z.ZodError || error instanceof SaveError)
        return privateJson({ error: "invalid_input" }, 422);
      throw error;
    }
    return privateJson({ logo: await resolveSkillLogo(c.env, entry) });
  });
  app.get("/api/owner/skill-logos/search", async (c) => {
    const query = searchSchema.safeParse(c.req.query("q") ?? "");
    if (!query.success) return privateJson({ error: "invalid_input" }, 422);
    return privateJson({ logos: await searchSkillLogos(c.env, query.data) });
  });
  for (const path of [
    "/api/owner/skill-logos/resolve",
    "/api/owner/skill-logos/search",
  ])
    app.all(path, () => privateJson({ error: "invalid_input" }, 405));
}
