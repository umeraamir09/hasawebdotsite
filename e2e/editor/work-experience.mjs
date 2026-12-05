import assert from "node:assert/strict";
import { join } from "node:path";
import {
  canvasField,
  waitForCanvasField,
  waitForCanvasFocus,
} from "../support/canvas.mjs";
import {
  addSection,
  closeSheet,
  editSelected,
  itemAction,
  openChecklist,
  openSection,
  outline,
  resize,
} from "./shell.mjs";

async function addWorkComponent(page) {
  await addSection(page, "Work experience");
}
const flush = (page) =>
  page.evaluate(() =>
    window.editorFixture.recovery.store.getState().controller.flushValid(),
  );

export async function checkWorkExperienceControls(controls) {
  await checkWorkEntryControls(controls);
  await checkWorkLogoControls(controls);
}

async function checkWorkEntryControls({
  getPage,
  boot,
  displayed,
  frame,
  sql,
  run,
  evidence,
}) {
  await run(
    "work experience: empty start, ongoing role, reversed dates, link recovery, ordering and confirmed removal",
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
      await addWorkComponent(page);
      assert.equal(await page.locator("[data-work-id]").count(), 0);
      await page.getByRole("button", { name: "Add role", exact: true }).click();
      // The new entry's role takes focus in the canvas, with the sheet closed.
      await waitForCanvasFocus(page, "Role");
      await page.keyboard.type("Staff Engineer");
      await waitForCanvasField(page, "Role", { text: "Staff Engineer" });
      await editSelected(page);
      const first = page.locator("[data-work-id]").first();
      assert.equal(
        await first
          .getByLabel("Start date", { exact: true })
          .getAttribute("aria-invalid"),
        "true",
      );
      await first.getByLabel("Start date", { exact: true }).fill("2024-05");
      const end = first.getByLabel("End date", { exact: true });
      await end.fill("2024-01");
      assert.equal(await end.getAttribute("aria-invalid"), "true");
      const noteId = await end.getAttribute("aria-describedby");
      assert.ok(noteId);
      assert.match(
        await page.locator(`[id="${noteId}"]`).innerText(),
        /End date must not precede start date/,
      );
      assert.equal((await flush(page)).hasLocalOnlyInput, true);
      // Reversed dates block Publish and are reported as the end date.
      const checklist = () => openChecklist(page);
      await (await checklist())
        .getByRole("button", { name: /^(Publish|Publish changes|Try again)$/ })
        .click();
      await (await checklist())
        .getByText(/Finish unsaved.*end date/i)
        .first()
        .waitFor();
      assert.equal(
        await (await checklist()).getByText("You're live").count(),
        0,
      );
      // On a phone the issue reopens the editor sheet at that field.
      await (await checklist())
        .getByRole("button", { name: /Finish unsaved.*end date/i })
        .click();
      await first.getByLabel("End date", { exact: true }).fill("2024-09");
      assert.equal((await flush(page)).hasLocalOnlyInput, false);
      // Ongoing role: no end date is stored or required.
      await first.getByLabel("I currently work here", { exact: true }).check();
      assert.equal(
        await first.getByLabel("End date", { exact: true }).count(),
        0,
      );
      await first
        .getByLabel("Organization link (optional)", { exact: true })
        .fill("javascript:alert(1)");
      await closeSheet(page);
      await canvasField(page, "Description").fill("Line one\nLine two");
      await editSelected(page);
      await page.getByRole("button", { name: "Add role", exact: true }).click();
      await waitForCanvasFocus(page, "Role");
      await canvasField(page, "Role").nth(1).fill("Intern");
      await editSelected(page);
      const second = page.locator("[data-work-id]").nth(1);
      await second
        .getByLabel("Organization link (optional)", { exact: true })
        .fill("https://");
      const result = await flush(page);
      assert.equal(result.hasLocalOnlyInput, true);
      const saved = JSON.parse(
        (
          await sql("SELECT draft FROM portfolio WHERE user_id='draft-alice'")
        )[0].draft,
      );
      const [a, b] = saved.components[0].data.entries;
      assert.equal(a.current, true);
      assert.equal("endDate" in a, false);
      assert.equal(a.description, "Line one\nLine two");
      assert.equal(b.organization, "");
      await page.reload();
      await page.waitForFunction(() => window.editorFixture?.ready);
      await page
        .getByRole("button", { name: "Continue preserved edits", exact: true })
        .click();
      // Opening a section moves focus to its header a frame later. A field
      // focused before that frame keeps focus, so its first keystroke lands.
      const row = (await outline(page)).getByRole("button", {
        name: "Work experience",
        exact: true,
      });
      await row.click({ trial: true });
      assert.equal(
        await row.evaluate(async (button) => {
          const find = () =>
            Array.from(document.querySelectorAll("label")).find((label) =>
              label.textContent.includes("Organization link (optional)"),
            )?.control;
          // Focus the field in the same task that renders it.
          const field = await new Promise((resolve) => {
            const observer = new MutationObserver(() => {
              const found = find();
              if (!found) return;
              observer.disconnect();
              found.focus();
              resolve(found);
            });
            observer.observe(document.body, { childList: true, subtree: true });
            button.click();
          });
          await new Promise((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(resolve)),
          );
          const active = document.activeElement;
          return active === field
            ? "field"
            : (active?.getAttribute("aria-label") ?? active?.tagName);
        }),
        "field",
      );
      await page.waitForFunction(() =>
        Array.from(document.querySelectorAll("label")).some(
          (label) =>
            label.textContent.includes("Organization link (optional)") &&
            label.control?.value === "javascript:alert(1)",
        ),
      );
      await page
        .locator("[data-work-id]")
        .first()
        .getByLabel("Organization link (optional)", { exact: true })
        .fill("");
      await itemAction(page, "Move Intern up", "Intern");
      assert.equal(
        await page
          .locator("[data-work-id]")
          .first()
          .getByLabel("Organization link (optional)", { exact: true })
          .inputValue(),
        "https://",
      );
      await itemAction(page.locator("[data-work-id]").first(), "Remove role");
      await page
        .getByRole("button", { name: "Keep role", exact: true })
        .click();
      assert.equal(await page.locator("[data-work-id]").count(), 2);
      await itemAction(page.locator("[data-work-id]").first(), "Remove role");
      await page
        .getByRole("button", { name: "Confirm remove role", exact: true })
        .click();
      assert.equal((await flush(page)).hasLocalOnlyInput, false);
      assert.equal(
        await page.locator("[data-work-id]").getAttribute("data-work-id"),
        a.id,
      );
      await displayed();
      assert.equal(
        await frame().locator("[data-component-id] .pf-entry a").count(),
        0,
      );
      await page.screenshot({
        path: join(evidence, "work-experience-controls-mobile.png"),
        fullPage: true,
      });
      await resize(page, { width: 1500, height: 1000 });
    },
  );
}

