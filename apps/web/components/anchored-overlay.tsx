"use client";

import {
  type CSSProperties,
  type HTMLAttributes,
  type ReactNode,
  type RefObject,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";

export type OverlayBox = {
  top: number;
  right: number;
  bottom: number;
  left: number;
};

export type OverlayPlacement = {
  top: number;
  left: number;
  width: number;
  maxHeight: number;
  scroll: boolean;
};

const MARGIN = 8;

// The list prefers the side of the anchor that can show it. The other side
// wins only when it has more room, and a side that is still too short scrolls
// instead of drawing past the frame.
export function placeOverlay(
  anchor: OverlayBox,
  size: { width: number; height: number },
  frame: OverlayBox,
  align: "start" | "end",
  gap: number,
): OverlayPlacement {
  const frameWidth = Math.max(0, frame.right - frame.left);
  const width = Math.min(Math.max(size.width, 0), frameWidth);
  const spaceBelow = frame.bottom - anchor.bottom - gap;
  const spaceAbove = anchor.top - frame.top - gap;
  const below = spaceBelow >= size.height || spaceBelow >= spaceAbove;
  const room = Math.max(0, below ? spaceBelow : spaceAbove);
  const height = Math.min(size.height, room);
  let left = align === "end" ? anchor.right - width : anchor.left;
  if (left + width > frame.right) left = frame.right - width;
  if (left < frame.left) left = frame.left;
  return {
    top: below ? anchor.bottom + gap : anchor.top - gap - height,
    left,
    width,
    maxHeight: room,
    scroll: size.height > room + 0.5,
  };
}

// The visual viewport, pulled in by a fixed or sticky bar on the top or
// bottom edge (the guide's mobile footer, the top bar, the keyboard).
export function visibleFrame(ignore: HTMLElement | null): OverlayBox {
  const viewport = window.visualViewport;
  const top = viewport?.offsetTop ?? 0;
  const left = viewport?.offsetLeft ?? 0;
  const width = viewport?.width ?? window.innerWidth;
  const height = viewport?.height ?? window.innerHeight;
  const frame: OverlayBox = {
    top: top + MARGIN,
    left: left + MARGIN,
    right: left + width - MARGIN,
    bottom: top + height - MARGIN,
  };
  insetEdge(frame, "top", ignore);
  insetEdge(frame, "bottom", ignore);
  if (frame.bottom < frame.top) frame.bottom = frame.top;
  if (frame.right < frame.left) frame.right = frame.left;
  return frame;
}

function insetEdge(
  frame: OverlayBox,
  edge: "top" | "bottom",
  ignore: HTMLElement | null,
) {
  if (typeof document.elementsFromPoint !== "function") return;
  const x = (frame.left + frame.right) / 2;
  const y = edge === "top" ? frame.top + 1 : frame.bottom - 1;
  const hit = fixedAt(x, y, ignore);
  if (!hit) return;
  if (edge === "top" && hit.top <= y && hit.bottom > frame.top)
    frame.top = Math.min(hit.bottom + MARGIN, frame.bottom);
  if (edge === "bottom" && hit.bottom >= y && hit.top < frame.bottom)
    frame.bottom = Math.max(hit.top - MARGIN, frame.top);
}

function fixedAt(x: number, y: number, ignore: HTMLElement | null) {
  for (const node of document.elementsFromPoint(x, y)) {
    if (!(node instanceof HTMLElement)) continue;
    if (node.closest(".wb-overlay-root")) continue;
    if (ignore && (node === ignore || ignore.contains(node))) continue;
    let current: HTMLElement | null = node;
    while (current && current !== document.body) {
      const position = getComputedStyle(current).position;
      if (position === "fixed" || position === "sticky")
        return current.getBoundingClientRect();
      current = current.parentElement;
    }
  }
  return null;
}

// True when a scroll container or clip between the anchor and the page has
// scrolled the anchor out of sight. The overlay hides until it comes back.
export function anchorCovered(anchor: HTMLElement, frame: OverlayBox) {
  const rect = anchor.getBoundingClientRect();
  if (rect.width < 1 || rect.height < 1) return true;
  if (rect.bottom <= frame.top || rect.top >= frame.bottom) return true;
  if (rect.right <= frame.left || rect.left >= frame.right) return true;
  for (
    let node = anchor.parentElement;
    node && node !== document.body;
    node = node.parentElement
  ) {
    if (node.classList.contains("wb-overlay-root")) continue;
    const style = getComputedStyle(node);
    const overflow = `${style.overflow}${style.overflowX}${style.overflowY}`;
    const clips =
      /auto|scroll|hidden|clip/.test(overflow) ||
      (style.clipPath !== "" && style.clipPath !== "none");
    if (!clips) continue;
    const box = node.getBoundingClientRect();
    const visibleY =
      Math.min(rect.bottom, box.bottom) - Math.max(rect.top, box.top);
    const visibleX =
      Math.min(rect.right, box.right) - Math.max(rect.left, box.left);
    if (visibleY < Math.min(8, rect.height) || visibleX < 8) return true;
  }
  return false;
}

export function revealOption(option: HTMLElement | null) {
  const list = option?.closest("[role='listbox']");
  if (!(list instanceof HTMLElement) || !option) return;
  const top = option.offsetTop;
  const bottom = top + option.offsetHeight;
  if (top < list.scrollTop) list.scrollTop = top;
  else if (bottom > list.scrollTop + list.clientHeight)
    list.scrollTop = bottom - list.clientHeight;
}

type OverlayStyle = CSSProperties & {
  top: number;
  left: number;
  width?: number;
  maxHeight?: number;
  visibility: "visible" | "hidden";
};

function readStyle(
  anchor: HTMLElement,
  panel: HTMLElement,
  align: "start" | "end",
  gap: number,
  width: "anchor" | "content",
): OverlayStyle {
  const anchorRect = anchor.getBoundingClientRect();
  const frame = visibleFrame(panel);
  if (anchorCovered(anchor, frame)) {
    return {
      position: "fixed",
      visibility: "hidden",
      pointerEvents: "none",
      top: 0,
      left: 0,
      right: "auto",
      bottom: "auto",
    };
  }
  // The list stretches to the viewport until its width is set, which wraps
  // its rows short and measures the wrong height.
  if (width === "anchor") panel.style.width = `${anchorRect.width}px`;
  const size = {
    width: width === "anchor" ? anchorRect.width : panel.offsetWidth,
    height: panel.offsetHeight,
  };
  const placed = placeOverlay(anchorRect, size, frame, align, gap);
  return {
    position: "fixed",
    visibility: "visible",
    pointerEvents: "auto",
    top: Math.round(placed.top),
    left: Math.round(placed.left),
    width: Math.round(placed.width),
    maxHeight: Math.round(placed.maxHeight),
    right: "auto",
    bottom: "auto",
    overflowY: placed.scroll ? "auto" : "visible",
    overscrollBehavior: "contain",
  };
}

function sameStyle(current: OverlayStyle | undefined, next: OverlayStyle) {
  if (!current) return false;
  return (
    current.top === next.top &&
    current.left === next.left &&
    current.width === next.width &&
    current.maxHeight === next.maxHeight &&
    current.visibility === next.visibility &&
    current.overflowY === next.overflowY
  );
}

function useOverlayStyle(
  active: boolean,
  anchorRef: { readonly current: HTMLElement | null },
  panelRef: { readonly current: HTMLElement | null },
  align: "start" | "end",
  gap: number,
  width: "anchor" | "content",
) {
  const [style, setStyle] = useState<OverlayStyle>({
    position: "fixed",
    visibility: "hidden",
    top: 0,
    left: 0,
    right: "auto",
    bottom: "auto",
  });
  const place = () => {
    const anchor = anchorRef.current;
    const panel = panelRef.current;
    if (!anchor || !panel) return;
    const next = readStyle(anchor, panel, align, gap, width);
    setStyle((current) => (sameStyle(current, next) ? current : next));
  };
  const placeRef = useRef(place);
  placeRef.current = place;
  // Runs after every commit so a popover that just moved takes its list with
  // it. The update bails out when the pixels did not change.
  useLayoutEffect(() => {
    if (active) placeRef.current();
  });
  useEffect(() => {
    if (!active) return;
    const onMove = () => placeRef.current();
    document.addEventListener("scroll", onMove, true);
    window.addEventListener("resize", onMove);
    const viewport = window.visualViewport;
    viewport?.addEventListener("resize", onMove);
    viewport?.addEventListener("scroll", onMove);
    const Observer = globalThis.ResizeObserver;
    const observer = Observer ? new Observer(onMove) : null;
    if (anchorRef.current) observer?.observe(anchorRef.current);
    if (panelRef.current) observer?.observe(panelRef.current);
    return () => {
      document.removeEventListener("scroll", onMove, true);
      window.removeEventListener("resize", onMove);
      viewport?.removeEventListener("resize", onMove);
      viewport?.removeEventListener("scroll", onMove);
      observer?.disconnect();
    };
  }, [active, anchorRef, panelRef]);
  return style;
}

type Host =
  | { kind: "dialog"; node: HTMLElement }
  | {
      kind: "screen";
      guide: boolean;
      pixel: boolean;
      scheme: string | undefined;
    };

function readHost(anchor: HTMLElement): Host {
  const dialog = anchor.closest(".wb-dialog-layer");
  if (dialog instanceof HTMLElement) return { kind: "dialog", node: dialog };
  const workbench = anchor.closest(".workbench");
  return {
    kind: "screen",
    guide: Boolean(anchor.closest(".setup-guide")),
    pixel: Boolean(
      anchor.closest(".owner-editor") ||
        workbench?.getAttribute("data-wb-look") === "pixel",
    ),
    scheme: workbench?.getAttribute("data-wb-scheme") ?? undefined,
  };
}

function sameHost(current: Host | null, next: Host) {
  if (!current) return false;
  if (current.kind !== next.kind) return false;
  if (current.kind === "dialog" && next.kind === "dialog")
    return current.node === next.node;
  if (current.kind === "screen" && next.kind === "screen")
    return (
      current.guide === next.guide &&
      current.pixel === next.pixel &&
      current.scheme === next.scheme
    );
  return false;
}

type SurfaceProps = {
  open: boolean;
  anchorRef: { readonly current: HTMLElement | null };
  align?: "start" | "end";
  gap?: number;
  /** "anchor" matches the field. "content" keeps the panel's own width. */
  width: "anchor" | "content";
  /** Suggestion lists sit one layer above the popover that contains them. */
  layer?: "base" | "above";
  className?: string;
  panelRef?: RefObject<HTMLDivElement | null> | undefined;
  /** Runs after the panel is in the document, so focus can move into it. */
  onReady?: (() => void) | undefined;
  children: ReactNode;
} & Omit<HTMLAttributes<HTMLDivElement>, "children" | "className" | "style">;

// Draws a panel in a portal so an overflow or clip-path ancestor cannot cut
// it off, then keeps it inside the visual viewport.
export function AnchoredSurface({
  open,
  anchorRef,
  align = "start",
  gap = 4,
  width,
  layer = "base",
  className,
  panelRef: externalRef,
  onReady,
  children,
  ...rest
}: SurfaceProps) {
  const localRef = useRef<HTMLDivElement>(null);
  const panelRef = externalRef ?? localRef;
  const [host, setHost] = useState<Host | null>(null);
  const readyRef = useRef(onReady);
  readyRef.current = onReady;
  // A panel portaled inside another panel can commit before its anchor ref
  // is attached. A few frames is enough for that ref, and then the host stays.
  useLayoutEffect(() => {
    if (!open) {
      setHost(null);
      return;
    }
    let frame = 0;
    let tries = 0;
    const attach = () => {
      const anchor = anchorRef.current;
      if (!anchor) {
        if (tries < 8) {
          tries += 1;
          frame = requestAnimationFrame(attach);
        }
        return;
      }
      const next = readHost(anchor);
      setHost((current) => (sameHost(current, next) ? current : next));
    };
    attach();
    return () => cancelAnimationFrame(frame);
  }, [open, anchorRef]);
  const style = useOverlayStyle(
    open && host !== null,
    anchorRef,
    panelRef,
    align,
    gap,
    width,
  );
  const focused = useRef(false);
  useLayoutEffect(() => {
    if (!open) {
      focused.current = false;
      return;
    }
    // The first commit is hidden until it has been measured. Focusing then
    // does nothing, so wait until the panel is actually shown.
    if (focused.current || style.visibility !== "visible" || !panelRef.current)
      return;
    focused.current = true;
    readyRef.current?.();
  }, [open, style.visibility, panelRef]);
  if (!open || !host) return null;
  const panel = (
    <div ref={panelRef} className={className} style={style} {...rest}>
      {children}
    </div>
  );
  if (host.kind === "dialog") return createPortal(panel, host.node);
  const screen = host.guide
    ? "wb-overlay-root setup-guide workbench"
    : "wb-overlay-root workbench";
  return createPortal(
    <div
      className={screen}
      data-wb-look={host.pixel ? "pixel" : undefined}
      data-wb-scheme={host.scheme}
      data-layer={layer}
    >
      {panel}
    </div>,
    document.body,
  );
}
