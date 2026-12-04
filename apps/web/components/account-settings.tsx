"use client";

import { useEffect, useState } from "react";
import { z } from "zod";
import { watchAccountDeletion } from "../lib/account-deletion";
import {
  clearLinkReturn,
  GRAPH_LINK,
  linkReturnNotice,
} from "../lib/sign-in-methods";
import { AccountDeleted, AccountDeletionDialog } from "./account-deletion";
import { ContactControls } from "./contact-controls";
import { SignInMethods } from "./sign-in-methods";
import { Button, Glyph } from "./workbench";
import "./account-menu.css";
import "./account-settings.css";
import "./section-editors.css";

type Owner = { ownerId: string; portfolioId: string };

// `/editor/settings`: what belongs to the account rather than the draft.
// It opens no draft or local recovery, only the owner scope.
export function AccountSettings({ owner }: { owner: Owner }) {
  const { ownerId, portfolioId } = owner;
  const [deleted, setDeleted] = useState<"here" | "elsewhere" | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [held, setHeld] = useState<string | null>(null);
  // Connecting a sign-in method returns here with `?account=…`. The graph
  // section's links return to the editor instead.
  const [linkNotice] = useState(() =>
    typeof location === "undefined" ||
    new URLSearchParams(location.search).get(GRAPH_LINK.param) ===
      GRAPH_LINK.value
      ? null
      : linkReturnNotice(location.search),
  );
  useEffect(() => {
    if (linkNotice) clearLinkReturn();
  }, [linkNotice]);
  useEffect(
    () =>
      watchAccountDeletion(ownerId, () =>
        setDeleted((current) => current ?? "elsewhere"),
      ),
    [ownerId],
  );
  useEffect(() => {
    const request = new AbortController();
    readHeldAddress({ ownerId, portfolioId }, request.signal).then(
      (value) => setHeld(value),
      () => {
        // Without it the confirmation leaves out the reserved address line.
      },
    );
    return () => request.abort();
  }, [ownerId, portfolioId]);

  if (deleted) return <AccountDeleted elsewhere={deleted === "elsewhere"} />;
  return (
    <main className="workbench account-settings" data-wb-look="pixel">
      <header className="account-settings-header">
        <a className="wb-button" data-kind="ghost" data-size="m" href="/editor">
          <Glyph name="chevron-left" size={16} />
          Back to editor
        </a>
        <h1>Settings</h1>
      </header>
      <div className="account-settings-body">
        <section
          className="account-settings-card"
          aria-labelledby="settings-connections"
        >
          <h2 id="settings-connections">Connections</h2>
          <SignInMethods
            ownerId={ownerId}
            disabled={false}
            initialNotice={linkNotice}
          />
        </section>
        <section
          className="account-settings-card"
          aria-labelledby="settings-contact"
        >
          <h2 id="settings-contact">Contact inbox</h2>
          <ContactControls ownerId={ownerId} disabled={false} />
        </section>
        <section
          className="account-settings-card"
          data-danger=""
          aria-labelledby="settings-danger"
        >
          <h2 id="settings-danger">Danger zone</h2>
          <Button kind="danger" icon="trash" onClick={() => setDeleting(true)}>
            Delete account
          </Button>
        </section>
      </div>
      {deleting && (
        <AccountDeletionDialog
          owner={owner}
          held={held}
          onCancel={() => setDeleting(false)}
          onDeleted={() => setDeleted("here")}
        />
      )}
    </main>
  );
}

const savedAddress = z.object({
  portfolioId: z.string(),
  draft: z.object({ requestedSubdomain: z.string().nullish() }),
});

// The saved address, reserved until the first Publish. The deletion
// confirmation names it when the account has never claimed a site.
async function readHeldAddress(
  { ownerId, portfolioId }: Owner,
  signal: AbortSignal,
) {
  const response = await fetch("/api/owner/draft", {
    cache: "no-store",
    headers: { "X-Expected-Owner-Id": ownerId },
    signal,
  });
  if (!response.ok) return null;
  const saved = savedAddress.parse(await response.json());
  if (saved.portfolioId !== portfolioId) return null;
  return saved.draft.requestedSubdomain ?? null;
}
