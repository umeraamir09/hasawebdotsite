export type ToastTone = "live" | "info" | "error";

export type ToastAction = {
  label: string;
  run(): void;
};

export type ToastInput = {
  message: string;
  tone?: ToastTone;
  /** One button after the message, such as Undo. Pressing it closes the toast. */
  action?: ToastAction;
};

export type ToastItem = {
  id: number;
  message: string;
  tone: ToastTone;
  action?: ToastAction;
};

/** The region shows at most this many toasts; a new one pushes out the oldest. */
export const MAX_TOASTS = 3;

/**
 * How long a toast stays, in milliseconds. A toast with a button or an error
 * stays longer so there is time to read it and act.
 */
export function toastDuration(item: Pick<ToastItem, "tone" | "action">) {
  return item.action ? 8000 : item.tone === "error" ? 7000 : 4000;
}

/**
 * Adds a toast. A toast with the same message and tone as one on screen
 * replaces it, so repeating an action does not stack copies.
 */
export function enqueueToast(
  queue: readonly ToastItem[],
  input: ToastInput,
  id: number,
): ToastItem[] {
  const tone = input.tone ?? "live";
  const item: ToastItem = {
    id,
    message: input.message,
    tone,
    ...(input.action && { action: input.action }),
  };
  const kept = queue.filter(
    (existing) => existing.message !== item.message || existing.tone !== tone,
  );
  return [...kept, item].slice(-MAX_TOASTS);
}

export function dismissToast(queue: readonly ToastItem[], id: number) {
  return queue.filter((item) => item.id !== id);
}
