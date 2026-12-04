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

// A text section's body in the canvas, as the editor the owner types in. The
// canvas loads its rich text editor when a body first takes focus, so this
// clicks the body's static view first when the editor is not there yet.
// `section` is a component id; `nth` picks among bodies without one.
export async function canvasBody(page, { section, nth = 0 } = {}) {
  const frame = canvasFrame(page);
  const slot = (
    section
      ? frame.locator(`[data-component-id="${section}"] [data-rich-field]`)
      : frame.locator("[data-rich-field]")
  ).nth(nth);
  const editor = slot.locator('[data-rich-editor][contenteditable="true"]');
  const view = slot.locator("[data-rich-view]");
  await slot.waitFor();
  if (await view.isVisible()) await view.click();
  await editor.waitFor();
  // The editor takes the static view's place: the body shows once.
  await view.waitFor({ state: "hidden" });
  return editor;
}

// The canvas format toolbar, shown while a body has focus.
export function canvasToolbar(page) {
  return canvasFrame(page).getByRole("toolbar", { name: "Text formatting" });
}

// Pastes clipboard data into the focused canvas body.
export async function pasteIntoCanvas(editor, data) {
  await editor.evaluate((node, data) => {
    node.focus();
    const clipboardData = new DataTransfer();
    for (const [type, value] of Object.entries(data))
      clipboardData.setData(type, value);
    node.dispatchEvent(
      new ClipboardEvent("paste", {
        clipboardData,
        bubbles: true,
        cancelable: true,
      }),
    );
  }, data);
}

// Opens a project's case study page in the canvas from its row in the
// Build panel, adding the case study if the project has none. Returns the
// panel that replaces the section fields while the page is open.
export async function openCaseStudy(page, project) {
  await project
    .getByRole("button", { name: "Write case study", exact: true })
    .click();
  const panel = caseStudyPanel(page);
  await panel.waitFor();
  return panel;
}

export function caseStudyPanel(page) {
  return page.locator(".case-study-panel");
}

// The case study's address, as its panel shows it.
export function caseStudyPath(page) {
  return caseStudyPanel(page)
    .locator("[data-case-study-path]")
    .getAttribute("data-case-study-path");
}

// Back from a case study page to the portfolio and its project rows.
export async function leaveCaseStudy(page) {
  await caseStudyPanel(page)
    .getByRole("button", { name: "Back to portfolio", exact: true })
    .click();
  await caseStudyPanel(page).waitFor({ state: "detached" });
}

// Drops (or pastes) an image file on a case study body in the canvas and
// waits until the uploaded image shows. `bytes` is the file's content.
export async function addCanvasImage(
  editor,
  bytes,
  { via = "drop", name = "case.png" } = {},
) {
  const before = await editor.locator("figure img").count();
  await editor.evaluate(
    async (node, { bytes, via, name }) => {
      node.focus();
      const data = new DataTransfer();
      data.items.add(
        new File([new Uint8Array(bytes)], name, { type: "image/png" }),
      );
      if (via === "paste") {
        node.dispatchEvent(
          new ClipboardEvent("paste", {
            clipboardData: data,
            bubbles: true,
            cancelable: true,
          }),
        );
        return;
      }
      // Drop below the last block, so the image goes at the end.
      const last = node.lastElementChild ?? node;
      const box = last.getBoundingClientRect();
      node.dispatchEvent(
        new DragEvent("drop", {
          dataTransfer: data,
          clientX: box.left + 4,
          clientY: box.bottom - 2,
          bubbles: true,
          cancelable: true,
        }),
      );
    },
    { bytes: [...bytes], via, name },
  );
  await editor.locator("figure img").nth(before).waitFor({ timeout: 60000 });
  return editor.locator("figure").nth(before);
}

// Selects a figure in a case study body and sets its description, which is
// also its caption.
export async function describeCanvasImage(page, figure, alt) {
  await figure.click();
  const field = canvasFrame(page).getByLabel("Image description", {
    exact: true,
  });
  await field.fill(alt);
  await figure.locator("figcaption").filter({ hasText: alt }).waitFor();
}
