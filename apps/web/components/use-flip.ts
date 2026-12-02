import { type RefObject, useEffect, useLayoutEffect, useRef } from "react";

/**
 * Slides the rows of a list from their old position to their new one when
 * `order` changes (FLIP). Rows added or removed do not slide themselves; the
 * rows around them do. Nothing moves under `prefers-reduced-motion: reduce`.
 * A drag already placed the rows by hand, so set `settled.current` before the
 * reorder it ends and that one reorder is not animated.
 */
export function useFlip(
  list: RefObject<HTMLElement | null>,
  order: string,
  settled: RefObject<boolean>,
) {
  const tops = useRef(new Map<Element, number>());
  // A drag measures the rows where they are, so a slide still running when
  // the pointer goes down jumps to its end first.
  useEffect(() => {
    const element = list.current;
    const settle = () => {
      for (const animation of element?.getAnimations({ subtree: true }) ?? [])
        animation.finish();
    };
    element?.addEventListener("pointerdown", settle, true);
    return () => element?.removeEventListener("pointerdown", settle, true);
  }, [list]);
  const lastOrder = useRef(order);
  // Every render, so a row that grew or shrank is measured before the next reorder.
  useLayoutEffect(() => {
    const element = list.current;
    if (!element) return;
    const reordered = lastOrder.current !== order;
    lastOrder.current = order;
    const skip = settled.current;
    if (reordered) settled.current = false;
    const animate =
      reordered &&
      !skip &&
      typeof matchMedia === "function" &&
      !matchMedia("(prefers-reduced-motion: reduce)").matches;
    const next = new Map<Element, number>();
    for (const row of element.children) {
      if (!(row instanceof HTMLElement)) continue;
      const top = row.offsetTop;
      const before = tops.current.get(row);
      next.set(row, top);
      if (animate && before !== undefined && before !== top)
        row.animate(
          [
            { transform: `translateY(${before - top}px)` },
            { transform: "none" },
          ],
          { duration: 200, easing: "steps(5, end)" },
        );
    }
    tops.current = next;
  });
}
