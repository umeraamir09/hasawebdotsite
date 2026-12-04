import assert from "node:assert/strict";
import { join } from "node:path";
import { canvasField } from "../support/canvas.mjs";
import {
  closeSheet,
  editSelected,
  openChecklist,
  openPanel,
  openSection,
  resize,
  settleAppearance,
} from "./shell.mjs";

// Roles and the local clock (issue 96): the Profile panel controls on desktop
// and phone widths, the time zone lookup through the jobs Worker, and the
// role line and clock in preview and on a real published page in both color
// schemes.

async function canvasPng(page, color) {
  return Buffer.from(
    await page.evaluate(async (color) => {
      const canvas = document.createElement("canvas");
      canvas.width = 640;
      canvas.height = 640;
      const context = canvas.getContext("2d");
      context.fillStyle = color;
      context.fillRect(0, 0, 640, 640);
      const blob = await new Promise((resolve) =>
        canvas.toBlob(resolve, "image/png"),
      );
      return Array.from(new Uint8Array(await blob.arrayBuffer()));
    }, color),
  );
}

// What a visitor sees of the role line and clock. Runs in the preview frame
// or the published page.
function roleClockState() {
  const line = document.querySelector(".pf-roles");
  const clock = document.querySelector(".pf-clock");
  const typed = line?.querySelector(".pf-role-typed");
  const visible = (element) =>
    Boolean(element) && getComputedStyle(element).display !== "none";
  return {
    roles: [...(line?.querySelectorAll(".pf-role") ?? [])].map(
      (role) => role.textContent,
    ),
    typing: line?.hasAttribute("data-typing") ?? false,
    typedVisible: visible(typed),
    firstRoleVisible: visible(line?.querySelector(".pf-role")),
    roleColor: line ? getComputedStyle(line).color : null,
    clockZone: clock?.dataset.timeZone ?? null,
    clockReady: clock?.hasAttribute("data-ready") ?? false,
    clockVisible: visible(clock),
    clockNamesZone: clock?.hasAttribute("data-zone") ?? false,
    clockColor: clock ? getComputedStyle(clock).color : null,
    clockFont: clock ? getComputedStyle(clock).fontFamily : null,
    // Seconds tick, so compare the shape of the time rather than its value.
    clockShape: (clock?.querySelector(".pf-sr")?.textContent ?? "")
      .replace(/\s/g, " ")
      .replace(/\d/g, "0"),
    clockDigits: (clock?.querySelector(".pf-clock-digits")?.textContent ?? "")
      .length,
  };
}

