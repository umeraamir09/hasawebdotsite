// The editor's canvas: the private preview iframe, where the owner edits the
// plain text the portfolio shows (name, bio, location, project and work entry
// text, and text section titles).
const FRAME = "iframe.editor-canvas-frame";

export function canvasFrame(page) {
  return page.frameLocator(FRAME);
}

// A canvas field by its label, such as "Name", "Project title" or "Role",
// optionally inside one section. It matches only once the editor has made the
// canvas editable, so `fill` waits through a reload instead of failing. The
// contact form's own inputs are not canvas fields. Entries repeat labels, so
// pick one with `nth` or `filter`. Use `waitForCanvasField` for a read-only
// field.
export function canvasField(page, label, section) {
  const frame = canvasFrame(page);
  const scope = section
    ? frame.locator(`[data-component-id="${section}"]`)
    : frame.locator("body");
  return scope
    .getByRole("textbox", { name: label, exact: true })
    .and(frame.locator("[data-field][contenteditable]"));
}

// The first empty canvas field with this label, such as the title of a text
// section that was just added.
export function emptyCanvasField(page, label) {
  return canvasField(page, label).filter({ hasText: /^$/ }).first();
}

// The text a canvas field holds. An empty field shows only its placeholder.
export async function canvasText(field) {
  return (await field.textContent()) ?? "";
}

// Waits until focus is in the canvas field with this label, as after Add
// project or a publish checklist issue.
export async function waitForCanvasFocus(page, label) {
  await page.waitForFunction(
    ({ frame, label }) => {
      const active =
        document.querySelector(frame)?.contentDocument?.activeElement;
      return (
        active?.matches("[data-field]") &&
        active.getAttribute("aria-label") === label
      );
    },
    { frame: FRAME, label },
  );
}

// Waits until the `index`th canvas field with this label holds `text`, or,
// with `editable`, until the editor lets the owner type in it.
export async function waitForCanvasField(
  page,
  label,
  { text, editable, index = 0, timeout } = {},
) {
  await page.waitForFunction(
    ({ frame, label, text, editable, index }) => {
      const field = document
        .querySelector(frame)
        ?.contentDocument?.querySelectorAll(
          `[data-field][aria-label="${label}"]`,
        )[index];
      if (!field) return false;
      if (text !== undefined && field.textContent !== text) return false;
      if (
        editable !== undefined &&
        field.hasAttribute("contenteditable") !== editable
      )
        return false;
      return true;
    },
    { frame: FRAME, label, text, editable, index },
    timeout === undefined ? undefined : { timeout },
  );
}
