import assert from "node:assert/strict";
import { join } from "node:path";
import {
  canvasBody,
  canvasFrame,
  canvasToolbar,
  emptyCanvasField,
  pasteIntoCanvas,
} from "../support/canvas.mjs";
import {
  addSection,
  openSection,
  outline,
  outlineOrder,
  resize,
} from "./shell.mjs";

const markup =
  '<h2>How I work</h2><p>A careful process <a href="https://example.com/process">Read more</a>.</p><ul><li><p>Listen first</p></li></ul><ol start="3"><li><p>Ship carefully</p></li></ol>';
const hostile =
  '<script>window.richTextExecuted=true</script><img src="/missing" onerror="window.richTextExecuted=true"><iframe srcdoc="<script>parent.richTextExecuted=true</script>"></iframe><p style="color:red" onclick="window.richTextExecuted=true"><a href="javascript:alert(1)">Unsafe destination</a></p>';

const flush = (page) =>
  page.evaluate(() =>
    window.editorFixture.recovery.store.getState().controller.flushValid(),
  );
// The owner pausing: the draft history ends the open typing step, as it
// does after about a second without a change.
const pause = (page) =>
  page.evaluate(() =>
    window.editorFixture.recovery.store.getState().controller.history.seal(),
  );
const workingBody = (page, id) =>
  page.evaluate(
    (id) =>
      window.editorFixture.recovery.store
        .getState()
        .controller.store.getState()
        .working.components.find((item) => item.id === id)?.data.body,
    id,
  );

export async function preparePublishedText(page) {
  await addSection(page, "Text section");
  await emptyCanvasField(page, "Section title").fill("My approach");
  const [id] = (await outlineOrder(page)).slice(-1);
  const body = await canvasBody(page, { section: id });
  await pasteIntoCanvas(body, {
    "text/html": markup + hostile,
    "text/plain": "Pasted content",
  });
  await flush(page);
  await openSection(page, "Profile");
}

export async function assertPublishedText(page, html) {
  const content = await page.evaluate((html) => {
    const doc = new DOMParser().parseFromString(html, "text/html");
    const section = doc.querySelector('[data-component="text"]');
    return {
      text: section?.textContent,
      heading: section?.querySelector(".pf-rich-text h3, .pf-richtext h3, h3")
        ?.textContent,
      lists: section?.querySelectorAll("ul li, ol li").length,
      start: section?.querySelector("ol")?.getAttribute("start"),
      href: section?.querySelector("a")?.getAttribute("href"),
      unsafe: section?.querySelectorAll(
        'script,iframe,img,[onclick],[style],a[href^="javascript:"]',
      ).length,
      editing: section?.querySelectorAll(
        "[data-rich-field],[data-rich-view],[data-field],[contenteditable]",
      ).length,
    };
  }, html);
  assert.match(content.text, /My approach/);
  assert.match(content.text, /How I work/);
  assert.equal(content.heading, "How I work");
  assert.equal(content.lists, 2);
  assert.equal(content.start, "3");
  assert.equal(content.href, "https://example.com/process");
  assert.equal(content.unsafe, 0);
  assert.equal(content.editing, 0);
}

