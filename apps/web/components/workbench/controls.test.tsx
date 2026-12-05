// @vitest-environment jsdom
import { act, type ReactNode, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  Area,
  Button,
  Checkbox,
  Chip,
  Dialog,
  Field,
  FilterChip,
  IconButton,
  Menu,
  MenuItem,
  Popover,
  Progress,
  SectionRow,
  SegmentedControl,
  Select,
  StatusPill,
  Toggle,
} from "./index";

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | undefined;
let host: HTMLElement | undefined;
afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  root = undefined;
  host = undefined;
});

function render(node: ReactNode) {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  act(() => root?.render(node));
  return host;
}
function key(
  target: Element | null,
  name: string,
  init: KeyboardEventInit = {},
) {
  if (!target) throw new Error(`No target for ${name}`);
  act(() => {
    target.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: name,
        bubbles: true,
        cancelable: true,
        ...init,
      }),
    );
  });
}
function click(target: Element | null) {
  if (!(target instanceof HTMLElement)) throw new Error("No click target");
  act(() => target.click());
}
function byRole(role: string, name?: string): HTMLElement {
  const found = [
    ...document.querySelectorAll<HTMLElement>(`[role="${role}"], ${role}`),
  ].find(
    (element) =>
      name === undefined ||
      element.getAttribute("aria-label") === name ||
      element.textContent?.trim() === name,
  );
  if (!found) throw new Error(`No ${role} named ${name}`);
  return found;
}
const active = () => document.activeElement;
function twoButtons(view: HTMLElement) {
  const [first, second, ...rest] = view.querySelectorAll("button");
  if (!first || !second || rest.length > 0)
    throw new Error("Expected two buttons");
  return [first, second] as const;
}

describe("Button and IconButton", () => {
  it("are native buttons in the tab order that never submit by default", () => {
    const onClick = vi.fn();
    const view = render(
      <>
        <Button kind="primary" icon="plus" onClick={onClick}>
          Add section
        </Button>
        <IconButton icon="more" label="More actions" />
      </>,
    );
    const [button, iconButton] = twoButtons(view);
    expect(button.type).toBe("button");
    expect(button.tabIndex).toBe(0);
    expect(button.dataset.kind).toBe("primary");
    click(button);
    expect(onClick).toHaveBeenCalledOnce();
    expect(iconButton.getAttribute("aria-label")).toBe("More actions");
    expect(iconButton.querySelector("svg")?.getAttribute("aria-hidden")).toBe(
      "true",
    );
  });

  it("offers the pixel kinds and shows a pixel glyph where one exists", () => {
    const view = render(
      <>
        <Button kind="accent" icon="plus">
          Publish
        </Button>
        <Button kind="outline">Copy link</Button>
        <IconButton icon="more" label="More" kind="outline" />
      </>,
    );
    expect(
      [...view.querySelectorAll("button")].map((button) => button.dataset.kind),
    ).toEqual(["accent", "outline", "outline"]);
    expect(view.querySelector(".wb-pixel-icon")).toBeTruthy();
    expect(view.querySelector('[aria-label="More"] .wb-pixel-icon')).toBeNull();
  });

  it("does not act while disabled", () => {
    const onClick = vi.fn();
    const view = render(
      <Button disabled onClick={onClick}>
        Publish
      </Button>,
    );
    click(view.querySelector("button"));
    expect(onClick).not.toHaveBeenCalled();
  });
});

describe("Toggle", () => {
  it("is a switch that reports and flips its state", () => {
    function Harness() {
      const [on, setOn] = useState(false);
      return (
        <Toggle aria-label="Face reveal" checked={on} onCheckedChange={setOn} />
      );
    }
    render(<Harness />);
    const toggle = byRole("switch", "Face reveal");
    expect(toggle.tagName).toBe("BUTTON");
    expect(toggle.getAttribute("aria-checked")).toBe("false");
    click(toggle);
    expect(toggle.getAttribute("aria-checked")).toBe("true");
  });
});