const FIXTURE_SITE = "https://icons-fixture.example/";

async function checkWorkLogoControls({
  getPage,
  boot,
  displayed,
  frame,
  sql,
  run,
  evidence,
}) {
  await run(
    "work experience logo: site icon, upload, replace, remove and stale link",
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
      await addWorkComponent(page);
      await page.getByRole("button", { name: "Add role", exact: true }).click();
      const entry = page.locator("[data-work-id]").first();
      await canvasField(page, "Organization").fill("Acme");
      const saved = async () => {
        await flush(page);
        const draft = JSON.parse(
          (
            await sql("SELECT draft FROM portfolio WHERE user_id='draft-alice'")
          )[0].draft,
        );
        return draft.components[0].data.entries[0];
      };
      const logoPreview = entry.locator(".profile-image-preview-logo");
      const status = entry.locator("[data-work-logo] > p[role='status']");
      // No link: the site icon cannot be fetched and the circle shows the initial.
      assert.equal(
        await entry.getByRole("button", { name: "Use site icon" }).isDisabled(),
        true,
      );
      assert.equal((await logoPreview.innerText()).trim(), "A");
      const link = entry.getByLabel("Organization link (optional)", {
        exact: true,
      });
      // A site that has no icon, and a site that resolves to a private address.
      for (const site of [
        "https://plain-fixture.example/",
        "https://private-fixture.example/",
      ]) {
        await link.fill(site);
        await entry.getByRole("button", { name: "Use site icon" }).click();
        await status.getByText("No icon found for this site.").waitFor();
        assert.equal("favicon" in (await saved()), false);
        assert.equal((await logoPreview.innerText()).trim(), "A");
      }
      await link.fill(FIXTURE_SITE);
      await entry.getByRole("button", { name: "Use site icon" }).click();
      await logoPreview.locator("img[data-site-icon]").waitFor();
      const favicon = (await saved()).favicon;
      assert.equal(favicon.sourceUrl, FIXTURE_SITE);
      assert.match(favicon.assetId, /^[0-9a-f-]{36}$/);
      assert.equal(
        await logoPreview
          .locator("img")
          .evaluate((image) => image.naturalWidth > 0),
        true,
      );
      // The preview draws the same icon in the circle.
      await displayed();
      await frame()
        .locator(".pf-work-logo img")
        .first()
        .waitFor({ state: "attached" });
      // Changing the link leaves the icon stored but hidden, as on the published page.
      await link.fill("https://plain-fixture.example/");
      await logoPreview.locator("img").waitFor({ state: "detached" });
      assert.equal((await logoPreview.innerText()).trim(), "A");
      assert.equal((await saved()).favicon.assetId, favicon.assetId);
      await link.fill(FIXTURE_SITE);
      await logoPreview.locator("img[data-site-icon]").waitFor();
      // An uploaded logo replaces the icon, and removing it brings the icon back.
      const image = Array.from(
        await page.evaluate(async () => {
          const canvas = document.createElement("canvas");
          canvas.width = 128;
          canvas.height = 128;
          const context = canvas.getContext("2d");
          context.fillStyle = "#7a3d8f";
          context.fillRect(0, 0, 128, 128);
          const blob = await new Promise((resolve) =>
            canvas.toBlob(resolve, "image/png"),
          );
          return Array.from(new Uint8Array(await blob.arrayBuffer()));
        }),
      );
      const region = entry.getByRole("region", { name: "Logo image" });
      await region.getByLabel("Upload logo").setInputFiles({
        name: "logo.png",
        mimeType: "image/png",
        buffer: Buffer.from(image),
      });
      await region
        .getByText("Upload complete. Your draft image is ready.")
        .waitFor();
      const uploaded = (await saved()).logo.assetId;
      assert.notEqual(uploaded, favicon.assetId);
      assert.equal(await logoPreview.locator("img[data-site-icon]").count(), 0);
      assert.match(
        await logoPreview.locator("img").getAttribute("src"),
        new RegExp(`/api/assets/${uploaded}\\?purpose=logo`),
      );
      await page.screenshot({
        path: join(evidence, "work-logo-controls.png"),
        fullPage: true,
      });
      await region.getByRole("button", { name: "Remove logo" }).click();
      await logoPreview.locator("img[data-site-icon]").waitFor();
      assert.equal("logo" in (await saved()), false);
      await entry.getByRole("button", { name: "Remove site icon" }).click();
      await logoPreview.locator("img").waitFor({ state: "detached" });
      const final = await saved();
      assert.equal("favicon" in final, false);
      assert.equal((await logoPreview.innerText()).trim(), "A");
      // The controls fit a phone.
      await resize(page, { width: 390, height: 844 });
      assert.equal(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth,
        ),
        true,
      );
      await page.screenshot({
        path: join(evidence, "work-logo-controls-mobile.png"),
        fullPage: true,
      });
      await resize(page, { width: 1500, height: 1000 });
    },
  );
}

