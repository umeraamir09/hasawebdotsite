"use client";

import {
  type KeyboardEvent,
  useEffect,
  useEffectEvent,
  useId,
  useRef,
  useState,
} from "react";

type PopupOptions<Panel extends HTMLElement> = {
  open?: boolean | undefined;
  onOpenChange?: ((open: boolean) => void) | undefined;
  /** Moves focus into the panel when it opens. */
  focusOnOpen: (panel: Panel) => void;
};

/**
 * The open state and dismissal that Popover and Menu share: Escape closes the
 * panel and returns focus to the trigger, and a pointer or focus outside the
 * anchor closes it.
 */
export function usePopup<Panel extends HTMLElement>({
  open: controlledOpen,
  onOpenChange,
  focusOnOpen,
}: PopupOptions<Panel>) {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false);
  const open = controlledOpen ?? uncontrolledOpen;
  const id = useId();
  const anchorRef = useRef<HTMLSpanElement>(null);
  const panelRef = useRef<Panel>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  function setOpen(next: boolean) {
    if (controlledOpen === undefined) setUncontrolledOpen(next);
    onOpenChange?.(next);
  }
  function closeOnEscape(event: KeyboardEvent) {
    if (!open || event.key !== "Escape") return;
    event.stopPropagation();
    setOpen(false);
    triggerRef.current?.focus();
  }
  const closeFromOutside = useEffectEvent((target: EventTarget | null) => {
    if (!insidePopup(target, anchorRef.current, panelRef.current))
      setOpen(false);
  });
  const focusInto = useEffectEvent(focusOnOpen);

  useEffect(() => {
    if (!open) return;
    if (panelRef.current) focusInto(panelRef.current);
    const onOutside = (event: Event) => closeFromOutside(event.target);
    document.addEventListener("pointerdown", onOutside);
    document.addEventListener("focusin", onOutside);
    return () => {
      document.removeEventListener("pointerdown", onOutside);
      document.removeEventListener("focusin", onOutside);
    };
  }, [open]);

  return {
    open,
    setOpen,
    id,
    anchorRef,
    panelRef,
    triggerRef,
    closeOnEscape,
  };
}

// A portaled panel is not a DOM child of its anchor. A portaled suggestion
// list is not a child of the panel either; the combobox inside the popup
// points at it with aria-controls.
function insidePopup(
  target: EventTarget | null,
  anchor: HTMLElement | null,
  panel: HTMLElement | null,
) {
  if (!(target instanceof Node)) return false;
  if (anchor?.contains(target) || panel?.contains(target)) return true;
  if (!(target instanceof Element)) return false;
  const overlay = target.closest("[data-anchored-overlay]");
  if (!(overlay instanceof HTMLElement) || overlay.id === "") return false;
  const owner = document.querySelector(
    `[aria-controls~="${CSS.escape(overlay.id)}"]`,
  );
  return Boolean(owner && (anchor?.contains(owner) || panel?.contains(owner)));
}
