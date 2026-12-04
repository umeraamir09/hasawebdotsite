import assert from "node:assert/strict";
import { join } from "node:path";
import {
  addSection,
  itemAction,
  openChecklist,
  openItem,
  openSection,
  resize,
  settleAppearance,
} from "./shell.mjs";

const readGroups = (root) =>
  [...root.querySelectorAll(".pf-entry")].map((entry) => ({
    name: entry.querySelector("h3")?.textContent ?? "",
    skills: [...entry.querySelectorAll("li")].map((li) => li.textContent),
  }));

async function openSkillsSection(page) {
  await addSection(page, "Skills and technologies");
}

// Types skills in the order given, then categories, into the quick-add
// inputs. Each Enter adds one and leaves the input focused for the next.
async function fillSkills(page, skills, categories) {
  for (const name of skills) {
    const input = page.getByLabel("Add a skill", { exact: true });
    await input.fill(name);
    await input.press("Enter");
    await page
      .locator("[data-skill-id]")
      .filter({ has: page.locator(`input[value="${name}"]`) })
      .waitFor({ state: "attached" });
  }
  for (const name of categories) {
    const input = page.getByLabel("Add a category", { exact: true });
    await input.fill(name);
    await input.press("Enter");
    await page
      .locator("[data-category-id]")
      .filter({ has: page.locator(`input[value="${name}"]`) })
      .waitFor({ state: "attached" });
  }
}

// New rows start closed, so open every closed skill row before reading it.
async function openAllSkills(page) {
  const rows = page.locator("[data-skill-id]");
  for (let index = 0; index < (await rows.count()); index++)
    await openItem(rows.nth(index));
}

const skill = (page, name) =>
  page.locator("[data-skill-id]").filter({
    has: page.locator(`input[value="${name}"]`),
  });
const assign = async (page, name, category) => {
  await openItem(skill(page, name));
  await skill(page, name)
    .getByLabel("Category (optional)", { exact: true })
    .selectOption({ label: category });
};

