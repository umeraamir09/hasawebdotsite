// How long the portfolio's colors fade after a theme or mode change, plus a
// margin so the last frame finishes before the attribute goes.
const FADE_MS = 280;
const WINDOW_MS = FADE_MS + 120;

const timers = new WeakMap<object, ReturnType<typeof setTimeout>>();

/**
 * Runs a theme, font or color mode change with the portfolio's colors
 * fading. `data-appearance-change` on the root turns the color transitions
 * on (see `portfolio.css`) for a moment, so hover and focus styles keep their
 * own timing the rest of the time. With a reduced-motion preference, or no
 * way to read one, the change applies at once.
 */
export function withAppearanceTransition(
  root: HTMLElement,
  change: () => void,
): void {
  const view = root.ownerDocument.defaultView;
  if (
    !view?.matchMedia ||
    view.matchMedia("(prefers-reduced-motion: reduce)").matches
  ) {
    change();
    return;
  }
  clearTimeout(timers.get(root));
  root.dataset.appearanceChange = "";
  change();
  timers.set(
    root,
    setTimeout(() => {
      delete root.dataset.appearanceChange;
    }, WINDOW_MS),
  );
}
