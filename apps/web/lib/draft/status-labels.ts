import type { DraftState } from "./types";

/** The words for each draft save status, shared by the top bar pill and the
 * panel's live status line. */
export const draftStatusLabels: Record<DraftState["status"], string> = {
  loading: "Loading draft...",
  saving: "Saving",
  saved: "Saved",
  failed: "Couldn't save",
  unsaved: "Unsaved input",
  blocked: "Couldn't save",
};