export async function checkSkillsControls({
  getPage,
  boot,
  displayed,
  frame,
  run,
  evidence,
  iconify,
}) {
  await run(
    "skills and categories: names, assignment, ordering, confirmed removal and saved-order preview",
    async () => {
      await boot();
      const draft = await getPage().evaluate(() =>
        structuredClone(
          window.editorFixture.recovery.store
            .getState()
            .controller.store.getState().working,
        ),
      );
      draft.components = [];
      draft.samples = {};
      await boot(draft);
      const page = getPage();
      await resize(page, { width: 390, height: 844 });
      await openSkillsSection(page);
      assert.equal(await page.locator("[data-skill-id]").count(), 0);
      assert.equal(
        await page.getByLabel("Category (optional)", { exact: true }).count(),
        0,
      );
      await fillSkills(page, ["Zig", "Rust", "TypeScript", "Go"], []);
      assert.equal(
        await page.getByLabel("Category (optional)", { exact: true }).count(),
        0,
        "category select is omitted until a category exists",
      );
      await fillSkills(page, [], ["Languages", "Tools"]);
      await assign(page, "Rust", "Tools");
      await assign(page, "TypeScript", "Languages");
      await assign(page, "Go", "Languages");
      await itemAction(page, "Move Go up", "Go");
      await itemAction(page, "Move Tools up", "Tools");
      await displayed();
      const preview = () =>
        frame().evaluate(
          (source) =>
            new Function(`return (${source})`)()(
              document.querySelector("[data-component-id]"),
            ),
          readGroups.toString(),
        );
      assert.deepEqual(await preview(), [
        { name: "Tools", skills: ["Rust"] },
        { name: "Languages", skills: ["Go", "TypeScript"] },
        { name: "", skills: ["Zig"] },
      ]);
      // Cancelled and confirmed category removal keep the skills.
      const tools = page.locator("[data-category-id]").first();
      await itemAction(tools, "Remove category");
      await page
        .getByRole("button", { name: "Keep category", exact: true })
        .click();
      assert.equal(await page.locator("[data-category-id]").count(), 2);
      await itemAction(tools, "Remove category");
      await page
        .getByText("stays in your list as uncategorized", { exact: false })
        .waitFor();
      await page
        .getByRole("button", { name: "Confirm remove category", exact: true })
        .click();
      assert.equal(await page.locator("[data-category-id]").count(), 1);
      assert.equal(await page.locator("[data-skill-id]").count(), 4);
      assert.equal(
        await skill(page, "Rust")
          .getByLabel("Category (optional)", { exact: true })
          .inputValue(),
        "",
      );
      await displayed();
      assert.deepEqual(await preview(), [
        { name: "Languages", skills: ["Go", "TypeScript"] },
        { name: "", skills: ["Zig", "Rust"] },
      ]);
      // A skill typed into the quick-add input starts closed. Removal is
      // confirmed.
      await fillSkills(page, ["Nim"], []);
      assert.equal(
        await skill(page, "Nim")
          .locator(".item-list-title")
          .getAttribute("aria-expanded"),
        "false",
      );
      await itemAction(page.locator("[data-skill-id]").last(), "Remove skill");
      await page
        .getByRole("button", { name: "Keep skill", exact: true })
        .click();
      assert.equal(await page.locator("[data-skill-id]").count(), 5);
      await itemAction(page.locator("[data-skill-id]").last(), "Remove skill");
      await page
        .getByRole("button", { name: "Confirm remove skill", exact: true })
        .click();
      assert.equal(await page.locator("[data-skill-id]").count(), 4);
      await page.screenshot({
        path: join(evidence, "skills-controls-mobile.png"),
        fullPage: true,
      });
      await resize(page, { width: 1500, height: 1000 });
    },
  );

  await run(
    "skill logos: automatic match, picking another logo, none, the preview and the dark scheme",
    async () => {
      await boot();
      const draft = await getPage().evaluate(() =>
        structuredClone(
          window.editorFixture.recovery.store
            .getState()
            .controller.store.getState().working,
        ),
      );
      draft.components = [];
      draft.samples = {};
      await boot(draft);
      const page = getPage();
      await resize(page, { width: 390, height: 844 });
      await openSkillsSection(page);
      await fillSkills(page, ["TypeScript", "Rust", "Zig"], []);
      await openAllSkills(page);
      const toggle = (name, label) =>
        skill(page, name).getByRole("button", { name: label, exact: true });
      // The automatic match shows in the control before anything is picked.
      await toggle("TypeScript", "Logo: typescript-icon").waitFor();
      await toggle("Rust", "Logo: rust").waitFor();
      await toggle("Zig", "Logo: No logo").waitFor();
      const logos = () =>
        frame().evaluate(() =>
          [...document.querySelectorAll(".pf-tags li")].map((li) => ({
            name: li.textContent,
            logo: li.querySelector(".pf-skill-logo svg") !== null,
            hidden:
              li
                .querySelector(".pf-skill-logo")
                ?.getAttribute("aria-hidden") === "true",
          })),
        );
      await displayed();
      assert.deepEqual(await logos(), [
        { name: "TypeScript", logo: true, hidden: true },
        { name: "Rust", logo: true, hidden: true },
        { name: "Zig", logo: false, hidden: false },
      ]);
      // The server read all four set lists and fetched only icons it used.
      const requests = iconify.state.requests;
      for (const set of ["logos", "devicon", "skill-icons", "simple-icons"])
        assert.ok(
          requests.some((request) =>
            request.startsWith(`/collection?prefix=${set}&`),
          ),
          `${set} list requested`,
        );
      assert.ok(
        requests.every((request) => !/zig/i.test(request)),
        "a skill with no match makes no icon request",
      );

      // Pick another logo from the search results, on a phone-sized screen.
      await toggle("TypeScript", "Logo: typescript-icon").click();
      const panel = page.getByRole("group", { name: "Choose a logo" });
      await panel.getByLabel("Search logos", { exact: true }).fill("docker");
      const pick = panel.getByRole("button", {
        name: "devicon:docker",
        exact: true,
      });
      await pick.waitFor();
      const box = await pick.boundingBox();
      assert.ok(box && box.height >= 44, "result buttons are tap-sized");
      assert.ok(
        box.x >= 0 && box.x + box.width <= 390,
        "the picker fits a 390 px screen",
      );
      await pick.click();
      assert.equal(await pick.getAttribute("aria-pressed"), "true");
      await toggle("TypeScript", "Logo: docker").waitFor();
      await displayed();
      assert.equal(
        await frame().evaluate(() =>
          document
            .querySelector(".pf-tags li .pf-skill-logo path")
            ?.getAttribute("fill"),
        ),
        "#1d63ed",
        "the preview draws the chosen logo",
      );
      await page.screenshot({
        path: join(evidence, "skill-logo-picker-mobile.png"),
        fullPage: true,
      });

      // No logo, then back to automatic.
      await panel.getByRole("button", { name: "No logo", exact: true }).click();
      await toggle("TypeScript", "Logo: No logo").waitFor();
      await displayed();
      assert.deepEqual((await logos())[0], {
        name: "TypeScript",
        logo: false,
        hidden: false,
      });
      await panel
        .getByRole("button", { name: "Automatic", exact: true })
        .click();
      await toggle("TypeScript", "Logo: typescript-icon").waitFor();
      await displayed();
      assert.equal((await logos())[0]?.logo, true);

      // A black logo follows the page's ink in both color schemes.
      await resize(page, { width: 1500, height: 1000 });
      const ink = async () => {
        await settleAppearance(frame());
        return frame().evaluate(() => {
          const path = document
            .querySelectorAll(".pf-tags li")[1]
            ?.querySelector(".pf-skill-logo path");
          const page = getComputedStyle(document.body);
          return {
            fill: path ? getComputedStyle(path).fill : null,
            color: page.color,
          };
        });
      };
      const light = await ink();
      assert.equal(light.fill, light.color);
      const scheme = page.getByRole("button", { name: "Dark preview" });
      await scheme.click();
      await frame().waitForFunction(
        () => document.documentElement.dataset.colorMode === "dark",
      );
      const dark = await ink();
      assert.equal(dark.fill, dark.color);
      assert.notEqual(dark.fill, light.fill);
      await scheme.click();
      await page.screenshot({ path: join(evidence, "skill-logo-picker.png") });

      // An unreachable Iconify leaves the names in place and breaks nothing.
      iconify.state.failure = 503;
      const asked = iconify.state.requests.length;
      try {
        await fillSkills(page, ["Vue"], []);
        await openAllSkills(page);
        await toggle("Vue", "Logo: No logo").waitFor();
        // The failed lookup has happened before the preview is checked.
        for (
          let tries = 0;
          iconify.state.requests.length === asked && tries < 100;
          tries++
        )
          await page.waitForTimeout(100);
        assert.ok(iconify.state.requests.length > asked);
        await displayed();
        assert.equal((await logos()).at(-1)?.logo, false);
      } finally {
        iconify.state.failure = null;
      }
    },
  );
}

