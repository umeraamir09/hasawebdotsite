"use client";

import type { KeyboardEvent, ReactNode, RefObject } from "react";
import { AnchoredSurface } from "../anchored-overlay";
import { focusableWithin } from "./focus";
import { usePopup } from "./popup";
import "../pixel/pixel.css";
import "./workbench.css";

export type PopoverTriggerProps = {
  ref: RefObject<HTMLButtonElement | null>;
  onClick: () => void;
  onKeyDown: (event: KeyboardEvent) => void;
  "aria-expanded": boolean;
  "aria-controls": string | undefined;
  "aria-haspopup": "dialog";
};

type PopoverProps = {
  /** Names the popover panel for assistive technology. */
  label: string;
  /** Renders the control that opens the popover, usually a Button. */
  trigger: (props: PopoverTriggerProps) => ReactNode;
  children: ReactNode;
  align?: "start" | "end";
  /**
   * "auto" portals the panel and flips it above the trigger when the
   * viewport, or a fixed bar, cannot show it below. The default stays in
   * place under the trigger.
   */
  placement?: "auto" | undefined;
  open?: boolean | undefined;
  onOpenChange?: ((open: boolean) => void) | undefined;
  /** Picks the element that takes focus on open. The default is the first focusable one. */
  initialFocus?: ((panel: HTMLElement) => HTMLElement | null) | undefined;
};

/**
 * Popover (Figma 414:9500): a non-modal panel under its trigger. Opening moves
 * focus into it; Escape closes it and returns focus to the trigger; a click
 * or focus outside closes it.
 */
export function Popover({
  label,
  trigger,
  children,
  align = "end",
  placement,
  open: controlledOpen,
  onOpenChange,
  initialFocus,
}: PopoverProps) {
  const { open, setOpen, id, anchorRef, panelRef, triggerRef, closeOnEscape } =
    usePopup<HTMLDivElement>({
      open: controlledOpen,
      onOpenChange,
      focusOnOpen: (panel) =>
        (initialFocus?.(panel) ?? focusableWithin(panel)[0] ?? panel).focus(),
    });

  return (
    <span ref={anchorRef} className="wb-popover-anchor">
      {trigger({
        ref: triggerRef,
        onClick: () => setOpen(!open),
        onKeyDown: closeOnEscape,
        "aria-expanded": open,
        "aria-controls": open ? id : undefined,
        "aria-haspopup": "dialog",
      })}
      {open ? (
        placement === "auto" ? (
          <AnchoredSurface
            open
            anchorRef={triggerRef}
            align={align}
            gap={8}
            width="content"
            panelRef={panelRef}
            id={id}
            role="dialog"
            aria-label={label}
            tabIndex={-1}
            className="wb-popover"
            data-align={align}
            onKeyDown={closeOnEscape}
            onReady={() => {
              const panel = panelRef.current;
              if (panel)
                (
                  initialFocus?.(panel) ??
                  focusableWithin(panel)[0] ??
                  panel
                ).focus();
            }}
          >
            {children}
          </AnchoredSurface>
        ) : (
          <div
            ref={panelRef}
            id={id}
            role="dialog"
            aria-label={label}
            tabIndex={-1}
            className="wb-popover"
            data-align={align}
            onKeyDown={closeOnEscape}
          >
            {children}
          </div>
        )
      ) : null}
    </span>
  );
}
