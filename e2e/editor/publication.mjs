import assert from "node:assert/strict";
import { join } from "node:path";
import {
  canvasBody,
  canvasField,
  canvasFrame,
  waitForCanvasFocus,
} from "../support/canvas.mjs";
import { itemAction, openChecklist, openPanel, resize } from "./shell.mjs";

export async function checkPublicationControls({
  getPage,
  boot,
  sql,
  run,
  evidence,
}) {
  async function clean() {
    await boot();
    const draft = await getPage().evaluate(() =>
      structuredClone(
        window.editorFixture.recovery.store
          .getState()
          .controller.store.getState().working,
      ),
    );
    draft.profile.name = "";
    draft.profile.bio = "";
    delete draft.profile.avatar;
    delete draft.profile.banner;
    draft.profile.faceReveal = { enabled: false };
    delete draft.profile.decorationId;
    draft.appearance = {
      themeId: "leaf",
      fontId: "dm-sans",
      colorMode: "system",
    };
    draft.components = [];
    draft.links = [];
    draft.samples = {};
    draft.seo = {};
    await boot(draft);
    return draft;
  }
  const checklist = () => openChecklist(getPage());
  async function check() {
    // Opening the popover checks the saved draft.
    await checklist();
    await (await checklist())
      .getByRole("button", { name: "Complete your name", exact: true })
      .waitFor();
  }
  await run(
    "publication correction follows its project when entries are reordered",
    async () => {
      const draft = await clean();
      draft.components = [
        {
          id: "projects",
          type: "projects",
          version: 1,
          data: {
            entries: [
              {
                id: "first",
                title: "",
                summary: "First summary",
                technologies: [],
                contribution: "",
              },
              {
                id: "second",
                title: "Second",
                summary: "Second summary",
                technologies: [],
                contribution: "",
              },
            ],
          },
        },
      ];
      await boot(draft);
      await check();
      await (await checklist())
        .getByRole("button", {
          name: "Complete your projects title",
          exact: true,
        })
        .first()
        .click();
      // The issue lands on that project's title in the canvas, and the
      // target follows the entry when the order changes.
      await waitForCanvasFocus(getPage(), "Project title");
      await itemAction(getPage(), "Move Second up", "Second");
      await canvasFrame(getPage())
        .locator('[data-field$=".entries.first.title"]')
        .fill("First project");
      const entries = await getPage().evaluate(
        () =>
          window.editorFixture.recovery.store
            .getState()
            .controller.store.getState().working.components[0].data.entries,
      );
      assert.deepEqual(
        entries.map(({ id, title }) => [id, title]),
        [
          ["second", "Second"],
          ["first", "First project"],
        ],
      );
    },
  );
  await run(
    "publication issues open profile, image, link and address controls on desktop and mobile",
    async () => {
      await clean();
      for (const width of [1440, 390]) {
        await resize(getPage(), { width, height: 900 });
        await check();
        // Name and bio are fixed in the canvas.
        for (const [name, label] of [
          ["Complete your name", "Name"],
          ["Complete your bio", "Bio"],
        ]) {
          await (await checklist())
            .getByRole("button", { name, exact: true })
            .click();
          await waitForCanvasFocus(getPage(), label);
        }
        for (const [name, selector] of [
          ["Complete your avatar", '[data-publication-field="avatar"] input'],
          ["Complete your banner", '[data-publication-field="banner"] input'],
          [
            "Complete your profile link",
            '[data-publication-field="links"] input',
          ],
          [
            "Reserve or restore your address",
            '[data-publication-field="address"] input',
          ],
        ]) {
          await (await checklist())
            .getByRole("button", { name, exact: true })
            .click();
          await getPage().waitForFunction((selector) => {
            const root = document.querySelector(selector.split(" ")[0]);
            return root?.contains(document.activeElement);
          }, selector);
        }
      }
      await getPage().screenshot({
        path: join(evidence, "publication-mobile.png"),
        fullPage: true,
      });
      await resize(getPage(), { width: 1440, height: 900 });
      await openPanel(getPage(), "Build");
      await canvasField(getPage(), "Name").fill("Edited after check");
      // The open popover checks the new saved revision by itself.
      await (await checklist())
        .getByRole("button", { name: "Complete your bio", exact: true })
        .waitFor();
      await (await checklist())
        .getByRole("button", { name: "Complete your name", exact: true })
        .waitFor({ state: "detached" });
      await getPage().waitForFunction(
        () =>
          !window.editorFixture.recovery.store
            .getState()
            .controller.store.getState().pending,
      );
    },
  );
  await run(
    "publication catalog correction and edited optional samples use saved controls",
    async () => {
      const draft = await clean();
      draft.appearance.themeId = "unknown";
      draft.components = [
        {
          id: "sample-skills",
          type: "skills",
          version: 1,
          data: { categories: [], entries: [] },
        },
        {
          id: "edited-text",
          type: "text",
          version: 1,
          data: {
            title: "",
            body: {
              type: "doc",
              content: [{ type: "paragraph", content: [] }],
            },
          },
        },
      ];
      draft.samples = { "components.sample-skills": true };
      await boot(draft);
      await check();
      assert.equal(
        await (await checklist())
          .getByRole("button", { name: /skills and technologies entries/ })
          .count(),
        0,
      );
      await (await checklist())
        .getByRole("button", {
          name: "Choose an approved theme",
        })
        .click();
      // The issue lands on the Style panel's theme tiles.
      await getPage().waitForFunction(
        () =>
          document.activeElement?.closest("[data-publication-field]")?.dataset
            .publicationField === "themeId",
      );
      await getPage()
        .getByRole("region", { name: "Style", exact: true })
        .getByRole("radio", { name: "Violet" })
        .check();
      // Opening the popover checks the saved draft.
      await checklist();
      await (await checklist())
        .getByRole("button", {
          name: "Complete your text section title",
          exact: true,
        })
        .click();
      // Both issues land in the canvas. The owner removes the section
      // instead of writing its body.
      await waitForCanvasFocus(getPage(), "Section title");
      await getPage().keyboard.type("My own section");
      await (await checklist())
        .getByRole("button", {
          name: "Complete your text section text",
          exact: true,
        })
        .click();
      await getPage().waitForFunction(() =>
        document
          .querySelector("iframe.editor-canvas-frame")
          ?.contentDocument?.activeElement?.matches("[data-rich-editor]"),
      );
      await canvasFrame(getPage())
        .getByRole("button", { name: "Remove My own section", exact: true })
        .click();
      await getPage()
        .getByRole("dialog")
        .getByRole("button", { name: "Remove section", exact: true })
        .click();
      await getPage().waitForFunction(() => {
        const state = window.editorFixture.recovery.store
          .getState()
          .controller.store.getState();
        return state.status === "saved" && !state.pending;
      });
      const row = (
        await sql("SELECT draft FROM portfolio WHERE user_id='draft-alice'")
      )[0];
      const saved = JSON.parse(row.draft);
      assert.equal(saved.appearance.themeId, "violet");
      assert.deepEqual(
        saved.components.map((item) => item.id),
        ["sample-skills"],
      );
      assert.equal(saved.samples["components.sample-skills"], true);
    },
  );
  await run(
    "publication editing an untouched sample activates normal text requirements",
    async () => {
      const draft = await clean();
      draft.components = [
        {
          id: "optional-sample",
          type: "text",
          version: 1,
          data: {
            title: "Example",
            body: {
              type: "doc",
              content: [{ type: "paragraph", content: [] }],
            },
          },
        },
      ];
      draft.samples = { "components.optional-sample": true };
      await boot(draft);
      await check();
      assert.equal(
        await (await checklist())
          .getByRole("button", {
            name: "Complete your text section text",
            exact: true,
          })
          .count(),
        0,
      );
      // The canvas shows the untouched sample as an empty title and body.
      // An edit that leaves the body empty still accepts it, which brings
      // normal requirements.
      const body = await canvasBody(getPage(), { section: "optional-sample" });
      assert.equal((await body.innerText()).trim(), "");
      assert.doesNotMatch(
        await canvasFrame(getPage())
          .locator(`[data-component-id="optional-sample"]`)
          .innerText(),
        /Example/,
      );
      await body.pressSequentially("x");
      await body.press("Backspace");
      await canvasField(getPage(), "Section title").fill("My section");
      // Opening the popover checks the saved draft.
      await checklist();
      await (await checklist())
        .getByRole("button", {
          name: "Complete your text section text",
          exact: true,
        })
        .click();
      // The issue lands on the body in the canvas.
      await getPage().waitForFunction(() =>
        document
          .querySelector("iframe.editor-canvas-frame")
          ?.contentDocument?.activeElement?.matches("[data-rich-editor]"),
      );
      await (
        await canvasBody(getPage(), { section: "optional-sample" })
      ).pressSequentially("My own text");
      // Opening the popover checks the saved draft.
      await checklist();
      await (await checklist())
        .getByRole("button", { name: "Complete your name", exact: true })
        .waitFor();
      assert.equal(
        await (await checklist())
          .getByRole("button", {
            name: "Complete your text section text",
            exact: true,
          })
          .count(),
        0,
      );
      const saved = JSON.parse(
        (
          await sql("SELECT draft FROM portfolio WHERE user_id='draft-alice'")
        )[0].draft,
      );
      assert.equal(saved.samples["components.optional-sample"], undefined);
      assert.equal(
        saved.components[0].data.body.content[0].content[0].text,
        "My own text",
      );
    },
  );
  await run(
    "publication removal clears only the removed section's unfinished input",
    async () => {
      const draft = await clean();
      draft.components = [
        {
          id: "incomplete-work",
          type: "work-experience",
          version: 1,
          data: {
            entries: [
              {
                id: "role",
                role: "Developer",
                organization: "Example",
                startDate: "2026-01",
                endDate: "",
                current: false,
                description: "My work",
              },
            ],
          },
        },
      ];
      await boot(draft);
      const before = (
        await sql(
          "SELECT id,first_editor_entered_at FROM portfolio WHERE user_id='draft-alice'",
        )
      )[0];
      await check();
      await (await checklist())
        .getByRole("button", {
          name: "Complete your work experience end date",
          exact: true,
        })
        .click();
      await getPage().getByLabel("Required value").fill("2026-");
      // The correction stays above the panel while the address is edited in
      // Share.
      await openPanel(getPage(), "Share");
      await getPage().getByLabel("Address name").fill("unfinished-");
      await getPage()
        .getByRole("button", { name: "Remove this section", exact: true })
        .click();
      await getPage()
        .getByRole("dialog")
        .getByRole("button", { name: "Cancel", exact: true })
        .click();
      assert.equal(
        await getPage().getByLabel("Required value").inputValue(),
        "2026-",
      );
      await getPage()
        .getByRole("button", { name: "Remove this section", exact: true })
        .click();
      await getPage()
        .getByRole("dialog")
        .getByRole("button", { name: "Remove section", exact: true })
        .click();
      await getPage()
        .getByRole("region", { name: "Publication correction" })
        .waitFor({ state: "detached" });
      assert.equal(
        await getPage().getByLabel("Address name").inputValue(),
        "unfinished-",
      );
      assert.equal(
        await (await checklist())
          .getByRole("button", {
            name: "Finish unsaved section details",
            exact: true,
          })
          .count(),
        0,
      );
      await getPage().getByLabel("Address name").fill("publication-cleanup");
      await getPage()
        .getByRole("button", { name: "Save address", exact: true })
        .click();
      await getPage()
        .getByText("Reserved for your portfolio. Your site is still private.", {
          exact: true,
        })
        .waitFor();
      await check();
      assert.equal(
        await (await checklist())
          .getByRole("button", {
            name: "Reserve or restore your address",
            exact: true,
          })
          .count(),
        0,
      );
      const saved = (
        await sql(
          "SELECT draft,first_editor_entered_at,subdomain,published_version FROM portfolio WHERE user_id='draft-alice'",
        )
      )[0];
      assert.deepEqual(JSON.parse(saved.draft).components, []);
      assert.equal(
        saved.first_editor_entered_at,
        before.first_editor_entered_at,
      );
      assert.equal(saved.subdomain, null);
      assert.equal(saved.published_version, null);
      assert.deepEqual(
        (
          await sql(
            "SELECT name,state FROM subdomain_claim WHERE portfolio_id=?",
            [before.id],
          )
        )[0],
        { name: "publication-cleanup", state: "held" },
      );
    },
  );
}