export async function preparePublishedWork(page) {
  await addWorkComponent(page);
  await page.getByRole("button", { name: "Add role", exact: true }).click();
  const checklist = () => openChecklist(page);
  await (await checklist())
    .getByRole("button", { name: /^(Publish|Publish changes|Try again)$/ })
    .click();
  // The checklist lands on the role in the canvas.
  await (await checklist())
    .getByRole("button", { name: /work experience role/i })
    .first()
    .click();
  await waitForCanvasFocus(page, "Role");
  await page.keyboard.type("Senior Engineer");
  await waitForCanvasField(page, "Role", { text: "Senior Engineer" });
  const first = page.locator("[data-work-id]").first();
  await canvasField(page, "Organization").fill("Example Org");
  await first
    .getByLabel("Organization link (optional)", { exact: true })
    .fill(FIXTURE_SITE);
  await first.getByRole("button", { name: "Use site icon" }).click();
  await first.locator("img[data-site-icon]").waitFor();
  await first.getByLabel("Start date", { exact: true }).fill("2020-01");
  await first.getByLabel("I currently work here", { exact: true }).check();
  await canvasField(page, "Description").fill("Built things.\nLed a team.");
  await page.getByRole("button", { name: "Add role", exact: true }).click();
  await waitForCanvasFocus(page, "Role");
  const second = page.locator("[data-work-id]").nth(1);
  await canvasField(page, "Role").nth(1).fill("Intern");
  await canvasField(page, "Organization").nth(1).fill("Acme");
  await second.getByLabel("Start date", { exact: true }).fill("2018-06");
  await second.getByLabel("End date", { exact: true }).fill("2018-09");
  await canvasField(page, "Description").nth(1).fill("Summer placement");
  await itemAction(page, "Move Intern up", "Intern");
  await flush(page);
  await openSection(page, "Profile");
}

