// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { keyCapLabel, SHORTCUTS, shortcutKey } from "./shortcuts";

function keyOn(init: KeyboardEventInit, target?: Element) {
  let result: ReturnType<typeof shortcutKey> = null;
  const listen = (event: KeyboardEvent) => {
    result = shortcutKey(event);
  };
  document.addEventListener("keydown", listen, { once: true });
  (target ?? document.body).dispatchEvent(
    new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...init }),
  );
  return result;
}

describe("shortcutKey", () => {
  it("maps Ctrl and Cmd combinations to editor commands", () => {
    for (const mod of [{ ctrlKey: true }, { metaKey: true }]) {
      expect(keyOn({ key: "1", ...mod })).toBe("build");
      expect(keyOn({ key: "2", ...mod })).toBe("style");
      expect(keyOn({ key: "3", ...mod })).toBe("share");
      expect(keyOn({ key: "k", ...mod })).toBe("add");
      expect(keyOn({ key: "K", ...mod })).toBe("add");
      expect(keyOn({ key: "Enter", ...mod })).toBe("publish");
      expect(keyOn({ key: "/", ...mod })).toBe("help");
      expect(keyOn({ key: "M", shiftKey: true, ...mod })).toBe("device");
    }
  });
  it("maps Escape and Alt with the arrows", () => {
    expect(keyOn({ key: "Escape" })).toBe("back");
    expect(keyOn({ key: "ArrowUp", altKey: true })).toBe("up");
    expect(keyOn({ key: "ArrowDown", altKey: true })).toBe("down");
  });
  it("needs a modifier for everything but Escape", () => {
    for (const key of ["1", "k", "Enter", "/", "m", "ArrowUp"])
      expect(keyOn({ key })).toBeNull();
  });
  it("ignores other combinations", () => {
    expect(keyOn({ key: "m", ctrlKey: true })).toBeNull();
    expect(keyOn({ key: "1", ctrlKey: true, shiftKey: true })).toBeNull();
    expect(keyOn({ key: "k", ctrlKey: true, altKey: true })).toBeNull();
    expect(keyOn({ key: "ArrowUp", altKey: true, shiftKey: true })).toBeNull();
    expect(keyOn({ key: "Escape", ctrlKey: true })).toBeNull();
    expect(keyOn({ key: "z", ctrlKey: true })).toBeNull();
  });
  it("leaves fields and rich text their keys", () => {
    for (const html of [
      "<input>",
      "<textarea></textarea>",
      '<div contenteditable="true"></div>',
      '<div role="textbox"></div>',
    ]) {
      document.body.innerHTML = html;
      const field = document.body.firstElementChild as Element;
      expect(keyOn({ key: "Enter", ctrlKey: true }, field)).toBeNull();
      expect(keyOn({ key: "Escape" }, field)).toBeNull();
    }
    document.body.innerHTML = "<button>Go</button>";
    expect(
      keyOn(
        { key: "k", ctrlKey: true },
        document.body.firstElementChild as Element,
      ),
    ).toBe("add");
  });
  it("leaves a key a handler already took", () => {
    let result: ReturnType<typeof shortcutKey> = "add";
    document.addEventListener(
      "keydown",
      (event) => {
        event.preventDefault();
        result = shortcutKey(event);
      },
      { once: true },
    );
    document.body.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "Escape",
        bubbles: true,
        cancelable: true,
      }),
    );
    expect(result).toBeNull();
  });
});

describe("key caps", () => {
  it("names the platform modifiers", () => {
    expect(keyCapLabel("mod", true)).toBe("Cmd");
    expect(keyCapLabel("mod", false)).toBe("Ctrl");
    expect(keyCapLabel("alt", true)).toBe("Option");
    expect(keyCapLabel("alt", false)).toBe("Alt");
  });
  it("lists every shortcut once", () => {
    const labels = SHORTCUTS.map((item) => item.label);
    expect(new Set(labels).size).toBe(labels.length);
  });
});