export async function checkTextControls({ getPage, boot, sql, run, evidence }) {
  await run(
    "canvas body: hostile paste, shortcuts, toolbar, undo, recovery and saved reload",
    async (mark) => {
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
      // The canvas editor mounts only when a body first takes focus.
      const loaded = () =>
        canvasFrame(page).locator("[data-rich-editor]").count();
      await addSection(page, "Text section");
      assert.equal(await loaded(), 0);
      await emptyCanvasField(page, "Section title").fill("My approach");
      const [id] = await outlineOrder(page);
      mark("open body");
      let input = await canvasBody(page, { section: id });
      assert.equal(await loaded(), 1);
      // The panel has no body editor; the body is the canvas.
      assert.equal(
        await page
          .getByRole("textbox", { name: "Section body", exact: true })
          .count(),
        0,
      );
      mark("hostile paste");
      await pasteIntoCanvas(input, {
        "text/html": markup + hostile,
        "text/plain": "Pasted content",
      });
      await flush(page);
      await pause(page);
      const saved = JSON.parse(
        (
          await sql("SELECT draft FROM portfolio WHERE user_id='draft-alice'")
        )[0].draft,
      );
      const body = saved.components[0].data.body;
      assert.ok(body.content.some((node) => node.type === "heading"));
      assert.ok(
        body.content.some(
          (node) => node.type === "orderedList" && node.attrs.start === 3,
        ),
      );
      assert.doesNotMatch(
        JSON.stringify(body),
        /javascript:|onclick|srcdoc|"type":"script"/,
      );
      assert.equal(
        await canvasFrame(page)
          .locator("body")
          .evaluate(() => window.richTextExecuted),
        undefined,
      );

      // Markdown typed as you go, with the caret kept through every
      // model update.
      mark("markdown typing");
      await input.press("Control+End");
      await input.press("Enter");
      await input.pressSequentially("## Plan", { delay: 20 });
      await input.press("Enter");
      await input.pressSequentially("- first **bold** and *soft* words", {
        delay: 20,
      });
      await input.press("Enter");
      await input.press("Enter");
      await input.pressSequentially("[docs](https://example.com/docs) end", {
        delay: 20,
      });
      await input.locator("h4", { hasText: "Plan" }).waitFor();
      await input.locator("ul li strong", { hasText: "bold" }).waitFor();
      await input.locator("ul li em", { hasText: "soft" }).waitFor();
      await input.locator('a[href="https://example.com/docs"]').waitFor();
      await flush(page);
      const typed = await workingBody(page, id);
      assert.ok(
        typed.content.some(
          (node) =>
            node.type === "heading" &&
            node.attrs.level === 3 &&
            node.content?.[0]?.text === "Plan",
        ),
      );
      assert.match(
        JSON.stringify(typed),
        /"text":"bold","marks":\[\{"type":"bold"\}\]/,
      );

      // Undo goes to the draft history: one stack for the canvas.
      mark("undo in the body");
      await pause(page);
      await input.pressSequentially(" more", { delay: 20 });
      await page.waitForFunction(
        (id) =>
          JSON.stringify(
            window.editorFixture.recovery.store
              .getState()
              .controller.store.getState()
              .working.components.find((item) => item.id === id)?.data.body,
          ).includes(" end more"),
        id,
      );
      mark("undo in the body: undo");
      await input.press("Control+z");
      // Only the last step goes: the pasted "Read more" link stays.
      await page.waitForFunction((id) => {
        const body = JSON.stringify(
          window.editorFixture.recovery.store
            .getState()
            .controller.store.getState()
            .working.components.find((item) => item.id === id)?.data.body,
        );
        return (
          !body.includes(" end more") &&
          body.includes('"text":" end"') &&
          body.includes("Read more")
        );
      }, id);
      mark("undo in the body: redo");
      await input.press("Control+Shift+z");
      await input.locator("p", { hasText: /end more$/ }).waitFor();
      // An undo from the page reaches the body after the owner leaves it.
      mark("undo from the page");
      await input.press("Escape");
      await (await outline(page))
        .getByRole("button", { name: "My approach", exact: true })
        .press("Control+z");
      await input.locator("p", { hasText: /end$/ }).waitFor();
      await (await outline(page))
        .getByRole("button", { name: "My approach", exact: true })
        .press("Control+Shift+z");
      await input.locator("p", { hasText: /end more$/ }).waitFor();

      // Reload shows the saved body, with the published page's tags.
      mark("reload and first click");
      await flush(page);
      await page.reload();
      await page.waitForFunction(() => window.editorFixture?.ready);
      // The first click puts the caret where it lands, not at the end.
      await canvasFrame(page)
        .locator(`[data-component-id="${id}"] [data-rich-view] h3`)
        .click({ position: { x: 2, y: 4 } });
      input = await canvasBody(page, { section: id });
      await input.press("Z");
      await input.locator("h3", { hasText: /^ZHow I work$/ }).waitFor();
      await input.press("Backspace");
      await input.locator("h3", { hasText: /^How I work$/ }).waitFor();
      assert.equal(
        await input.locator("ol").first().getAttribute("start"),
        "3",
      );

      // A body too long for the draft stays in this browser, whole.
      mark("oversized body");
      await input.fill("x".repeat(1_048_576));
      const oversized = await flush(page);
      assert.equal(oversized.hasLocalOnlyInput, true);
      assert.equal((await input.innerText()).trim().length, 1_048_576);
      await page.reload();
      await page.waitForFunction(() => window.editorFixture?.ready);
      await page
        .getByRole("button", { name: "Continue preserved edits", exact: true })
        .click();
      const frame = canvasFrame(page);
      await frame
        .locator(
          `[data-component-id="${id}"] [data-rich-editor][aria-invalid="true"]`,
        )
        .waitFor();
      input = await canvasBody(page, { section: id });
      await page.waitForFunction(
        async () =>
          document
            .querySelector("iframe.editor-canvas-frame")
            ?.contentDocument?.querySelector("[data-rich-editor]")?.textContent
            .length === 1_048_576,
      );

      // The format bar gives the same stored document as the old one, and
      // sits at the bottom of the canvas, clear of the text.
      mark("format bar");
      await input.fill("Linked words");
      await input.press("Control+a");
      const tools = canvasToolbar(page);
      await tools.waitFor();
      const canvas = await page
        .locator("iframe.editor-canvas-frame")
        .boundingBox();
      const bar = await tools.boundingBox();
      assert.ok(
        canvas.y + canvas.height - (bar.y + bar.height) < 48,
        `format bar ends ${canvas.y + canvas.height - (bar.y + bar.height)}px above the canvas bottom`,
      );
      await tools
        .getByRole("button", { name: "Subheading", exact: true })
        .click();
      await input.locator("h4", { hasText: "Linked words" }).waitFor();
      assert.equal(
        await tools
          .getByRole("button", { name: "Subheading", exact: true })
          .getAttribute("aria-pressed"),
        "true",
      );
      await input.press("Control+a");
      await input.press("Control+k");
      const destination = frame.getByLabel("Link destination", { exact: true });
      await destination.fill("javascript:alert(1)");
      await frame
        .getByRole("button", { name: "Apply link", exact: true })
        .click();
      assert.equal(await destination.getAttribute("aria-invalid"), "true");
      await destination.fill("mailto:owner@example.com");
      await destination.press("Enter");
      await input.locator('a[href="mailto:owner@example.com"]').waitFor();
      await destination.waitFor({ state: "hidden" });
      await input.press("Control+a");
      await tools.getByRole("button", { name: "Link", exact: true }).click();
      await frame
        .getByRole("button", { name: "Remove link", exact: true })
        .click();
      await input.locator("a").waitFor({ state: "detached" });
      await input.press("Control+a");
      await tools
        .getByRole("button", { name: "Paragraph", exact: true })
        .click();
      await input.press("Control+b");
      await input.locator("p strong", { hasText: "Linked words" }).waitFor();
      await input.press("Control+b");
      await tools
        .getByRole("button", { name: "Bulleted list", exact: true })
        .click();
      await input.locator("ul li").waitFor();
      await tools
        .getByRole("button", { name: "Bulleted list", exact: true })
        .click();
      await tools
        .getByRole("button", { name: "Numbered list", exact: true })
        .click();
      await input.locator("ol li").waitFor();
      await flush(page);
      assert.deepEqual(await workingBody(page, id), {
        type: "doc",
        content: [
          {
            type: "orderedList",
            attrs: { start: 1 },
            content: [
              {
                type: "listItem",
                content: [
                  {
                    type: "paragraph",
                    content: [{ type: "text", text: "Linked words" }],
                  },
                ],
              },
            ],
          },
        ],
      });
      assert.equal(
        await page.evaluate(() => window.richTextExecuted),
        undefined,
      );

      // On a phone the bar stays docked at the bottom of the canvas.
      mark("phone");
      await resize(page, { width: 390, height: 844 });
      input = await canvasBody(page, { section: id });
      await input.press("End");
      await tools.waitFor();
      await page.screenshot({
        path: join(evidence, "text-controls-mobile.png"),
        fullPage: true,
      });
      await resize(page, { width: 1500, height: 1000 });

      // A second section's body is its own.
      mark("second section");
      await addSection(page, "Text section");
      await emptyCanvasField(page, "Section title").fill("Second note");
      const [, second] = await outlineOrder(page);
      await (await canvasBody(page, { section: second })).fill(
        "An independent body",
      );
      await page.waitForFunction(
        (second) =>
          JSON.stringify(
            window.editorFixture.recovery.store
              .getState()
              .controller.store.getState()
              .working.components.find((item) => item.id === second)?.data.body,
          ).includes("An independent body"),
        second,
      );
      await (await outline(page))
        .getByRole("button", { name: "Second note", exact: true })
        .press("Alt+ArrowUp");
      await openSection(page, "My approach");
      assert.match(
        await (await canvasBody(page, { section: id })).innerText(),
        /Linked words/,
      );
      await (await outline(page))
        .getByRole("button", { name: "My approach", exact: true })
        .press("Delete");
      await page
        .getByRole("dialog")
        .getByRole("button", { name: "Remove section", exact: true })
        .click();
      await flush(page);
      const final = JSON.parse(
        (
          await sql("SELECT draft FROM portfolio WHERE user_id='draft-alice'")
        )[0].draft,
      );
      assert.equal(final.components.length, 1);
      assert.equal(final.components[0].data.title, "Second note");
      assert.equal(
        final.components[0].data.body.content[0].content[0].text,
        "An independent body",
      );
    },
  );
}
