"use client";

import { useCallback } from "react";
import type { DraftController } from "../lib/draft/controller";
import { undoEdit } from "../lib/editor/undo";
import { useToast } from "./workbench";

/**
 * Shows the toast for a removal that was just applied to the draft. Its Undo
 * restores that removal only: once anything else has changed, it does nothing.
 */
export function useRemovalToast(controller: DraftController) {
  const toast = useToast();
  return useCallback(
    (message: string) => {
      const id = controller.history.lastId();
      toast({
        message,
        ...(id !== undefined && {
          action: { label: "Undo", run: () => void undoEdit(controller, id) },
        }),
      });
    },
    [controller, toast],
  );
}