// Builds a published-journey fixture: saved order differs from category order.
export async function preparePublishedSkills(page) {
  await openSkillsSection(page);
  const checklist = () => openChecklist(page);
  await fillSkills(page, ["Zig"], []);
  await openItem(skill(page, "Zig"));
  await skill(page, "Zig").getByLabel("Skill name", { exact: true }).fill("");
  await (await checklist())
    .getByRole("button", { name: /^(Publish|Publish changes|Try again)$/ })
    .click();
  await (await checklist())
    .getByText(/skills and technologies name/i)
    .first()
    .waitFor();
  await page
    .locator("[data-skill-id]")
    .first()
    .getByLabel("Skill name", { exact: true })
    .fill("Zig");
  await fillSkills(page, ["Rust", "TypeScript", "Go"], ["Languages", "Tools"]);
  await assign(page, "Rust", "Tools");
  await assign(page, "TypeScript", "Languages");
  await assign(page, "Go", "Languages");
  await itemAction(page, "Move Go up", "Go");
  await itemAction(page, "Move Tools up", "Tools");
  await page.evaluate(() =>
    window.editorFixture.recovery.store.getState().controller.flushValid(),
  );
  await openSection(page, "Profile");
}

export async function assertPublishedSkills(page, html) {
  const result = await page.evaluate(
    ({ markup, source }) => {
      const read = new Function(`return (${source})`)();
      const doc = new DOMParser().parseFromString(markup, "text/html");
      const section = doc.querySelector('[data-component="skills"]');
      const draft = window.editorFixture.recovery.store
        .getState()
        .controller.store.getState().working;
      const component = draft.components.find((item) => item.type === "skills");
      // Expected groups come from the saved draft: category order, then the
      // uncategorized group, each in saved entry order.
      const expected = component.data.categories
        .map((category) => ({
          name: category.name,
          skills: component.data.entries
            .filter((entry) => entry.categoryId === category.id)
            .map((entry) => entry.name),
        }))
        .concat([
          {
            name: "",
            skills: component.data.entries
              .filter((entry) => !entry.categoryId)
              .map((entry) => entry.name),
          },
        ])
        .filter((group) => group.skills.length);
      return {
        groups: section ? read(section) : null,
        expected,
        text: section?.textContent ?? "",
        extras: section?.querySelectorAll("meter,progress,[role=meter],img")
          .length,
      };
    },
    { markup: html, source: readGroups.toString() },
  );
  assert.deepEqual(result.groups, [
    { name: "Tools", skills: ["Rust"] },
    { name: "Languages", skills: ["Go", "TypeScript"] },
    { name: "", skills: ["Zig"] },
  ]);
  assert.deepEqual(result.groups, result.expected);
  assert.equal(result.extras, 0);
  assert.doesNotMatch(result.text, /\d\s*\/\s*\d|%|level|rating|expert/i);
}
