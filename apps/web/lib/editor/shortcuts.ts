import type { PreviewShortcut } from "@hasaweb/components/browser";
import { editsText } from "./history-keys";

export type { PreviewShortcut };

/**
 * What a key press asks of the editor, or null. Every shortcut but Escape
 * needs Ctrl/Cmd or Alt (WCAG 2.1.4). Text fields, the rich-text editor and
 * a handler that already took the key keep it.
 */
export function shortcutKey(event: KeyboardEvent): PreviewShortcut | null {
  if (event.defaultPrevented || event.isComposing || editsText(event.target))
    return null;
  const mod = event.metaKey || event.ctrlKey;
  if (!mod && !event.altKey && !event.shiftKey && event.key === "Escape")
    return "back";
  if (event.altKey && !mod && !event.shiftKey) {
    if (event.key === "ArrowUp") return "up";
    if (event.key === "ArrowDown") return "down";
    return null;
  }
  if (!mod || event.altKey) return null;
  const key = event.key.toLowerCase();
  if (event.shiftKey) return key === "m" ? "device" : null;
  switch (key) {
    case "1":
      return "build";
    case "2":
      return "style";
    case "3":
      return "share";
    case "k":
      return "add";
    case "enter":
      return "publish";
    case "/":
      return "help";
    default:
      return null;
  }
}

export type KeyCap = "mod" | "shift" | "alt" | string;
export const SHORTCUTS: readonly {
  label: string;
  keys: readonly KeyCap[];
}[] = [
  { label: "Build", keys: ["mod", "1"] },
  { label: "Style", keys: ["mod", "2"] },
  { label: "Share", keys: ["mod", "3"] },
  { label: "Add section", keys: ["mod", "K"] },
  { label: "Publish", keys: ["mod", "Enter"] },
  { label: "Desktop or mobile preview", keys: ["mod", "shift", "M"] },
  { label: "Keyboard shortcuts", keys: ["mod", "/"] },
  { label: "Back from a section", keys: ["Esc"] },
  { label: "Move section up", keys: ["alt", "↑"] },
  { label: "Move section down", keys: ["alt", "↓"] },
  { label: "Undo", keys: ["mod", "Z"] },
  { label: "Redo", keys: ["mod", "shift", "Z"] },
];

/** The cap text for a key on this platform: Cmd and Option on a Mac. */
export function keyCapLabel(key: KeyCap, apple: boolean) {
  if (key === "mod") return apple ? "Cmd" : "Ctrl";
  if (key === "alt") return apple ? "Option" : "Alt";
  if (key === "shift") return "Shift";
  return key;
}

export function isApplePlatform() {
  return (
    typeof navigator !== "undefined" &&
    /Mac|iPhone|iPad/.test(navigator.platform)
  );
}
