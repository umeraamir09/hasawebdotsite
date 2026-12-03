import { assetsAvailable } from "../assets/browser";
import type { DraftController } from "../draft/controller";

/** Replays the draft history through the controller's normal save path. */
export function undoEdit(controller: DraftController, stepId?: number) {
  return controller.history.undo({
    ...(stepId !== undefined && { stepId }),
    available: (refs) => assetsAvailable(controller.identity.ownerId, refs),
  });
}

export function redoEdit(controller: DraftController) {
  return controller.history.redo({
    available: (refs) => assetsAvailable(controller.identity.ownerId, refs),
  });
}