describe("Checkbox", () => {
  it("is a native checkbox named by its visible label", () => {
    function Harness() {
      const [on, setOn] = useState(false);
      return (
        <Checkbox checked={on} onCheckedChange={setOn}>
          I currently work here
        </Checkbox>
      );
    }
    const view = render(<Harness />);
    const input = view.querySelector("input");
    expect(input?.type).toBe("checkbox");
    expect(view.querySelector("label")?.control).toBe(input);
    expect(view.querySelector("label")?.textContent).toBe(
      "I currently work here",
    );
    click(view.querySelector("label"));
    expect(input?.checked).toBe(true);
    expect(view.querySelector(".wb-checkbox-mark svg")).not.toBeNull();
  });

  it("takes an aria-label when it has no visible label", () => {
    const onCheckedChange = vi.fn();
    const view = render(
      <Checkbox
        aria-label="Select React"
        checked={false}
        disabled
        onCheckedChange={onCheckedChange}
      />,
    );
    const input = view.querySelector("input");
    expect(input?.getAttribute("aria-label")).toBe("Select React");
    expect(view.querySelector("label")).toBeNull();
    click(input);
    expect(onCheckedChange).not.toHaveBeenCalled();
  });
});

describe("Select", () => {
  it("labels a native select and announces an error", () => {
    const onChange = vi.fn();
    const view = render(
      <Select label="Time zone" value="" error="Pick one" onChange={onChange}>
        <option value="">None</option>
        <option value="Europe/Berlin">Europe/Berlin</option>
      </Select>,
    );
    const select = view.querySelector("select");
    expect(view.querySelector("label")?.control).toBe(select);
    expect(view.querySelector("label")?.textContent).toBe("Time zone");
    expect(select?.getAttribute("aria-invalid")).toBe("true");
    const described = select?.getAttribute("aria-describedby") ?? "";
    expect(document.getElementById(described)?.textContent).toBe("Pick one");
  });

  it("keeps a hidden label as the accessible name", () => {
    const view = render(
      <Select
        label="Move selected skills"
        hideLabel
        value=""
        onChange={() => {}}
      >
        <option value="">Set category</option>
      </Select>,
    );
    const label = view.querySelector("label");
    expect(label?.className).toBe("wb-visually-hidden");
    expect(label?.control).toBe(view.querySelector("select"));
  });
});

