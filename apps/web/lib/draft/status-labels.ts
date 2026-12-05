import type { DraftState } from "./types";

/** Whether a save can be retried: the same condition for the pill and the
 * panel's Retry button. */
export function canRetrySave(
  state: Pick<DraftState, "status" | "suspended" | "batch" | "discardJournal">,
) {
  return (
    !state.suspended &&
    (state.status === "failed" || Boolean(state.batch || state.discardJournal))
  );
}

/** The words for each draft save status, shared by the pill and the panel's
 * live status line. */
export const draftStatusLabels: Record<DraftState["status"], string> = {
  loading: "Loading draft...",
  saving: "Saving",
  saved: "Saved",
  failed: "Couldn't save",
  unsaved: "Unsaved input",
  blocked: "Couldn't save",
};
