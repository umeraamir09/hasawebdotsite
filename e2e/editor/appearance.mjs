import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { join } from "node:path";
import {
  FIRST_PAINT_SAMPLER,
  paintedFrames,
  resolvedMode,
  rgb,
} from "../support/first-paint.mjs";
import {
  addSection,
  openChecklist,
  openPanel,
  openSection,
  settleAppearance,
} from "./shell.mjs";

const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
const PDF = Buffer.from(
  "%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj 2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj 3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]>>endobj\n% appearance\ntrailer<</Root 1 0 R>>\n%%EOF\n",
);
const PAGES = ["/", "/projects/theme-demo", "/resume"];

// Saved preset appearance from the editor controls through Publish to every
// real public page type served by the site Worker.
export async function checkAppearanceJourney({
  getPage,
  boot,
  sql,
  run,
  authority,
  evidence,
  root,
}) {
  await run(
    "saved preset, font and initial mode apply in preview and on every published page type without a wrong first paint",
    async () => {
      const catalog = JSON.parse(
        await readFile(join(root, "packages/theme/catalog.json"), "utf8"),
      );
      const theme = (id) => catalog.themes.find((entry) => entry.id === id);
      const font = (id) => catalog.fonts.find((entry) => entry.id === id);
      await boot();
      const draft = await getPage().evaluate(() =>
        structuredClone(
          window.editorFixture.recovery.store
            .getState()
            .controller.store.getState().working,
        ),
      );
      Object.assign(draft, {
        components: [],
        samples: {},
        seo: {},
        links: [
          {
            id: "website",
            kind: "website",
            label: "My website",
            value: "https://example.com",
            showInProfile: true,
          },
        ],
        appearance: { themeId: "leaf", fontId: "dm-sans", colorMode: "system" },
      });
      draft.profile = {
        name: "Appearance owner",
        bio: "I pick a theme for every page.",
        faceReveal: { enabled: false },
      };
      await boot(draft);
      const page = getPage();
      const checklist = () => openChecklist(page);
      const image = Buffer.from(
        await page.evaluate(async () => {
          const canvas = document.createElement("canvas");
          canvas.width = 640;
          canvas.height = 360;
          canvas.getContext("2d").fillRect(0, 0, 640, 360);
          const blob = await new Promise((resolve) =>
            canvas.toBlob(resolve, "image/png"),
          );
          return Array.from(new Uint8Array(await blob.arrayBuffer()));
        }),
      );
      for (const purpose of ["avatar", "banner"]) {
        await page
          .getByLabel(new RegExp(`^(Upload|Replace) ${purpose}$`))
          .setInputFiles({
            name: "owner.png",
            mimeType: "image/png",
            buffer: image,
          });
        await page.getByRole("dialog", { name: `Adjust ${purpose}` }).waitFor();
        await page
          .getByRole("button", { name: "Apply crop", exact: true })
          .click();
        await page
          .getByRole("region", {
            name: `${purpose === "avatar" ? "Avatar" : "Banner"} image`,
            exact: true,
          })
          .getByText("Upload complete. Your draft image is ready.")
          .waitFor();
      }
      await openPanel(page, "Share");
      await page.getByLabel("Address name").fill("appearance-site");
      await page
        .getByRole("button", { name: "Save address", exact: true })
        .click();
      await page
        .getByText("Reserved for your portfolio. Your site is still private.", {
          exact: true,
        })
        .waitFor();
      await openPanel(page, "Build");
      const portfolioId = (
        await sql("SELECT id FROM portfolio WHERE user_id='draft-alice'")
      )[0].id;
      const saved = async () =>
        JSON.parse(
          (
            await sql("SELECT draft FROM portfolio WHERE id=?", [portfolioId])
          )[0].draft,
        );
      const flush = () =>
        page.evaluate(() =>
          window.editorFixture.recovery.store
            .getState()
            .controller.flushValid(),
        );
      async function publish() {
        await flush();
        await (await checklist())
          .getByRole("button", {
            name: /^(Publish|Publish changes|Try again)$/,
          })
          .click();
        await (await checklist())
          .getByText("You're live", { exact: true })
          .waitFor({ timeout: 120000 });
      }

      // One project with a case study and the profile's resume give all
      // three public page types.
      await addSection(page, "Projects");
      await page
        .getByRole("button", { name: "Add project", exact: true })
        .click();
      const project = page.locator("[data-project-id]").first();
      await project
        .getByLabel("Project title", { exact: true })
        .fill("Theme demo");
      await project
        .getByLabel("Summary", { exact: true })
        .fill("A project shown in every theme.");
      await project
        .getByRole("button", { name: "Add case study", exact: true })
        .click();
      await project
        .getByRole("textbox", { name: "Case study body", exact: true })
        .focus();
      await page.keyboard.type("The same words in every theme.");
      await openSection(page, "Profile");
      const resume = page.getByRole("region", {
        name: "Resume PDF",
        exact: true,
      });
      await resume.getByLabel("Upload resume PDF").setInputFiles({
        name: "resume.pdf",
        mimeType: "application/pdf",
        buffer: PDF,
      });
      await resume
        .getByText("Upload complete. Your draft resume is ready.")
        .waitFor({ timeout: 60000 });

      // Owner controls: exactly six presets and Custom, three fonts and
      // three modes.
      const panel = await openPanel(page, "Style");
      const group = (name) => panel.getByRole("group", { name, exact: true });
      const modes = panel.getByRole("radiogroup", { name: "Mode" });
      assert.deepEqual(
        await group("Theme")
          .getByRole("radio")
          .evaluateAll((inputs) => inputs.map((input) => input.value)),
        ["leaf", "violet", "clay", "matcha", "strawberry", "coffee", "custom"],
      );
      assert.deepEqual(
        await group("Font")
          .getByRole("radio")
          .evaluateAll((inputs) => inputs.map((input) => input.value)),
        ["dm-sans", "manrope", "lora"],
      );
      assert.equal(await modes.getByRole("radio").count(), 3);
      assert.equal(
        await group("Theme").getByRole("radio", { name: "Leaf" }).isChecked(),
        true,
      );
      const preview = () =>
        page
          .frames()
          .find((frame) => frame.url().includes("/private/editor-preview"));
      const previewStyle = async () => {
        await settleAppearance(preview());
        return preview().evaluate(() => {
          const root = document.documentElement;
          const style = getComputedStyle(root);
          return {
            theme: root.dataset.theme,
            font: root.dataset.font,
            initial: root.dataset.initialMode,
            mode: root.dataset.colorMode,
            background: style.backgroundColor,
            fontFamily: style.fontFamily,
          };
        });
      };
      async function choose(themeId, fontId, mode) {
        await group("Theme")
          .getByRole("radio", { name: theme(themeId).name })
          .check();
        await group("Font")
          .getByRole("radio", { name: font(fontId).name })
          .check();
        await modes
          .getByRole("radio", { name: new RegExp(`^${mode}`, "i") })
          .click();
        await preview().waitForFunction(
          ({ themeId, fontId, mode }) =>
            document.documentElement.dataset.theme === themeId &&
            document.documentElement.dataset.font === fontId &&
            document.documentElement.dataset.initialMode === mode,
          { themeId, fontId, mode },
        );
      }
      // Theme and font are native radio groups, so keyboard selection works,
      // and axe finds no WCAG 2.2 AA violations in the panel.
      await group("Font").getByRole("radio", { name: "DM Sans" }).focus();
      await page.keyboard.press("ArrowDown");
      assert.equal(
        await group("Font").getByRole("radio", { name: "Manrope" }).isChecked(),
        true,
      );
      await preview().waitForFunction(
        () => document.documentElement.dataset.font === "manrope",
      );
      await page.evaluate(
        await readFile(
          createRequire(import.meta.url).resolve("axe-core/axe.min.js"),
          "utf8",
        ),
      );
      assert.deepEqual(
        await page.evaluate(async () =>
          (
            await window.axe.run(
              { include: [[".style-panel"]] },
              {
                runOnly: {
                  type: "tag",
                  values: ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"],
                },
              },
            )
          ).violations.map(({ id, nodes }) => ({
            id,
            nodes: nodes.map((node) => node.target),
          })),
        ),
        [],
      );
      await choose("strawberry", "lora", "dark");
      const previewed = await previewStyle();
      assert.equal(previewed.mode, "dark");
      assert.equal(previewed.background, rgb(theme("strawberry").dark.page));
      assert.match(previewed.fontFamily, /^"?Lora"?, /);
      await preview().evaluate(() => document.fonts.ready);
      assert.ok(
        await preview().evaluate(() =>
          [...document.fonts].some(
            (face) =>
              face.family.replaceAll('"', "") === "Lora" &&
              face.status === "loaded",
          ),
        ),
        "preview loads the self-hosted Lora face",
      );
      await flush();
      assert.deepEqual((await saved()).appearance, {
        themeId: "strawberry",
        fontId: "lora",
        colorMode: "dark",
      });
      await page.getByRole("button", { name: "Build", exact: true }).click();
      await publish();

      const site = "https://appearance-site.hasaweb.site";
      const publicRead = (url, method = "GET") =>
        authority(
          "/__fixture/public",
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ url, method }),
          },
          "none",
        );
      const strict = (csp) => {
        assert.match(csp, /default-src 'none'; script-src 'self' [^;]+;/);
        assert.doesNotMatch(csp, /unsafe-|sha256-|nonce-/);
      };
      const documents = {};
      for (const path of PAGES) {
        const response = await publicRead(`${site}${path}`);
        assert.equal(response.status, 200, path);
        strict(response.headers.get("Content-Security-Policy"));
        const html = await response.text();
        documents[path] = html;
        assert.match(
          html,
          /^<!doctype html><html lang="en" data-theme="strawberry" data-font="lora" data-initial-mode="dark"><head>/,
          path,
        );
        const scripts = [...html.matchAll(/<script\b[^>]*>/g)].map((m) => m[0]);
        // /resume also loads the sheet painter after the page.
        assert.equal(scripts.length, path === "/resume" ? 2 : 1, path);
        assert.match(
          scripts[0],
          /^<script src="\/platform\/[a-f0-9]{64}\.js">$/,
        );
        if (path === "/resume") {
          assert.match(
            scripts[1],
            /^<script src="\/platform\/[a-f0-9]{64}\.js">$/,
          );
          assert.ok(
            html.endsWith(`${scripts[1]}</script></body></html>`),
            path,
          );
        }
        assert.ok(
          html.indexOf("<script") < html.indexOf("</head>"),
          "blocking script in head",
        );
      }

      // A visitor with a light system setting, a held platform script and the
      // first-paint sampler on every navigation.
      const visitor = await page.context().browser().newContext({
        colorScheme: "light",
      });
      const fonts = [];
      try {
        await visitor.addInitScript(FIRST_PAINT_SAMPLER);
        await visitor.route(
          /^https:\/\/[^/]+\.hasaweb\.site\//,
          async (route) => {
            const url = route.request().url();
            const response = await publicRead(url, route.request().method());
            if (url.endsWith(".js"))
              await new Promise((resolve) => setTimeout(resolve, 300));
            const headers = Object.fromEntries(response.headers);
            delete headers["content-encoding"];
            delete headers["content-length"];
            const body = Buffer.from(await response.arrayBuffer());
            if (url.endsWith(".ttf"))
              fonts.push({ url, status: response.status, sha256: sha(body) });
            await route.fulfill({ status: response.status, headers, body });
          },
        );
        const tab = await visitor.newPage();
        const errors = [];
        tab.on("pageerror", (error) => errors.push(error.message));
        async function expectPainted(path, themeId, mode, family) {
          await tab.waitForURL(`${site}${path}`);
          const frames = await paintedFrames(tab);
          const expected = rgb(theme(themeId)[mode].page);
          assert.deepEqual(
            frames.filter(
              (frame) =>
                frame.background !== expected ||
                !new RegExp(`^"?${family}"?, `).test(frame.fontFamily),
            ),
            [],
            `${path} paints ${themeId} ${mode} ${family} from the first frame`,
          );
          assert.equal(
            await tab.evaluate(
              () => document.documentElement.dataset.colorMode,
            ),
            mode,
          );
          assert.equal(
            await tab.locator("[data-theme-toggle]").getAttribute("aria-label"),
            mode === "dark" ? "Light mode" : "Dark mode",
          );
          return frames.length;
        }
        const toggle = () => tab.locator("[data-theme-toggle]").click();
        const navigation = [];
        await tab.goto(`${site}/`);
        navigation.push(await expectPainted("/", "strawberry", "dark", "Lora"));
        // Switch on the portfolio, then follow real links between page types.
        await toggle();
        await tab
          .getByRole("link", { name: "Case Study for Theme demo" })
          .click();
        navigation.push(
          await expectPainted(PAGES[1], "strawberry", "light", "Lora"),
        );
        await toggle();
        await tab.getByRole("link", { name: "Back to portfolio" }).click();
        navigation.push(await expectPainted("/", "strawberry", "dark", "Lora"));
        await tab
          .locator("#portfolio-content")
          .getByRole("link", { name: "Resume", exact: true })
          .click();
        navigation.push(
          await expectPainted("/resume", "strawberry", "dark", "Lora"),
        );
        await toggle();
        await tab.getByRole("link", { name: "Back to portfolio" }).click();
        navigation.push(
          await expectPainted("/", "strawberry", "light", "Lora"),
        );
        await tab.reload();
        navigation.push(
          await expectPainted("/", "strawberry", "light", "Lora"),
        );
        await tab.screenshot({
          path: join(evidence, "appearance-strawberry-light.png"),
        });
        assert.deepEqual(errors, []);
        const lora = font("lora");
        assert.ok(fonts.length > 0);
        for (const entry of fonts) {
          assert.equal(entry.status, 200);
          assert.equal(entry.sha256, lora.sha256, "published Lora bytes");
          assert.match(entry.url, /lora-variable\.ttf$/);
        }

        // Change to System with another preset and font; the next Publish
        // applies it to every page and leaves content and order unchanged.
        await openPanel(page, "Style");
        await choose("coffee", "manrope", "system");
        await page.getByRole("button", { name: "Build", exact: true }).click();
        await publish();
        // Owner asset URLs name their publication candidate; everything else
        // in the body must be byte-identical across the two appearances.
        const body = (html) =>
          html
            .slice(html.indexOf("<body>"), html.lastIndexOf("</body>"))
            .replace(/\/candidate\/[^/]+\//g, "/candidate/*/");
        for (const path of PAGES) {
          const html = await (await publicRead(`${site}${path}`)).text();
          assert.match(
            html,
            /<html lang="en" data-theme="coffee" data-font="manrope" data-initial-mode="system">/,
          );
          assert.equal(body(html), body(documents[path]), `${path} content`);
        }
        const systemCases = [];
        for (const system of ["dark", "light"]) {
          await tab.emulateMedia({ colorScheme: system });
          await tab.evaluate(() => localStorage.clear());
          for (const path of PAGES) {
            await tab.goto(`${site}${path}`);
            const mode = resolvedMode({ initial: "system", system });
            systemCases.push({
              path,
              system,
              frames: await expectPainted(path, "coffee", mode, "Manrope"),
            });
            await toggle();
            assert.equal(
              await tab.evaluate(
                () => document.documentElement.dataset.colorMode,
              ),
              mode === "dark" ? "light" : "dark",
              `${path} switch`,
            );
            await tab.evaluate(() => localStorage.clear());
          }
        }
        // A custom color is the page of its own mode: #285acb is dark, so
        // choosing it also selects Dark. The preview applies the generated
        // pair at once, and Publish retains the same values as a stylesheet
        // that every page links, so visitors see them from the first frame.
        await openPanel(page, "Style");
        await group("Theme").getByRole("radio", { name: "Custom" }).check();
        await panel.getByRole("button", { name: "Pick a color" }).click();
        const hex = panel.getByLabel("Hex color", { exact: true });
        assert.equal(
          await hex.inputValue(),
          theme("coffee").light.accent.toUpperCase(),
        );
        // One drag on the area saves the color under the pointer on release.
        const area = panel.getByRole("slider", { name: "Color", exact: true });
        await area.scrollIntoViewIfNeeded();
        const box = await area.boundingBox();
        await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
        await page.mouse.down();
        await page.mouse.move(
          box.x + box.width * 0.8,
          box.y + box.height * 0.2,
          { steps: 5 },
        );
        await page.mouse.up();
        const dragged = (await hex.inputValue()).toLowerCase();
        assert.match(dragged, /^#[0-9a-f]{6}$/);
        assert.notEqual(dragged, theme("coffee").light.accent.toLowerCase());
        await preview().waitForFunction(
          (seed) => document.documentElement.dataset.customColor === seed,
          dragged,
        );
        await flush();
        assert.equal((await saved()).appearance.customColor, dragged);
        await hex.fill("#285ACB");
        await hex.press("Escape");
        await preview().waitForFunction(
          () => document.documentElement.dataset.customColor === "#285acb",
        );
        await settleAppearance(preview());
        const customPreview = await preview().evaluate(() => {
          const root = document.documentElement;
          const properties = Object.fromEntries(
            [...root.style]
              .filter((name) => name.startsWith("--pf-custom-"))
              .map((name) => [name, root.style.getPropertyValue(name)]),
          );
          const painted = {};
          for (const mode of ["light", "dark"]) {
            root.dataset.colorMode = mode;
            painted[mode] = getComputedStyle(root).backgroundColor;
          }
          delete root.dataset.colorMode;
          return { properties, painted };
        });
        assert.equal(Object.keys(customPreview.properties).length, 28);
        assert.equal(
          customPreview.painted.light,
          rgb(customPreview.properties["--pf-custom-light-page"]),
        );
        assert.equal(
          customPreview.painted.dark,
          rgb(customPreview.properties["--pf-custom-dark-page"]),
        );
        assert.notEqual(
          customPreview.painted.light,
          rgb(theme("coffee").light.page),
        );
        assert.equal(customPreview.painted.dark, rgb("#285acb"));
        await flush();
        assert.deepEqual((await saved()).appearance, {
          themeId: "coffee",
          fontId: "manrope",
          colorMode: "dark",
          customColor: "#285acb",
        });
        await publish();
        const palettes = new Set();
        for (const path of PAGES) {
          const response = await publicRead(`${site}${path}`);
          strict(response.headers.get("Content-Security-Policy"));
          const html = await response.text();
          assert.match(
            html,
            /^<!doctype html><html lang="en" data-theme="coffee" data-font="manrope" data-initial-mode="dark" data-custom-color="#285acb"><head>/,
          );
          assert.doesNotMatch(html, /\bstyle=|<style/);
          const links = [
            ...html.matchAll(/<link rel="stylesheet" href="([^"]+)">/g),
          ].map((match) => match[1]);
          assert.equal(links.length, 2, path);
          assert.match(links[1], /^\/platform\/[a-f0-9]{16}-palette\.css$/);
          palettes.add(links[1]);
        }
        assert.equal(palettes.size, 1);
        const sheet = await publicRead(`${site}${[...palettes][0]}`);
        assert.equal(sheet.status, 200);
        assert.equal(
          sheet.headers.get("content-type"),
          "text/css; charset=utf-8",
        );
        assert.equal(
          await sheet.text(),
          `:root{${Object.entries(customPreview.properties)
            .map(([name, value]) => `${name}:${value};`)
            .join("")}}\n`,
        );
        for (const system of ["light", "dark"]) {
          await tab.emulateMedia({ colorScheme: system });
          await tab.evaluate(() => localStorage.clear());
          await tab.goto(`${site}/`);
          await tab.waitForURL(`${site}/`);
          const frames = await paintedFrames(tab);
          assert.deepEqual(
            frames.filter(
              (frame) => frame.background !== customPreview.painted.dark,
            ),
            [],
            `custom on a ${system} system paints the chosen color from the first frame`,
          );
        }
        await tab.screenshot({
          path: join(evidence, "appearance-custom-dark.png"),
        });
        // With the visitor toggle off, the button hides, System is
        // unavailable and a visitor's stored choice no longer applies.
        await openPanel(page, "Style");
        await panel
          .getByRole("switch", { name: "Visitors can switch" })
          .click();
        await preview().waitForFunction(
          () => document.documentElement.dataset.modeToggle === "off",
        );
        assert.equal(
          await preview().locator("[data-theme-toggle]").isVisible(),
          false,
        );
        assert.equal(
          await panel
            .getByRole("radiogroup", { name: "Mode" })
            .getByRole("radio", { name: "System" })
            .isDisabled(),
          true,
        );
        await flush();
        assert.deepEqual((await saved()).appearance, {
          themeId: "coffee",
          fontId: "manrope",
          colorMode: "dark",
          customColor: "#285acb",
          modeToggle: false,
        });
        await publish();
        const locked = await (await publicRead(`${site}/`)).text();
        assert.match(
          locked,
          /^<!doctype html><html lang="en" data-theme="coffee" data-font="manrope" data-initial-mode="dark" data-custom-color="#285acb" data-mode-toggle="off"><head>/,
        );
        await tab.emulateMedia({ colorScheme: "light" });
        await tab.evaluate(() =>
          localStorage.setItem("hasaweb-color-mode", "light"),
        );
        await tab.goto(`${site}/`);
        await tab.waitForURL(`${site}/`);
        assert.deepEqual(
          (await paintedFrames(tab)).filter(
            (frame) => frame.background !== customPreview.painted.dark,
          ),
          [],
          "a fixed mode ignores the stored visitor choice",
        );
        assert.equal(
          await tab.locator("[data-theme-toggle]").isVisible(),
          false,
        );
        await tab.evaluate(() => localStorage.clear());
        // The graph switch paints the levels from the custom color's accent
        // in the preview at once, and on the public page after Publish.
        const heat = async (target) => {
          await settleAppearance(target);
          return target.evaluate(() => {
            const probe = document.createElement("span");
            document.body.append(probe);
            const colors = [1, 2, 3, 4].map((level) => {
              probe.style.background = `var(--pf-heat-${level})`;
              return getComputedStyle(probe).backgroundColor;
            });
            probe.remove();
            return colors;
          });
        };
        const themedHeat = [1, 2, 3, 4].map((level) =>
          rgb(customPreview.properties[`--pf-custom-dark-heat-${level}`]),
        );
        assert.notDeepEqual(await heat(tab), themedHeat, "green before");
        await openPanel(page, "Style");
        await panel
          .getByRole("switch", { name: "Color the graph with the theme" })
          .click();
        await preview().waitForFunction(
          () => document.documentElement.dataset.graphTheme === "on",
        );
        assert.deepEqual(await heat(preview()), themedHeat);
        await flush();
        assert.deepEqual((await saved()).appearance, {
          themeId: "coffee",
          fontId: "manrope",
          colorMode: "dark",
          customColor: "#285acb",
          modeToggle: false,
          graphTheme: true,
        });
        await tab.goto(`${site}/`);
        assert.notDeepEqual(
          await heat(tab),
          themedHeat,
          "the public page stays green until Publish",
        );
        await publish();
        assert.match(
          await (await publicRead(`${site}/`)).text(),
          /^<!doctype html><html lang="en" data-theme="coffee" data-font="manrope" data-initial-mode="dark" data-custom-color="#285acb" data-mode-toggle="off" data-graph-theme="on"><head>/,
        );
        await tab.goto(`${site}/`);
        await tab.waitForURL(`${site}/`);
        assert.deepEqual(await heat(tab), themedHeat);
        // Reset restores the preset palette in the preview at once.
        await openPanel(page, "Style");
        await panel.getByRole("button", { name: "Pick a color" }).click();
        await panel
          .getByRole("button", { name: "Reset to Coffee", exact: true })
          .click();
        await preview().waitForFunction(
          () => !document.documentElement.hasAttribute("data-custom-color"),
        );
        assert.equal(
          await group("Theme")
            .getByRole("radio", { name: "Coffee" })
            .isChecked(),
          true,
        );
        await flush();
        assert.equal((await saved()).appearance.customColor, undefined);
        assert.deepEqual(errors, []);
        const manrope = fonts.filter((entry) =>
          entry.url.endsWith("manrope-variable.ttf"),
        );
        assert.ok(manrope.length > 0);
        for (const entry of manrope)
          assert.equal(entry.sha256, font("manrope").sha256);
        await writeFile(
          join(evidence, "appearance-results.json"),
          `${JSON.stringify({ navigation, systemCases, fonts }, null, 2)}\n`,
        );
      } finally {
        await visitor.close();
      }
    },
  );
}
