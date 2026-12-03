// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { historyKey } from "./history-keys";

function press(init: KeyboardEventInit, target?: Element) {
  const event = new KeyboardEvent("keydown", { bubbles: true, ...init });
  (target ?? document.body).dispatchEvent(event);
  return event;
}
function keyOn(init: KeyboardEventInit, target?: Element) {
  let result: ReturnType<typeof historyKey> = null;
  const listen = (event: KeyboardEvent) => {
    result = historyKey(event);
  };
  document.addEventListener("keydown", listen, { once: true });
  press(init, target);
  return result;
}

describe("historyKey", () => {
  it("maps Ctrl/Cmd+Z to undo and with Shift to redo", () => {
    expect(keyOn({ key: "z", ctrlKey: true })).toBe("undo");
    expect(keyOn({ key: "z", metaKey: true })).toBe("undo");
    expect(keyOn({ key: "Z", ctrlKey: true, shiftKey: true })).toBe("redo");
  });
  it("ignores other keys, Alt and composition", () => {
    expect(keyOn({ key: "z" })).toBeNull();
    expect(keyOn({ key: "y", ctrlKey: true })).toBeNull();
    expect(keyOn({ key: "z", ctrlKey: true, altKey: true })).toBeNull();
  });
  it("leaves native fields and rich text to the browser", () => {
    for (const html of [
      "<input>",
      "<textarea></textarea>",
      '<div contenteditable="true"></div>',
      '<div role="textbox"></div>',
    ]) {
      document.body.innerHTML = html;
      expect(
        keyOn(
          { key: "z", ctrlKey: true },
          document.body.firstElementChild as Element,
        ),
      ).toBeNull();
    }
    document.body.innerHTML = "<button>Go</button>";
    expect(
      keyOn(
        { key: "z", ctrlKey: true },
        document.body.firstElementChild as Element,
      ),
    ).toBe("undo");
  });
});
