"use client";

import { useState } from "react";
import { Button, Dialog } from "./workbench";
import "./section-removal-dialog.css";

// Confirms removing a section from the page. The canvas actions, the mobile
// dock and Delete on an outline row all open it.
export function ComponentRemovalDialog({
  title,
  disabled,
  withdrawal = false,
  onCancel,
  onRemove,
}: {
  title: string;
  disabled: boolean;
  // A GitHub graph also withdraws private activity access.
  withdrawal?: boolean;
  onCancel(): void;
  onRemove(): void | Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  // A pending withdrawal finishes the removal, so the dialog stays open.
  const close = () => {
    if (!busy) onCancel();
  };
  return (
    <Dialog open title={`Remove ${title}?`} width={440} onClose={close}>
      <div className="component-removal">
        {withdrawal && (
          <p>
            Removing the graph also removes private activity access now, without
            publishing. Your GitHub sign-in stays connected.
          </p>
        )}
        {failed && (
          <p role="alert">
            Private access couldn't be removed, so the section was kept. Retry.
          </p>
        )}
        <div className="component-removal-actions">
          <Button kind="secondary" disabled={busy} onClick={close}>
            Cancel
          </Button>
          <Button
            kind="danger"
            icon="trash"
            disabled={disabled || busy}
            onClick={async () => {
              setBusy(true);
              setFailed(false);
              try {
                await onRemove();
              } catch {
                setFailed(true);
                setBusy(false);
              }
            }}
          >
            {busy ? "Removing..." : "Remove section"}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
