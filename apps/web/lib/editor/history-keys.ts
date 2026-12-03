/** What a key press asks of the draft history, or null. */
export function historyKey(event: KeyboardEvent): "undo" | "redo" | null {
  if (
    event.defaultPrevented ||
    event.isComposing ||
    event.altKey ||
    !(event.metaKey || event.ctrlKey) ||
    event.key.toLowerCase() !== "z" ||
    editsText(event.target)
  )
    return null;
  return event.shiftKey ? "redo" : "undo";
}

// Native fields and Tiptap keep the browser's own undo.
export function editsText(target: EventTarget | null) {
  return (
    target instanceof Element &&
    Boolean(
      target.closest(
        "input, textarea, select, [contenteditable]:not([contenteditable=false]), [role=textbox]",
      ),
    )
  );
}
