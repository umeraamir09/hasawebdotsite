import assert from "node:assert/strict";
import { addSection, openSection, openSettings } from "./shell.mjs";

// `/editor/settings`: account-level settings outside the draft. The avatar
// menu leads there without losing an edit made just before leaving, its
// Contact inbox is the contact panel's recipient, and Back to editor returns
// to the same draft.
export async function checkSettingsJourney({
  getPage,
  boot,
  sql,
  run,
  email,
  browserOrigin,
  context,
}) {
  await run(
    "Settings shows the recipient and sends a test message; the editor keeps the last edit",
    async () => {
      let portfolio = null;
      await sql("DELETE FROM email_dispatch");
      await sql("DELETE FROM email_reservation");
      email.state.failure = null;
      try {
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
        portfolio = (
          await sql("SELECT id FROM portfolio WHERE user_id='draft-alice'")
        )[0].id;
        const inbox = "alice@draft.example.test";
        await sql(
          "INSERT INTO contact_recipient(portfolio_id,email,verified_at) VALUES(?,?,?) ON CONFLICT(portfolio_id) DO UPDATE SET email=excluded.email,verified_at=excluded.verified_at,pending_token_hash=NULL,token_expires_at=NULL",
          [portfolio, inbox, Date.now()],
        );
        const page = getPage();

        // An edit made just before leaving is not lost.
        const bio = `Edited just before Settings ${Date.now().toString(36)}`;
        await page
          .getByRole("region", { name: "Profile controls", exact: true })
          .getByLabel("Bio", { exact: true })
          .fill(bio);
        await openSettings(page);
        assert.deepEqual(
          await page.getByRole("heading", { level: 2 }).allTextContents(),
          ["Connections", "Contact inbox", "Danger zone"],
        );
        const settingsInbox = page.getByRole("region", {
          name: "Contact inbox",
          exact: true,
        });
        await settingsInbox.getByText(`Messages go to ${inbox}`).waitFor();
        await page
          .getByRole("region", { name: "Connections", exact: true })
          .getByRole("region", { name: "Connected sign-in methods" })
          .waitFor();
        await page
          .getByRole("region", { name: "Danger zone", exact: true })
          .getByRole("button", { name: "Delete account", exact: true })
          .waitFor();

        const before = email.to(inbox).length;
        await settingsInbox
          .getByRole("button", { name: "Send test message", exact: true })
          .click();
        await settingsInbox.getByText("Test message sent.").waitFor();
        assert.equal(email.to(inbox).length, before + 1);

        // Back to editor opens the same draft with the edit.
        await page.getByRole("link", { name: "Back to editor" }).click();
        await page.waitForURL(`${browserOrigin}/editor`);
        await page.waitForFunction(() => window.editorFixture?.ready);
        await openSection(page, "Profile");
        assert.equal(
          await page
            .getByRole("region", { name: "Profile controls", exact: true })
            .getByLabel("Bio", { exact: true })
            .inputValue(),
          bio,
        );
        await page.waitForFunction(
          () =>
            window.editorFixture.recovery.store
              .getState()
              .controller.store.getState().status === "saved",
        );
        const [saved] = await sql(
          "SELECT draft FROM portfolio WHERE user_id='draft-alice'",
        );
        assert.equal(JSON.parse(saved.draft).profile.bio, bio);

        // The contact panel shows the same recipient.
        await addSection(page, "Contact form");
        await page
          .getByRole("region", { name: "Contact form controls", exact: true })
          .getByText(`Messages go to ${inbox}`)
          .waitFor();
      } finally {
        if (portfolio)
          await sql("DELETE FROM contact_outbox WHERE portfolio_id=?", [
            portfolio,
          ]);
        await sql("DELETE FROM email_dispatch");
        await sql("DELETE FROM email_reservation");
      }
    },
  );

  await run(
    "Settings sends an owner in setup to the guide with a link outcome, and a signed-out visitor to sign-in",
    async () => {
      await boot();
      const page = getPage();
      // First editor entry is permanent, so start a new portfolio in setup.
      // The next journey's boot() replaces it.
      await sql("DELETE FROM owner_save_attempt WHERE user_id='draft-alice'");
      await sql("DELETE FROM portfolio WHERE user_id='draft-alice'");
      await page.goto(`${browserOrigin}/empty`);
      await page.evaluate(() =>
        fetch("/api/owner/portfolio", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: "{}",
        }),
      );
      await page.goto(
        `${browserOrigin}/editor/settings?account=not-connected&error=access_denied`,
      );
      await page.waitForURL(
        `${browserOrigin}/auth/entry?account=not-connected&error=access_denied`,
      );

      await page.route(`${browserOrigin}/sign-in**`, (route) =>
        route.fulfill({ contentType: "text/html", body: "<p>Sign in</p>" }),
      );
      await context.addCookies([
        { name: "fixture-session", value: "none", url: browserOrigin },
      ]);
      try {
        await page.goto(`${browserOrigin}/editor/settings`);
        await page.waitForURL(
          `${browserOrigin}/sign-in?reason=session_expired`,
        );
      } finally {
        await page.unroute(`${browserOrigin}/sign-in**`);
        await context.addCookies([
          { name: "fixture-session", value: "alice", url: browserOrigin },
        ]);
      }
    },
  );
}
