"use client";

import { useState } from "react";
import { useStore } from "zustand";
import type { DraftController } from "../lib/draft/controller";
import "./draft-unavailable.css";
import { Button } from "./workbench";

// What a panel shows while the draft it edits has not loaded: the loading
// line, or the failure with Retry.
export function DraftUnavailable({
  controller,
}: {
  controller: DraftController;
}) {
  const { status, error } = useStore(controller.store);
  const [busy, setBusy] = useState(false);
  if (status === "loading" && !error)
    return <p role="status">Opening your draft...</p>;
  return (
    <div className="draft-unavailable" role="alert">
      <p>Couldn't open your draft.</p>
      <Button
        kind="secondary"
        size="s"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          try {
            await controller.retry();
          } catch {
            /* The controller exposes its typed failure. */
          } finally {
            setBusy(false);
          }
        }}
      >
        Retry
      </Button>
    </div>
  );
}
