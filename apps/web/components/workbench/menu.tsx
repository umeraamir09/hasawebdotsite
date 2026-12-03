"use client";

import {
  type ComponentProps,
  createContext,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
  useContext,
} from "react";
import { Glyph, type GlyphName } from "./icons";
import { usePopup } from "./popup";
import "../pixel/pixel.css";
import "./workbench.css";

export type MenuTriggerProps = {
  ref: RefObject<HTMLButtonElement | null>;
  onClick: () => void;
  onKeyDown: (event: KeyboardEvent) => void;
  "aria-expanded": boolean;
  "aria-controls": string | undefined;
  "aria-haspopup": "menu";
};

type MenuProps = {
  /** Names the menu for assistive technology. */
  label: string;
  /** Renders the control that opens the menu, usually an IconButton. */
  trigger: (props: MenuTriggerProps) => ReactNode;
  /** MenuItems. */
  children: ReactNode;
  align?: "start" | "end";
  open?: boolean | undefined;
  onOpenChange?: ((open: boolean) => void) | undefined;
};

const closeMenu = createContext<() => void>(() => {});

const ITEMS = "[role='menuitem']:not(:disabled)";

/**
 * Menu (Figma 611:665): a list of actions under its trigger. Opening moves
 * focus to the first item; the arrow keys, Home and End move between items;
 * choosing one closes the menu and returns focus to the trigger before the
 * item's action runs. Escape and Tab close it, and so does a click or focus
 * outside.
 */
export function Menu({
  label,
  trigger,
  children,
  align = "end",
  open: controlledOpen,
  onOpenChange,
}: MenuProps) {
  const { open, setOpen, id, anchorRef, panelRef, triggerRef, closeOnEscape } =
    usePopup<HTMLDivElement>({
      open: controlledOpen,
      onOpenChange,
      focusOnOpen: (panel) =>
        (panel.querySelector<HTMLElement>(ITEMS) ?? panel).focus(),
    });

  function close() {
    setOpen(false);
    triggerRef.current?.focus();
  }
  function onTriggerKeyDown(event: KeyboardEvent) {
    if (!open && event.key === "ArrowDown") {
      event.preventDefault();
      setOpen(true);
      return;
    }
    closeOnEscape(event);
  }
  function onPanelKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Tab") {
      setOpen(false);
      return;
    }
    const items = Array.from(
      event.currentTarget.querySelectorAll<HTMLElement>(ITEMS),
    );
    const at = items.indexOf(document.activeElement as HTMLElement);
    const next =
      event.key === "ArrowDown"
        ? items[(at + 1) % items.length]
        : event.key === "ArrowUp"
          ? items[(at <= 0 ? items.length : at) - 1]
          : event.key === "Home"
            ? items[0]
            : event.key === "End"
              ? items.at(-1)
              : undefined;
    if (!next) {
      closeOnEscape(event);
      return;
    }
    event.preventDefault();
    next.focus();
  }

  return (
    <span ref={anchorRef} className="wb-popover-anchor">
      {trigger({
        ref: triggerRef,
        onClick: () => setOpen(!open),
        onKeyDown: onTriggerKeyDown,
        "aria-expanded": open,
        "aria-controls": open ? id : undefined,
        "aria-haspopup": "menu",
      })}
      {open ? (
        <div
          ref={panelRef}
          id={id}
          role="menu"
          aria-label={label}
          tabIndex={-1}
          className="wb-menu"
          data-align={align}
          onKeyDown={onPanelKeyDown}
        >
          <closeMenu.Provider value={close}>{children}</closeMenu.Provider>
        </div>
      ) : null}
    </span>
  );
}

type MenuItemProps = Omit<
  ComponentProps<"button">,
  "onClick" | "role" | "type" | "tabIndex" | "children"
> & {
  /** The item's text, which is also its accessible name. */
  children: string;
  icon?: GlyphName | undefined;
  danger?: boolean | undefined;
  onSelect?: (() => void) | undefined;
};

/** MenuItem (Figma 611:662): default, lime on hover or focus, and danger. */
export function MenuItem({
  children,
  icon,
  danger,
  onSelect,
  className,
  ...props
}: MenuItemProps) {
  const close = useContext(closeMenu);
  return (
    <button
      {...props}
      type="button"
      role="menuitem"
      tabIndex={-1}
      className={className ? `wb-menu-item ${className}` : "wb-menu-item"}
      data-danger={danger ? "" : undefined}
      onClick={() => {
        close();
        onSelect?.();
      }}
    >
      {icon ? <Glyph name={icon} size={16} /> : null}
      {children}
    </button>
  );
}