describe("Field and Area", () => {
  it("labels the input and announces an error", () => {
    const view = render(
      <Field label="Address" trail=".hasaweb.site" error="Taken" />,
    );
    const input = view.querySelector("input");
    expect(view.querySelector("label")?.control).toBe(input);
    expect(input?.getAttribute("aria-invalid")).toBe("true");
    const described = input?.getAttribute("aria-describedby") ?? "";
    expect(document.getElementById(described)?.textContent).toBe("Taken");
  });

  it("shows the live character count", () => {
    function Harness() {
      const [bio, setBio] = useState("Hi");
      return (
        <Area
          label="Bio"
          value={bio}
          maxLength={160}
          onChange={(event) => setBio(event.target.value)}
        />
      );
    }
    const view = render(<Harness />);
    const area = view.querySelector("textarea");
    const counter = document.getElementById(
      area?.getAttribute("aria-describedby") ?? "",
    );
    expect(counter?.textContent).toBe("2/160");
    act(() => {
      if (!area) return;
      Object.getOwnPropertyDescriptor(
        HTMLTextAreaElement.prototype,
        "value",
      )?.set?.call(area, "Hello");
      area.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(counter?.textContent).toBe("5/160");
  });

  it("hides the count while an empty area shows its placeholder", () => {
    const view = render(
      <Area
        label="Description"
        value=""
        placeholder="I build tools."
        maxLength={160}
        onChange={() => {}}
      />,
    );
    expect(view.querySelector(".wb-field-counter")).toBeNull();
    expect(
      view.querySelector("textarea")?.hasAttribute("aria-describedby"),
    ).toBe(false);
  });
});

describe("Chip, FilterChip, StatusPill and SectionRow", () => {
  it("names the chip's remove button and calls it", () => {
    const onRemove = vi.fn();
    render(<Chip label="TypeScript" onRemove={onRemove} />);
    click(byRole("button", "Remove TypeScript"));
    expect(onRemove).toHaveBeenCalledOnce();
  });

  it("exposes filter selection as a pressed state", () => {
    const view = render(
      <>
        <FilterChip selected>All</FilterChip>
        <FilterChip selected={false}>Animals</FilterChip>
      </>,
    );
    expect(
      [...view.querySelectorAll("button")].map((button) =>
        button.getAttribute("aria-pressed"),
      ),
    ).toEqual(["true", "false"]);
  });

  it("adds a check to a selected filter chip so lime is not the only cue", () => {
    const view = render(
      <>
        <FilterChip selected>All</FilterChip>
        <FilterChip selected={false}>Animals</FilterChip>
      </>,
    );
    const [selected, plain] = twoButtons(view);
    expect(selected.querySelector("svg")).toBeTruthy();
    expect(plain.querySelector("svg")).toBeNull();
    expect(selected.textContent).toBe("All");
  });

  it("states the status in its label", () => {
    const view = render(<StatusPill status="live">Live</StatusPill>);
    expect(view.textContent).toBe("Live");
    expect(
      view.querySelector("[data-status]")?.getAttribute("data-status"),
    ).toBe("live");
  });

  it("marks the selected row and reads its issue", () => {
    const view = render(
      <>
        <SectionRow name="Projects" icon="grid" meta={3} selected />
        <SectionRow
          name="Contact"
          icon="grid"
          issueLabel="Needs an email address"
        />
      </>,
    );
    const [projects, contact] = twoButtons(view);
    expect(projects.getAttribute("aria-current")).toBe("true");
    expect(contact.hasAttribute("aria-current")).toBe(false);
    expect(contact.textContent).toContain("Needs an email address");
    expect(projects.querySelector("svg")?.getAttribute("aria-hidden")).toBe(
      "true",
    );
  });

  it("shows a sprite, a dragging lift and a decorative eye", () => {
    const view = render(
      <SectionRow
        name="Projects"
        icon="grid"
        sprite="/landing/town/s_box.webp"
        trail="eye"
        dragging
      />,
    );
    const row = view.querySelector("button");
    expect(row?.hasAttribute("data-dragging")).toBe(true);
    const sprite = row?.querySelector("img");
    expect(sprite?.getAttribute("src")).toBe("/landing/town/s_box.webp");
    expect(sprite?.getAttribute("alt")).toBe("");
    expect(row?.querySelectorAll("button")).toHaveLength(0);
    expect(row?.textContent).toBe("Projects");
  });
});

describe("Progress", () => {
  it("is a progress bar with a spoken value and one segment per step", () => {
    const view = render(<Progress label="Setup" value={2} max={5} />);
    const bar = byRole("progressbar", "Setup");
    expect(bar.getAttribute("aria-valuenow")).toBe("2");
    expect(bar.getAttribute("aria-valuemax")).toBe("5");
    expect(bar.getAttribute("aria-valuetext")).toBe("2 of 5");
    expect(
      [...view.querySelectorAll("[data-state], .wb-progress-segment")].map(
        (segment) => segment.getAttribute("data-state"),
      ),
    ).toEqual(["done", "done", "current", null, null]);
  });
});

describe("SegmentedControl", () => {
  function Harness({
    onChange,
    locked = false,
  }: {
    onChange?: (value: string) => void;
    locked?: boolean;
  }) {
    const [mode, setMode] = useState(locked ? "light" : "system");
    return (
      <SegmentedControl
        label="Mode"
        value={mode}
        onChange={(value) => {
          onChange?.(value);
          setMode(value);
        }}
        options={[
          { value: "light", label: "Light", icon: "sun" },
          { value: "dark", label: "Dark", icon: "moon" },
          {
            value: "system",
            label: "System",
            icon: "monitor",
            disabled: locked,
          },
        ]}
      />
    );
  }
  const radios = () => [...document.querySelectorAll('[role="radio"]')];
  const checked = () =>
    radios().find((radio) => radio.getAttribute("aria-checked") === "true")
      ?.textContent;

  it("puts only the selected segment in the tab order", () => {
    render(<Harness />);
    expect(byRole("radiogroup", "Mode")).toBeTruthy();
    expect(radios().map((radio) => (radio as HTMLElement).tabIndex)).toEqual([
      -1, -1, 0,
    ]);
  });

  it("moves and selects with arrow keys, wrapping at both ends", () => {
    render(<Harness />);
    const group = byRole("radiogroup", "Mode");
    (radios()[2] as HTMLElement).focus();
    key(active(), "ArrowRight");
    expect(checked()).toBe("Light");
    expect(active()).toBe(radios()[0]);
    key(active(), "ArrowLeft");
    expect(checked()).toBe("System");
    key(active(), "ArrowUp");
    expect(checked()).toBe("Dark");
    key(active(), "ArrowDown");
    expect(checked()).toBe("System");
    key(group, "Home");
    expect(checked()).toBe("Light");
    key(group, "End");
    expect(checked()).toBe("System");
    expect(active()).toBe(radios()[2]);
  });

  it("ignores other keys and does not report an unchanged value", () => {
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);
    (radios()[2] as HTMLElement).focus();
    key(active(), "a");
    key(active(), "End");
    click(radios()[2] ?? null);
    expect(onChange).not.toHaveBeenCalled();
  });

  it("skips a disabled segment with the keyboard and the pointer", () => {
    const onChange = vi.fn();
    render(<Harness locked onChange={onChange} />);
    const group = byRole("radiogroup", "Mode");
    expect((radios()[2] as HTMLButtonElement).disabled).toBe(true);
    (radios()[0] as HTMLElement).focus();
    key(active(), "ArrowRight");
    expect(checked()).toBe("Dark");
    key(active(), "ArrowRight");
    expect(checked()).toBe("Light");
    key(active(), "ArrowLeft");
    expect(checked()).toBe("Dark");
    key(group, "End");
    expect(checked()).toBe("Dark");
    click(radios()[2] ?? null);
    expect(checked()).toBe("Dark");
    expect(onChange.mock.calls.map(([value]) => value)).toEqual([
      "dark",
      "light",
      "dark",
    ]);
  });

  it("keeps icon-only segments named", () => {
    render(
      <SegmentedControl
        label="Preview size"
        size="s"
        value="desktop"
        onChange={() => {}}
        options={[
          { value: "desktop", label: "Desktop", icon: "monitor" },
          { value: "mobile", label: "Mobile", icon: "phone" },
        ]}
      />,
    );
    expect(radios().map((radio) => radio.textContent)).toEqual([
      "Desktop",
      "Mobile",
    ]);
  });
});

describe("Popover", () => {
  function Harness() {
    return (
      <>
        <button type="button">Outside</button>
        <Popover
          label="Publish checklist"
          trigger={(props) => <Button {...props}>Publish</Button>}
        >
          <Button>Fix contact</Button>
          <Button kind="primary">Publish now</Button>
        </Popover>
      </>
    );
  }

  it("opens with focus inside and closes on Escape back to the trigger", () => {
    render(<Harness />);
    const trigger = byRole("button", "Publish");
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    trigger.focus();
    click(trigger);
    const panel = byRole("dialog", "Publish checklist");
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    expect(trigger.getAttribute("aria-controls")).toBe(panel.id);
    expect(active()?.textContent).toBe("Fix contact");
    key(active(), "Escape");
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(active()).toBe(trigger);

    click(trigger);
    act(() => trigger.focus());
    key(trigger, "Escape");
    expect(document.querySelector('[role="dialog"]')).toBeNull();
  });

  it("closes when the pointer or focus goes elsewhere", () => {
    render(<Harness />);
    const trigger = byRole("button", "Publish");
    click(trigger);
    act(() => {
      document.body.dispatchEvent(new Event("pointerdown", { bubbles: true }));
    });
    expect(document.querySelector('[role="dialog"]')).toBeNull();

    click(trigger);
    act(() => byRole("button", "Outside").focus());
    expect(document.querySelector('[role="dialog"]')).toBeNull();
  });

  it("stays open for a pointer inside it", () => {
    render(<Harness />);
    click(byRole("button", "Publish"));
    act(() => {
      byRole("button", "Fix contact").dispatchEvent(
        new Event("pointerdown", { bubbles: true }),
      );
    });
    expect(byRole("dialog", "Publish checklist")).toBeTruthy();
  });

  it("ports an auto panel outside a clipping parent", () => {
    const rect = {
      x: 40,
      y: 200,
      top: 200,
      right: 180,
      bottom: 244,
      left: 40,
      width: 140,
      height: 44,
      toJSON() {
        return {};
      },
    };
    const original = HTMLElement.prototype.getBoundingClientRect;
    HTMLElement.prototype.getBoundingClientRect = () => rect;
    try {
      render(
        <div className="workbench">
          <div data-clip="" style={{ overflow: "hidden" }}>
            <Popover
              label="Technologies"
              placement="auto"
              align="start"
              trigger={(props) => <Button {...props}>Technologies</Button>}
            >
              <Button>Add one</Button>
            </Popover>
          </div>
        </div>,
      );
      click(byRole("button", "Technologies"));
      const panel = byRole("dialog", "Technologies");
      const clip = document.querySelector("[data-clip]");
      expect(clip?.contains(panel)).toBe(false);
      expect(panel.closest(".wb-overlay-root")).toBeTruthy();
      expect(panel.style.visibility).toBe("visible");
      expect(active()).toBe(byRole("button", "Add one"));
    } finally {
      HTMLElement.prototype.getBoundingClientRect = original;
    }
  });
});

describe("Menu", () => {
  function Harness({ onSelect }: { onSelect?: () => void }) {
    return (
      <>
        <button type="button">Outside</button>
        <Menu
          label="Section actions"
          trigger={(props) => (
            <IconButton {...props} icon="more" label="Section actions" />
          )}
        >
          <MenuItem icon="pencil">Rename</MenuItem>
          <MenuItem icon="eye" onSelect={onSelect}>
            Hide
          </MenuItem>
          <MenuItem icon="trash" danger>
            Delete
          </MenuItem>
        </Menu>
      </>
    );
  }
  const trigger = () => byRole("button", "Section actions");
  const items = () =>
    [...document.querySelectorAll('[role="menuitem"]')].map((item) =>
      item.textContent?.trim(),
    );

  it("opens as a menu with focus on the first item", () => {
    render(<Harness />);
    expect(trigger().getAttribute("aria-haspopup")).toBe("menu");
    trigger().focus();
    click(trigger());
    const menu = document.querySelector('[role="menu"]');
    expect(menu?.getAttribute("aria-label")).toBe("Section actions");
    expect(trigger().getAttribute("aria-expanded")).toBe("true");
    expect(trigger().getAttribute("aria-controls")).toBe(menu?.id);
    expect(items()).toEqual(["Rename", "Hide", "Delete"]);
    expect(active()?.textContent).toBe("Rename");
    expect(
      [...document.querySelectorAll('[role="menuitem"]')].every(
        (item) => (item as HTMLElement).tabIndex === -1,
      ),
    ).toBe(true);
  });

  it("opens from the trigger with ArrowDown", () => {
    render(<Harness />);
    trigger().focus();
    key(trigger(), "ArrowDown");
    expect(document.querySelector('[role="menu"]')).toBeTruthy();
    expect(active()?.textContent).toBe("Rename");
  });

  it("moves with the arrow keys, Home and End, wrapping at both ends", () => {
    render(<Harness />);
    click(trigger());
    key(active(), "ArrowDown");
    expect(active()?.textContent).toBe("Hide");
    key(active(), "End");
    expect(active()?.textContent).toBe("Delete");
    key(active(), "ArrowDown");
    expect(active()?.textContent).toBe("Rename");
    key(active(), "ArrowUp");
    expect(active()?.textContent).toBe("Delete");
    key(active(), "Home");
    expect(active()?.textContent).toBe("Rename");
  });

  it("closes on Escape back to the trigger, and on Tab", () => {
    render(<Harness />);
    trigger().focus();
    click(trigger());
    key(active(), "Escape");
    expect(document.querySelector('[role="menu"]')).toBeNull();
    expect(active()).toBe(trigger());

    click(trigger());
    key(active(), "Tab");
    expect(document.querySelector('[role="menu"]')).toBeNull();
  });

  it("closes on a click or focus outside", () => {
    render(<Harness />);
    click(trigger());
    act(() => byRole("button", "Outside").focus());
    expect(document.querySelector('[role="menu"]')).toBeNull();
  });

  it("closes and returns focus to the trigger before the item acts", () => {
    let focusedWhenSelected: Element | null = null;
    render(
      <Harness
        onSelect={() => {
          focusedWhenSelected = active();
        }}
      />,
    );
    trigger().focus();
    click(trigger());
    key(active(), "ArrowDown");
    click(active());
    expect(document.querySelector('[role="menu"]')).toBeNull();
    expect(focusedWhenSelected).toBe(trigger());
  });

  it("names each item by its text and marks danger", () => {
    render(<Harness />);
    click(trigger());
    expect(byRole("menuitem", "Delete").hasAttribute("data-danger")).toBe(true);
    expect(byRole("menuitem", "Rename").hasAttribute("data-danger")).toBe(
      false,
    );
  });
});

describe("Dialog", () => {
  function Harness({ onClose }: { onClose?: () => void }) {
    const [open, setOpen] = useState(false);
    return (
      <div data-wb-scheme="dark">
        <Button onClick={() => setOpen(true)}>Decoration</Button>
        <button type="button">Behind</button>
        <Dialog
          open={open}
          title="Decoration"
          onClose={() => {
            onClose?.();
            setOpen(false);
          }}
        >
          <Button>Cat</Button>
          <Button>Hands</Button>
        </Dialog>
      </div>
    );
  }
  function open() {
    const trigger = byRole("button", "Decoration");
    trigger.focus();
    click(trigger);
    return trigger;
  }

  it("is a labelled modal that takes focus into its content", () => {
    render(<Harness />);
    open();
    const dialog = byRole("dialog");
    expect(dialog.getAttribute("aria-modal")).toBe("true");
    expect(
      document.getElementById(dialog.getAttribute("aria-labelledby") ?? "")
        ?.textContent,
    ).toBe("Decoration");
    expect(active()?.textContent).toBe("Cat");
    expect(
      dialog.closest("[data-wb-scheme]")?.getAttribute("data-wb-scheme"),
    ).toBe("dark");
    // The layer is outside the editor's root, so it asks for the pixel remap.
    expect(dialog.closest("[data-wb-look]")?.getAttribute("data-wb-look")).toBe(
      "pixel",
    );
    expect(document.documentElement.classList).toContain("wb-scroll-lock");
  });

  it("traps Tab and Shift+Tab inside", () => {
    render(<Harness />);
    open();
    const close = byRole("button", "Close");
    const hands = byRole("button", "Hands");
    act(() => hands.focus());
    key(active(), "Tab");
    expect(active()).toBe(close);
    key(active(), "Tab", { shiftKey: true });
    expect(active()).toBe(hands);
  });

  it("pulls focus back if it lands behind the dialog", () => {
    render(<Harness />);
    open();
    act(() => byRole("button", "Behind").focus());
    expect(byRole("dialog").contains(active())).toBe(true);
  });

  it("closes on Escape and returns focus to the trigger", () => {
    const onClose = vi.fn();
    render(<Harness onClose={onClose} />);
    const trigger = open();
    key(active(), "Escape");
    expect(onClose).toHaveBeenCalledOnce();
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(active()).toBe(trigger);
    expect(document.documentElement.classList).not.toContain("wb-scroll-lock");
  });

  it("closes from the close button and the scrim", () => {
    render(<Harness />);
    const trigger = open();
    click(byRole("button", "Close"));
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(active()).toBe(trigger);

    open();
    click(document.querySelector(".wb-dialog-scrim"));
    expect(document.querySelector('[role="dialog"]')).toBeNull();
  });
});
