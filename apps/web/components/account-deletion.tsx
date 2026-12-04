"use client";

import type { PublicationSite } from "@hasaweb/schema";
import Link from "next/link";
import { useEffect, useState } from "react";
import {
  type DeletionResult,
  finishAccountDeletion,
  requestAccountDeletion,
} from "../lib/account-deletion";
import { siteRequest } from "../lib/draft/publish";
import { Brand } from "./brand";
import { Button, Dialog } from "./workbench";
import "./account-deletion.css";

const failures: Record<Exclude<DeletionResult, "deleted">, string> = {
  signed_out:
    "Your session ended, so nothing was deleted. Sign in again to delete your account.",
  owner_changed:
    "You signed in to a different account in another tab, so nothing was deleted. Reload to continue.",
  conflict:
    "Your GitHub access changed at the same moment, so nothing was deleted. Try again.",
  failed:
    "We couldn't delete your account. Nothing was deleted. Check your connection and try again.",
};

type Owner = { ownerId: string; portfolioId: string };

// Settings' Delete account opens this confirmation. Keep my account is the
// primary, focused choice; cancelling changes nothing. `held` is the saved
// address reserved before the first Publish, and `recovery` is the open
// draft's coordinator, disposed before the browser data goes.
export function AccountDeletionDialog({
  owner,
  held,
  recovery = null,
  onCancel,
  onDeleted,
}: {
  owner: Owner;
  held: string | null;
  recovery?: { dispose(): Promise<void> } | null;
  onCancel(): void;
  onDeleted(): void;
}) {
  return (
    <DeletionDialog
      owner={owner}
      held={held}
      onCancel={onCancel}
      onConfirm={async () => {
        const result = await requestAccountDeletion(owner.ownerId);
        if (result !== "deleted") return failures[result];
        // The account is gone on the server. A local cleanup that cannot
        // finish here resumes from its marker on the next owner page.
        await finishAccountDeletion(owner.ownerId, recovery).catch(() => {});
        onDeleted();
        return null;
      }}
    />
  );
}

function DeletionDialog({
  owner,
  held,
  onCancel,
  onConfirm,
}: {
  owner: Owner;
  held: string | null;
  onCancel(): void;
  onConfirm(): Promise<string | null>;
}) {
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [site, setSite] = useState<PublicationSite | null>(null);
  const { ownerId, portfolioId } = owner;
  useEffect(() => {
    let active = true;
    siteRequest({ identity: { ownerId, portfolioId } }, "site")
      .then((value) => {
        if (active) setSite(value);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [ownerId, portfolioId]);
  const host = site?.url ? new URL(site.url).host : null;
  const published = site?.status === "published" && host;
  const claimed =
    host && (site?.status === "published" || site?.status === "unpublished");
  const close = () => {
    if (!busy) onCancel();
  };
  return (
    <Dialog open title="Delete this account?" width={480} onClose={close}>
      <div className="account-deletion">
        <p>
          Permanently deletes your portfolio, draft, files and connected access.
          This cannot be undone.
        </p>
        <ul>
          {published && (
            <li>
              Your website at {host} goes offline now, with its case studies,
              resume and images. Search engines and other sites may keep old
              copies for a while.
            </li>
          )}
          <li>
            Your draft, uploaded images and resume, and unsaved changes kept in
            this browser are deleted.
          </li>
          <li>
            GitHub and Google sign-in and private GitHub activity access are
            removed.
          </li>
          {claimed ? (
            <li>
              {host} stays permanently unavailable. No one, including you, can
              use it again.
            </li>
          ) : held ? (
            <li>
              Your reserved address {held}.hasaweb.site is released, so someone
              else can choose it.
            </li>
          ) : null}
          <li>Signing in again later starts a new, empty account.</li>
        </ul>
        {failure && (
          <p className="account-deletion-failure" role="alert">
            {failure}
          </p>
        )}
        <div className="account-deletion-actions">
          <Button
            kind="secondary"
            data-autofocus
            disabled={busy}
            onClick={close}
          >
            Keep my account
          </Button>
          <Button
            kind="danger"
            icon="trash"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              setFailure(null);
              const error = await onConfirm();
              if (error !== null) {
                setFailure(error);
                setBusy(false);
              }
            }}
          >
            {busy ? "Deleting..." : "Delete permanently"}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}

/** Shown in place of the editor or guide once the account is deleted. */
export function AccountDeleted({ elsewhere }: { elsewhere: boolean }) {
  return (
    <main className="editor-entry account-deleted">
      <Brand />
      <h1 className="account-deleted-title">Your account was deleted</h1>
      <p className="account-deleted-note" role="status">
        {elsewhere
          ? "This account was deleted in another tab. Nothing here was saved."
          : "Your portfolio, draft, files and connected access are being removed. Visitors can no longer open your site."}
      </p>
      <Link href="/">Go to hasaweb.site</Link>
    </main>
  );
}
