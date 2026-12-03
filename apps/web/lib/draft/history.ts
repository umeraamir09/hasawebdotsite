import type { DraftDoc } from "@hasaweb/schema";

/** Undo keeps this many steps. The oldest one falls off first. */
export const HISTORY_LIMIT = 100;
/** Typing in one field joins the open step until it pauses this long. */
export const GROUP_MS = 1000;

/**
 * One undoable change. `before` is the inverse: the working draft as it was
 * before the change. Neighboring steps share draft objects, so the stack
 * holds each draft once.
 */
export type Step = { id: number; before: DraftDoc; after: DraftDoc };
export type Direction = "undo" | "redo";
export type History = {
  past: readonly Step[];
  future: readonly Step[];
  // The newest step still accepts changes while this is set.
  open: { key: string | null; at: number; turn: number } | null;
  nextId: number;
};

export const emptyHistory: History = {
  past: [],
  future: [],
  open: null,
  nextId: 1,
};

/**
 * Adds a change. A change in the same synchronous turn as the open step
 * joins it, so a field edit and the sample marker it clears undo together.
 * A change to the same field within `GROUP_MS` joins it too. Any new change
 * ends the redo line.
 */
export function record(
  history: History,
  change: {
    before: DraftDoc;
    after: DraftDoc;
    key: string | null;
    now: number;
    turn: number;
  },
): History {
  const { open, past } = history;
  const top = past.at(-1);
  const joins =
    top &&
    open &&
    (open.turn === change.turn ||
      (change.key !== null &&
        open.key === change.key &&
        change.now - open.at < GROUP_MS));
  if (joins)
    return {
      ...history,
      past: [...past.slice(0, -1), { ...top, after: change.after }],
      future: [],
      open: {
        key: open.key ?? change.key,
        at: change.now,
        turn: change.turn,
      },
    };
  const step: Step = {
    id: history.nextId,
    before: change.before,
    after: change.after,
  };
  return {
    past: [...past, step].slice(-HISTORY_LIMIT),
    future: [],
    open: { key: change.key, at: change.now, turn: change.turn },
    nextId: history.nextId + 1,
  };
}

/** Ends the open step, as a blur or a pause does. */
export function seal(history: History): History {
  return history.open ? { ...history, open: null } : history;
}

/** The step a direction would take next. */
export function next(history: History, direction: Direction) {
  return (direction === "undo" ? history.past : history.future).at(-1);
}

/**
 * Moves the next step to the other stack and returns the draft to show.
 * Undo shows the step's `before`; redo shows its `after`.
 */
export function take(history: History, direction: Direction) {
  const step = next(history, direction);
  if (!step) return null;
  const sealed = seal(history);
  const moved =
    direction === "undo"
      ? {
          ...sealed,
          past: sealed.past.slice(0, -1),
          future: [...sealed.future, step],
        }
      : {
          ...sealed,
          past: [...sealed.past, step],
          future: sealed.future.slice(0, -1),
        };
  return {
    history: moved,
    step,
    target: direction === "undo" ? step.before : step.after,
  };
}

/** Drops a step that cannot be replayed. */
export function forget(history: History, id: number): History {
  return {
    ...history,
    past: history.past.filter((step) => step.id !== id),
    future: history.future.filter((step) => step.id !== id),
  };
}
