"use client";

import {
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { caseStudiesBlock, landingComponents } from "../../lib/landing";
import { Sprite } from "./sprite";

type BlockId = keyof typeof landingComponents | "case-studies";
const blocks: Record<
  BlockId,
  | (typeof landingComponents)[keyof typeof landingComponents]
  | typeof caseStudiesBlock
> = {
  ...landingComponents,
  "case-studies": caseStudiesBlock,
};

// Slot order: the bottom row of four, the middle row of three, then the
// top two. The github graph starts in the air above the last slot.
const START: BlockId[] = [
  "projects",
  "skills",
  "work-experience",
  "social-links",
  "case-studies",
  "contact",
  "resume",
  "text",
  "github",
];
const FLOATING: BlockId = "github";

// "stack the blocks you need": every optional section as a toy block. The
// github graph drops into its slot when the panel comes into view; after
// that visitors can drag any block onto another to swap them, or move the
// focused block with the arrow keys.
export function BlockStack() {
  const [order, setOrder] = useState(START);
  const [placed, setPlaced] = useState(false);
  const [dragging, setDragging] = useState<BlockId | null>(null);
  const [status, setStatus] = useState("");
  const root = useRef<HTMLOListElement>(null);
  const before = useRef(new Map<string, DOMRect>());
  const placedBefore = useRef(false);
  const drag = useRef<{
    id: BlockId;
    x: number;
    y: number;
    element: HTMLElement;
  } | null>(null);

  // FLIP: remember where each block was, then animate from there after
  // React moves it to its new slot.
  const measure = useCallback(() => {
    before.current.clear();
    for (const element of root.current?.querySelectorAll<HTMLElement>(
      "[data-block]",
    ) ?? [])
      before.current.set(
        element.dataset.block ?? "",
        element.getBoundingClientRect(),
      );
  }, []);
  // biome-ignore lint/correctness/useExhaustiveDependencies: Runs after each move to animate from the measured positions.
  useLayoutEffect(() => {
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    for (const element of root.current?.querySelectorAll<HTMLElement>(
      "[data-block]",
    ) ?? []) {
      const old = before.current.get(element.dataset.block ?? "");
      if (!old || reduce) continue;
      const now = element.getBoundingClientRect();
      const dx = old.left - now.left;
      const dy = old.top - now.top;
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1) continue;
      element.animate(
        [
          {
            translate: `${dx}px ${dy}px`,
            rotate:
              element.dataset.block === FLOATING && !placedBefore.current
                ? "6deg"
                : "0deg",
          },
          { translate: "0 0", rotate: "0deg" },
        ],
        { duration: 560, easing: "cubic-bezier(.3,1.5,.5,1)" },
      );
    }
    before.current.clear();
    placedBefore.current = placed;
  }, [order, placed]);

  useEffect(() => {
    const list = root.current;
    if (!list) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setPlaced(true);
      return;
    }
    let timer = 0;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        observer.disconnect();
        timer = window.setTimeout(() => {
          measure();
          setPlaced(true);
        }, 1100);
      },
      { threshold: 0.6 },
    );
    observer.observe(list);
    return () => {
      observer.disconnect();
      window.clearTimeout(timer);
    };
  }, [measure]);

  function swap(a: BlockId, b: BlockId) {
    measure();
    setOrder((current) => {
      const next = [...current];
      const i = next.indexOf(a);
      const j = next.indexOf(b);
      if (i < 0 || j < 0) return current;
      [next[i], next[j]] = [next[j] as BlockId, next[i] as BlockId];
      setStatus(`${blocks[a].name} and ${blocks[b].name} swapped`);
      return next;
    });
  }

  function onPointerDown(id: BlockId, event: ReactPointerEvent<HTMLElement>) {
    if (event.button !== 0) return;
    if (id === FLOATING && !placed) {
      measure();
      setPlaced(true);
      return;
    }
    const element = event.currentTarget;
    element.setPointerCapture(event.pointerId);
    drag.current = { id, x: event.clientX, y: event.clientY, element };
  }
  function onPointerMove(event: ReactPointerEvent<HTMLElement>) {
    const current = drag.current;
    if (!current) return;
    const dx = event.clientX - current.x;
    const dy = event.clientY - current.y;
    if (!dragging && Math.hypot(dx, dy) < 6) return;
    if (!dragging) setDragging(current.id);
    current.element.style.translate = `${dx}px ${dy}px`;
    current.element.style.rotate = `${Math.max(-8, Math.min(8, dx / 24))}deg`;
  }
  function onPointerUp(event: ReactPointerEvent<HTMLElement>) {
    const current = drag.current;
    drag.current = null;
    if (!current) return;
    const element = current.element;
    const target = document
      .elementsFromPoint(event.clientX, event.clientY)
      .map((node) => node.closest<HTMLElement>("[data-block]"))
      .find((node) => node && node !== element);
    measure();
    element.style.translate = "";
    element.style.rotate = "";
    setDragging(null);
    const targetId = target?.dataset.block as BlockId | undefined;
    if (targetId && (placed || targetId !== FLOATING))
      swap(current.id, targetId);
    else setOrder((same) => [...same]);
  }

  return (
    <div
      className="block-stack"
      data-placed={placed}
      data-dragging={dragging !== null}
    >
      <ol ref={root} aria-label="Sections you can add below your profile">
        <li className="block-slot" aria-hidden="true" />
        {order.map((id, slot) => {
          const block = blocks[id];
          const floating = id === FLOATING && !placed;
          return (
            <li
              key={id}
              data-block={id}
              data-slot={slot}
              data-floating={floating || undefined}
              data-active={dragging === id || undefined}
              // biome-ignore lint/a11y/noNoninteractiveTabindex: Focus shows the block's description and lets arrow keys move it.
              tabIndex={0}
              style={{ "--block": block.color } as CSSProperties}
              onPointerDown={(event) => onPointerDown(id, event)}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={onPointerUp}
              onKeyDown={(event) => {
                if (event.key !== "ArrowLeft" && event.key !== "ArrowRight")
                  return;
                event.preventDefault();
                if (!placed) setPlaced(true);
                const neighbour =
                  order[slot + (event.key === "ArrowLeft" ? -1 : 1)];
                if (neighbour) swap(id, neighbour);
              }}
            >
              <span className="block-studs" aria-hidden="true">
                <span />
                <span />
                <span />
              </span>
              <span className="block-body">
                <h3>{block.name}</h3>
                <p className="block-description">{block.description}</p>
                <Sprite name={block.sprite} className="block-sprite" />
                <span className="block-number" aria-hidden="true">
                  {String(START.indexOf(id) + 1).padStart(2, "0")}
                </span>
              </span>
              {floating && (
                <span className="block-cursor" aria-hidden="true">
                  <svg viewBox="0 0 16 20" aria-hidden="true">
                    <path d="M1 1v16l4-4 3 6 3-1-3-6h6Z" />
                  </svg>
                  <span>dragging…</span>
                </span>
              )}
            </li>
          );
        })}
      </ol>
      <p className="sr-only" aria-live="polite">
        {status}
      </p>
    </div>
  );
}
