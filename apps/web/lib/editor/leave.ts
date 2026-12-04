import type { DraftController } from "../draft/controller";

// Leaving the editor for another owner page. Pending input is sent first; if
// the save cannot finish in time, it is kept in local recovery, as on reload,
// and the editor restores it on return.
export async function leaveEditor(
  controller: Pick<DraftController, "flushValid" | "persist">,
  path: string,
  go: (path: string) => void = (next) => window.location.assign(next),
  wait = 5000,
) {
  await Promise.race([
    controller.flushValid().catch(() => {}),
    new Promise((resolve) => setTimeout(resolve, wait)),
  ]);
  await controller.persist().catch(() => {});
  go(path);
}