export async function checkRoleClockJourney({
  getPage,
  boot,
  sql,
  run,
  authority,
  evidence,
  geocoding,
}) {
  const page = () => getPage();
  const profile = () =>
    page().getByRole("region", { name: "Profile controls", exact: true });
  const roles = () => profile().getByRole("group", { name: "Roles" });
  const role = (index) => roles().getByLabel(`Role ${index}`, { exact: true });
  const zone = () => profile().getByLabel("Time zone", { exact: true });
  const clockSwitch = () =>
    profile().getByRole("switch", { name: "Local clock", exact: true });
  const flush = () =>
    page().evaluate(() =>
      window.editorFixture.recovery.store.getState().controller.flushValid(),
    );
  const saved = async () => {
    await flush();
    return JSON.parse(
      (await sql("SELECT draft FROM portfolio WHERE user_id='draft-alice'"))[0]
        .draft,
    ).profile;
  };
  const preview = () =>
    page()
      .frames()
      .find((frame) => frame.url().includes("/private/editor-preview"));

  async function editRoles(width) {
    await resize(page(), width);
    await openSection(page(), "Profile");
    const add = roles().getByRole("button", { name: "Add role", exact: true });
    for (const [index, text] of [
      [1, "Developer"],
      [2, "Web Designer"],
      [3, "Writer"],
    ]) {
      await add.click();
      await role(index).fill(text);
    }
    await roles().getByText("3/5", { exact: true }).waitFor();
    assert.equal(await role(1).getAttribute("maxlength"), "40");
    await role(1).fill("x".repeat(45));
    assert.equal(await role(1).inputValue(), "x".repeat(40));
    await roles().getByText("40/40", { exact: true }).waitFor();
    await role(1).fill("Developer");
    await roles()
      .getByRole("button", { name: "Move role 3 up", exact: true })
      .click();
    await roles()
      .getByRole("button", { name: "Remove role 3", exact: true })
      .click();
    assert.deepEqual((await saved()).roles, ["Developer", "Writer"]);
    await roles()
      .getByRole("button", { name: "Move role 1 down", exact: true })
      .click();
    assert.deepEqual((await saved()).roles, ["Writer", "Developer"]);
    for (let count = 3; count <= 5; count++) await add.click();
    await roles().getByText("5/5", { exact: true }).waitFor();
    assert.equal(await add.isDisabled(), true);
    for (let index = 5; index > 2; index--)
      await roles()
        .getByRole("button", { name: `Remove role ${index}`, exact: true })
        .click();
    assert.deepEqual((await saved()).roles, ["Writer", "Developer"]);
    await preview().waitForFunction(
      () =>
        [...document.querySelectorAll(".pf-roles .pf-role")]
          .map((node) => node.textContent)
          .join("|") === "Writer|Developer",
    );
  }

  await run(
    "roles, time zone and clock controls work on desktop and phone widths",
    async () => {
      await boot();
      const outside = [];
      page().on("request", (request) => {
        if (/open-meteo/.test(request.url())) outside.push(request.url());
      });
      // The fixture draft has roles, a location and a clock. Start from none.
      await openSection(page(), "Profile");
      await canvasField(page(), "Location").fill("");
      await zone().selectOption("");
      const removeFirst = roles().getByRole("button", {
        name: "Remove role 1",
        exact: true,
      });
      while (await removeFirst.count()) await removeFirst.click();
      const start = await saved();
      assert.deepEqual(
        [start.roles, start.timeZone, start.clock],
        [undefined, undefined, undefined],
      );
      assert.ok(!start.location);
      await editRoles({ width: 1500, height: 1000 });
      for (const index of [2, 1])
        await roles()
          .getByRole("button", { name: `Remove role ${index}`, exact: true })
          .click();
      assert.equal("roles" in (await saved()), false);
      await editRoles({ width: 390, height: 844 });

      // The location fills in its zone through the jobs Worker. The clock
      // stays off until the owner turns it on.
      const searches = geocoding.state.searched.length;
      assert.equal(await clockSwitch().isDisabled(), !(await saved()).timeZone);
      // On a phone the location is typed in the canvas, with the sheet closed.
      await closeSheet(page());
      await canvasField(page(), "Location").fill("Lahore, Pakistan");
      await page().waitForFunction(
        () =>
          document.querySelector(".clock-controls select")?.value ===
          "Asia/Karachi",
      );
      assert.deepEqual(geocoding.state.searched.slice(searches), [
        "Lahore, Pakistan",
        "Lahore",
      ]);
      await editSelected(page());
      assert.equal(await clockSwitch().getAttribute("aria-checked"), "false");
      await clockSwitch().click();
      assert.deepEqual(
        { zone: (await saved()).timeZone, clock: (await saved()).clock },
        { zone: "Asia/Karachi", clock: true },
      );
      await preview().waitForFunction(() =>
        document.querySelector(
          '.pf-clock[data-ready][data-time-zone="Asia/Karachi"]',
        ),
      );
      await page().screenshot({
        path: join(evidence, "role-clock-mobile.png"),
        fullPage: true,
      });
      assert.ok(
        await page().evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
      await resize(page(), { width: 1500, height: 1000 });
      await openSection(page(), "Profile");

      // The owner can choose another zone, or none, which turns the clock off.
      await zone().selectOption("Europe/Berlin");
      assert.equal((await saved()).timeZone, "Europe/Berlin");
      await preview().waitForFunction(() =>
        document.querySelector(
          '.pf-clock[data-ready][data-time-zone="Europe/Berlin"]',
        ),
      );
      await zone().selectOption("");
      const cleared = await saved();
      assert.equal(cleared.timeZone, undefined);
      assert.equal(cleared.clock, undefined);
      assert.equal(await clockSwitch().isDisabled(), true);
      await preview().waitForFunction(
        () => !document.querySelector(".pf-clock"),
      );

      // A failed lookup says so and leaves the zone alone.
      geocoding.state.failure = 503;
      try {
        await canvasField(page(), "Location").fill("Tokyo");
        await profile()
          .getByRole("alert")
          .getByText("The time zone lookup is unavailable. Choose a time zone.")
          .waitFor();
        assert.equal((await saved()).timeZone, undefined);
      } finally {
        geocoding.state.failure = null;
      }
      await canvasField(page(), "Location").fill("Berlin");
      await page().waitForFunction(
        () =>
          document.querySelector(".clock-controls select")?.value ===
          "Europe/Berlin",
      );
      assert.deepEqual(outside, []);
    },
  );

  await run(
    "the role line and clock match in preview and on the published page in both color schemes",
    async () => {
      await boot();
      const draft = await page().evaluate(() =>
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
        name: "Clock owner",
        bio: "I keep time.",
        roles: ["Developer", "Web Designer"],
        timeZone: "Asia/Karachi",
        clock: true,
        faceReveal: { enabled: false },
      };
      await boot(draft);
      const tab = page();
      for (const [purpose, color] of [
        ["avatar", "#6b8f2a"],
        ["banner", "#222222"],
      ]) {
        await tab
          .getByLabel(new RegExp(`^(Upload|Replace) ${purpose}$`))
          .setInputFiles({
            name: `${purpose}.png`,
            mimeType: "image/png",
            buffer: await canvasPng(tab, color),
          });
        await tab.getByRole("dialog", { name: `Adjust ${purpose}` }).waitFor();
        await tab
          .getByRole("button", { name: "Apply crop", exact: true })
          .click();
        await tab
          .getByRole("region", {
            name: `${purpose === "avatar" ? "Avatar" : "Banner"} image`,
            exact: true,
          })
          .getByText("Upload complete. Your draft image is ready.")
          .waitFor();
      }
      await openPanel(tab, "Share");
      await tab.getByLabel("Address name").fill("clock-site");
      await tab
        .getByRole("button", { name: "Save address", exact: true })
        .click();
      await tab
        .getByText("Reserved for your portfolio. Your site is still private.", {
          exact: true,
        })
        .waitFor();
      await openPanel(tab, "Build");
      const site = "https://clock-site.hasaweb.site";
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
      await flush();
      await (await openChecklist(tab))
        .getByRole("button", { name: /^(Publish|Publish changes|Try again)$/ })
        .click();
      await (await openChecklist(tab))
        .getByText("You're live", { exact: true })
        .waitFor({ timeout: 120000 });
      const html = await (await publicRead(`${site}/`)).text();
      assert.ok(html.includes('data-time-zone="Asia/Karachi"'));
      assert.ok(html.includes('class="pf-role-typed"'));

      for (const colorScheme of ["light", "dark"]) {
        await tab.emulateMedia({ colorScheme, reducedMotion: "no-preference" });
        // The preview applies the scheme from a media change event, so wait
        // until it matches and its clock color has stopped changing.
        await preview().waitForFunction(async (dark) => {
          const clock = document.querySelector(".pf-clock[data-ready]");
          if (
            !clock ||
            matchMedia("(prefers-color-scheme: dark)").matches !== dark
          )
            return false;
          const before = getComputedStyle(clock).color;
          await new Promise((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(resolve)),
          );
          return getComputedStyle(clock).color === before;
        }, colorScheme === "dark");
        await settleAppearance(preview());
        const inPreview = await preview().evaluate(roleClockState);
        assert.deepEqual(inPreview.roles, ["Developer", "Web Designer"]);
        assert.equal(inPreview.typing, true);
        assert.equal(inPreview.clockVisible, true);
        assert.equal(inPreview.clockNamesZone, true);
        assert.match(inPreview.clockShape, /^0?0:00 [AP]M [A-Z0-9+-]+$/);

        const requested = [];
        const visitor = await tab
          .context()
          .browser()
          .newContext({
            viewport: { width: 1280, height: 900 },
            colorScheme,
          });
        try {
          visitor.on("request", (request) => requested.push(request.url()));
          await visitor.route(
            /^https:\/\/[^/]+\.hasaweb\.site\//,
            async (route) => {
              const response = await publicRead(
                route.request().url(),
                route.request().method(),
              );
              const headers = Object.fromEntries(response.headers);
              delete headers["content-encoding"];
              delete headers["content-length"];
              await route.fulfill({
                status: response.status,
                headers,
                body: Buffer.from(await response.arrayBuffer()),
              });
            },
          );
          const published = await visitor.newPage();
          const errors = [];
          published.on("pageerror", (error) => errors.push(error.message));
          await published.goto(`${site}/`);
          await published.waitForFunction(
            () => document.querySelector(".pf-clock[data-ready]") !== null,
          );
          const live = await published.evaluate(roleClockState);
          assert.deepEqual(
            { ...live, clockDigits: 0 },
            { ...inPreview, clockDigits: 0 },
            `published page matches preview in ${colorScheme}`,
          );
          await published.locator(".pf-profile").screenshot({
            path: join(evidence, `role-clock-published-${colorScheme}.png`),
          });
          // The page asks nothing outside the portfolio and asset hosts.
          assert.deepEqual(
            requested.filter(
              (url) => !/^https:\/\/[^/]+\.hasaweb\.site\//.test(url),
            ),
            [],
          );

          // Reduced motion: the first role still, and the clock swaps digits.
          await published.emulateMedia({ reducedMotion: "reduce" });
          await published.waitForFunction(
            () => !document.querySelector(".pf-roles[data-typing]"),
          );
          const still = await published.evaluate(roleClockState);
          assert.equal(still.firstRoleVisible, true);
          assert.equal(still.typedVisible, false);
          assert.deepEqual(errors, []);
        } finally {
          await visitor.close();
        }
      }
      await tab.emulateMedia({ colorScheme: null, reducedMotion: null });

      // One role stays still in preview.
      await openSection(tab, "Profile");
      await roles()
        .getByRole("button", { name: "Remove role 2", exact: true })
        .click();
      await preview().waitForFunction(
        () =>
          document.querySelectorAll(".pf-roles .pf-role").length === 1 &&
          !document.querySelector(".pf-roles[data-typing]"),
      );
    },
  );
}
