"use client";

import { useEffect } from "react";

// One driver for the page's scroll motion, so sections stay server markup:
//
// - `[data-reveal]` gets `data-shown` the first time it enters the view.
//   CSS hides unrevealed elements only under `[data-motion="on"]`, which
//   this driver sets, so the page is complete without JavaScript.
// - `[data-progress]` gets `--p`, 0 to 1, while it is on screen. "through"
//   (the default) runs from its top entering the bottom edge to its bottom
//   leaving the top edge; "enter" runs from entering to its center reaching
//   the middle of the view. With `data-stages="n"` it also gets
//   `data-stage`, 0 to n.
//
// Reduced motion shows every element in its finished state.
export function LandingMotion() {
  useEffect(() => {
    const root = document.querySelector<HTMLElement>(".landing");
    if (!root) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    const revealed = () => root.querySelectorAll<HTMLElement>("[data-reveal]");
    const tracked = () => root.querySelectorAll<HTMLElement>("[data-progress]");

    function finish() {
      for (const element of revealed()) element.dataset.shown = "";
      for (const element of tracked()) {
        element.style.setProperty("--p", "1");
        if (element.dataset.stages)
          element.dataset.stage = element.dataset.stages;
      }
    }

    let stop = () => {};
    function start() {
      stop();
      if (reduce.matches) {
        delete root?.dataset.motion;
        finish();
        stop = () => {};
        return;
      }
      if (root) root.dataset.motion = "on";

      const reveal = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (!entry.isIntersecting) continue;
            (entry.target as HTMLElement).dataset.shown = "";
            reveal.unobserve(entry.target);
          }
        },
        { rootMargin: "0px 0px -12% 0px", threshold: 0.12 },
      );
      for (const element of revealed())
        if (!("shown" in element.dataset)) reveal.observe(element);

      const visible = new Set<HTMLElement>();
      const watch = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            const element = entry.target as HTMLElement;
            if (entry.isIntersecting) visible.add(element);
            else visible.delete(element);
          }
          schedule();
        },
        { rootMargin: "10% 0px" },
      );
      for (const element of tracked()) watch.observe(element);

      let frame = 0;
      function update() {
        frame = 0;
        const height = window.innerHeight;
        for (const element of visible) {
          const box = element.getBoundingClientRect();
          const p =
            element.dataset.progress === "enter"
              ? (height - box.top) / (height / 2 + box.height / 2)
              : (height - box.top) / (height + box.height);
          const clamped = Math.min(1, Math.max(0, p));
          element.style.setProperty("--p", clamped.toFixed(4));
          const stages = Number(element.dataset.stages);
          if (stages)
            element.dataset.stage = String(
              Math.min(stages, Math.floor(clamped * (stages + 1))),
            );
        }
      }
      function schedule() {
        if (!frame) frame = requestAnimationFrame(update);
      }
      window.addEventListener("scroll", schedule, { passive: true });
      window.addEventListener("resize", schedule);
      schedule();
      stop = () => {
        reveal.disconnect();
        watch.disconnect();
        cancelAnimationFrame(frame);
        window.removeEventListener("scroll", schedule);
        window.removeEventListener("resize", schedule);
      };
    }

    start();
    reduce.addEventListener("change", start);
    return () => {
      reduce.removeEventListener("change", start);
      stop();
    };
  }, []);
  return null;
}
