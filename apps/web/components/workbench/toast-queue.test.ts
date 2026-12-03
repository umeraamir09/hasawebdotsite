import { describe, expect, it } from "vitest";
import {
  dismissToast,
  enqueueToast,
  MAX_TOASTS,
  toastDuration,
} from "./toast-queue";

describe("toast queue", () => {
  it("adds toasts in order with the live tone by default", () => {
    const queue = enqueueToast(
      enqueueToast([], { message: "Section added" }, 1),
      { message: "Link copied", tone: "info" },
      2,
    );
    expect(queue.map((item) => [item.id, item.message, item.tone])).toEqual([
      [1, "Section added", "live"],
      [2, "Link copied", "info"],
    ]);
  });

  it("keeps only the newest toasts", () => {
    let queue = enqueueToast([], { message: "one" }, 1);
    for (let id = 2; id <= MAX_TOASTS + 1; id++)
      queue = enqueueToast(queue, { message: `m${id}` }, id);
    expect(queue).toHaveLength(MAX_TOASTS);
    expect(queue[0]?.message).toBe("m2");
    expect(queue.at(-1)?.message).toBe(`m${MAX_TOASTS + 1}`);
  });

  it("replaces a toast with the same message and tone", () => {
    const queue = enqueueToast(
      enqueueToast([], { message: "Link copied" }, 1),
      { message: "Link copied" },
      2,
    );
    expect(queue.map((item) => item.id)).toEqual([2]);
  });

  it("keeps the same message in a different tone", () => {
    const queue = enqueueToast(
      enqueueToast([], { message: "Upload", tone: "live" }, 1),
      { message: "Upload", tone: "error" },
      2,
    );
    expect(queue).toHaveLength(2);
  });

  it("keeps the action", () => {
    const run = () => {};
    const [item] = enqueueToast(
      [],
      { message: "Section removed", action: { label: "Undo", run } },
      1,
    );
    expect(item?.action).toEqual({ label: "Undo", run });
  });

  it("dismisses one toast by id", () => {
    const queue = enqueueToast(
      enqueueToast([], { message: "a" }, 1),
      { message: "b" },
      2,
    );
    expect(dismissToast(queue, 1).map((item) => item.id)).toEqual([2]);
    expect(dismissToast(queue, 9)).toHaveLength(2);
  });

  it("holds toasts with an action or an error longer", () => {
    const plain = toastDuration({ tone: "live" });
    expect(toastDuration({ tone: "error" })).toBeGreaterThan(plain);
    expect(
      toastDuration({ tone: "live", action: { label: "Undo", run() {} } }),
    ).toBeGreaterThan(toastDuration({ tone: "error" }));
  });
});
