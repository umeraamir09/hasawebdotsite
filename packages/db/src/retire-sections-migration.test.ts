import { readdirSync, readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { readDraft } from "@hasaweb/schema";
import { describe, expect, it } from "vitest";

const directory = fileURLToPath(new URL("../migrations", import.meta.url));
const TARGET = "0025_retire_social_resume_sections.sql";
const sql = (file: string) =>
  readFileSync(`${directory}/${file}`, "utf8").replaceAll(
    "--> statement-breakpoint",
    "",
  );

const link = (id: string, profile: boolean, social: boolean) => ({
  id,
  label: id,
  kind: "website",
  value: `https://example.test/${id}`,
  showInProfile: profile,
  showInSocialComponent: social,
});
const draft = (over: Record<string, unknown>) => ({
  schemaVersion: 2,
  profile: { name: "Ada", bio: "Bio", faceReveal: { enabled: false } },
  links: [],
  components: [],
  appearance: { themeId: "leaf", fontId: "dm-sans", colorMode: "system" },
  seo: {},
  samples: {},
  ...over,
});
const stored = {
  both: draft({
    links: [
      link("social-only", false, true),
      link("profile-only", true, false),
      link("hidden", false, false),
      link("everywhere", true, true),
    ],
    components: [
      { id: "proj", type: "projects", version: 1, data: { entries: [] } },
      { id: "social", type: "social-links", version: 1, data: {} },
      {
        id: "about",
        type: "text",
        version: 1,
        data: { title: "About", body: { type: "doc", content: [] } },
      },
      {
        id: "cv",
        type: "resume",
        version: 1,
        data: { file: { assetId: "pdf-1" } },
      },
      { id: "contact", type: "contact", version: 1, data: {} },
    ],
    samples: {
      "components.social": true,
      "components.about": true,
      "profile.name": true,
    },
  }),
  // Without a Social links section the flag showed the link nowhere.
  flagOnly: draft({ links: [link("social-only", false, true)] }),
  emptyResume: draft({
    components: [{ id: "cv", type: "resume", version: 1, data: {} }],
    samples: { "components.cv": true },
  }),
  legacy: draft({
    schemaVersion: 1,
    links: [link("social-only", false, true)],
    components: [{ id: "social", type: "social-links", version: 1, data: {} }],
  }),
  current: draft({
    links: [
      {
        id: "email",
        label: "Email",
        kind: "email",
        value: "ada@example.test",
        showInProfile: true,
      },
    ],
  }),
};

type Row = {
  revision: number;
  draft: {
    profile: Record<string, unknown>;
    links: { id: string; showInProfile: boolean }[];
    components: { id: string }[];
    samples: Record<string, boolean>;
  };
};

function migrated() {
  const db = new DatabaseSync(":memory:");
  for (const file of readdirSync(directory)
    .filter((name) => name.endsWith(".sql") && name < TARGET)
    .sort())
    db.exec(sql(file));
  for (const [id, value] of Object.entries(stored)) {
    db.prepare(
      "INSERT INTO user (id,name,email,email_verified,created_at,updated_at) VALUES (?,?,?,1,0,0)",
    ).run(id, id, `${id}@example.test`);
    db.prepare(
      "INSERT INTO portfolio (id,user_id,draft,draft_rev,draft_validation_version,setup_progress,created_at,updated_at) VALUES (?,?,?,7,2,?,0,0)",
    ).run(
      id,
      id,
      JSON.stringify(value),
      '{"schemaVersion":1,"step":"address"}',
    );
  }
  db.exec(sql(TARGET));
  const read = () =>
    Object.fromEntries(
      (
        db
          .prepare(
            "SELECT id, draft_rev AS revision, draft FROM portfolio WHERE id != 'internal-example'",
          )
          .all() as { id: string; revision: number; draft: string }[]
      ).map((row) => [
        row.id,
        { revision: row.revision, draft: JSON.parse(row.draft) },
      ]),
    ) as Record<keyof typeof stored, Row>;
  return { db, read };
}

describe("migration 0025: retire the Social links and Resume sections", () => {
  it("removes both sections and their markers, keeping order and other content", () => {
    const { both } = migrated().read();
    expect(both.revision).toBe(8);
    expect(both.draft.components.map((item) => item.id)).toEqual([
      "proj",
      "about",
      "contact",
    ]);
    expect(both.draft.samples).toEqual({
      "components.about": true,
      "profile.name": true,
    });
  });

  it("moves the Resume section's PDF to the profile", () => {
    const { both, emptyResume } = migrated().read();
    expect(both.draft.profile.resume).toEqual({ assetId: "pdf-1" });
    expect(emptyResume.draft.profile).not.toHaveProperty("resume");
    expect(emptyResume.draft.components).toEqual([]);
    expect(emptyResume.draft.samples).toEqual({});
  });

  it("shows a link the Social links section showed in the profile instead", () => {
    const { both, flagOnly, legacy } = migrated().read();
    expect(
      both.draft.links.map((item) => [item.id, item.showInProfile]),
    ).toEqual([
      ["social-only", true],
      ["profile-only", true],
      ["hidden", false],
      ["everywhere", true],
    ]);
    expect(flagOnly.draft.links[0]?.showInProfile).toBe(false);
    expect(legacy.draft.links[0]?.showInProfile).toBe(true);
    for (const { draft } of [both, flagOnly, legacy])
      for (const item of draft.links)
        expect(item).not.toHaveProperty("showInSocialComponent");
  });

  it("produces drafts the current schema reads and leaves current drafts alone", () => {
    const rows = migrated().read();
    for (const { draft } of Object.values(rows))
      expect(() => readDraft(draft)).not.toThrow();
    expect(rows.current).toEqual({ revision: 7, draft: stored.current });
  });

  it("changes nothing when it runs again", () => {
    const { db, read } = migrated();
    const first = read();
    db.exec(sql(TARGET));
    expect(read()).toEqual(first);
  });
});