export async function assertPublishedWork(page, html) {
  const rows = await page.evaluate((markup) => {
    const doc = new DOMParser().parseFromString(markup, "text/html");
    return [
      ...doc.querySelectorAll('[data-component="work-experience"] .pf-entry'),
    ].map((entry) => ({
      role: entry.querySelector(".pf-work-body > .pf-muted")?.textContent,
      organization: entry.querySelector("h3")?.textContent,
      initial: entry.querySelector(".pf-work-logo")?.textContent,
      logo: entry.querySelector(".pf-work-logo img")?.getAttribute("src"),
      text: entry.textContent,
      links: [...entry.querySelectorAll("a")].map((link) =>
        link.getAttribute("href"),
      ),
      description: entry.querySelector(".pf-work-body > p:last-child")
        ?.textContent,
    }));
  }, html);
  assert.deepEqual(
    rows.map((row) => row.role),
    ["Intern", "Senior Engineer"],
  );
  assert.deepEqual(rows[0].links, []);
  assert.equal(rows[0].organization, "Acme");
  assert.equal(rows[0].initial, "A");
  assert.match(rows[0].text, /Jun 2018 – Sep 2018/);
  assert.deepEqual(rows[1].links, [FIXTURE_SITE]);
  // The fetched site icon is a published asset, not a link to the site.
  assert.equal(rows[0].logo, undefined);
  assert.equal(rows[1].initial, "");
  assert.match(rows[1].logo, /\/assets\/[0-9a-f-]{36}$/);
  assert.equal(new URL(rows[1].logo).hostname.includes("icons-fixture"), false);
  assert.match(rows[1].text, /Jan 2020 – Present/);
  assert.equal(rows[1].description, "Built things.\nLed a team.");
  assert.doesNotMatch(html, /Education/);
  return rows;
}
