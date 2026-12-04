// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { mountPreview } from "./browser";
import { type PortfolioModel, parsePortfolioModel } from "./model";
import type { MountRichField, RichFieldEditor } from "./preview-fields";
import {
  attachPreviewReceiver,
  encodePreview,
  FIELD_TEXT_MAX,
} from "./preview-transport";

const origin = "http://127.0.0.1:3000";
const channel = "editor-channel";
const model = {
  profile: {
    name: "Umer",
    bio: "",
    avatar: { state: "missing" },
    banner: { state: "missing" },
    decoration: "none",
    links: [],
  },
  components: [
    {
      id: "work",
      type: "projects",
      data: {
        entries: [
          {
            id: "engine",
            title: "Engine",
            summary: "Fast",
            technologies: [],
            contribution: "",
            image: { state: "missing" },
          },
        ],
      },
    },
  ],
};

function deliver(data: unknown) {
  window.dispatchEvent(
    new MessageEvent("message", { data, origin, source: window }),
  );
}
async function display(next: PortfolioModel, sequence: number) {
  const chunks = await encodePreview(next, new AbortController().signal);
  const bytes = chunks.reduce((total, chunk) => total + chunk.byteLength, 0);
  deliver({ protocol: 1, channel, kind: "begin", sequence, bytes });
  let offset = 0;
  for (const chunk of chunks) {
    const buffer = new ArrayBuffer(chunk.byteLength);
    new Uint8Array(buffer).set(chunk);
    deliver({
      protocol: 1,
      channel,
      kind: "chunk",
      sequence,
      offset,
      data: buffer,
    });
    offset += buffer.byteLength;
  }
  deliver({ protocol: 1, channel, kind: "finish", sequence });
}
function sent() {
  return vi
    .mocked(window.postMessage)
    .mock.calls.map(([message]) => message as { kind: string });
}

describe("canvas fields", () => {
  let cleanup: (() => void) | undefined;
  afterEach(() => {
    cleanup?.();
    cleanup = undefined;
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    document.body.replaceChildren();
  });
  async function open(
    editing: boolean,
    extra: {
      components?: unknown[];
      loadRich?: () => Promise<MountRichField>;
    } = {},
  ) {
    vi.spyOn(window, "postMessage").mockImplementation(() => {});
    vi.stubGlobal("matchMedia", () => ({
      matches: false,
      addEventListener() {},
      removeEventListener() {},
    }));
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe() {}
        disconnect() {}
      },
    );
    const parsed = parsePortfolioModel({
      ...model,
      components: [...model.components, ...(extra.components ?? [])],
    });
    if (!parsed) throw new Error("fixture model");
    const root = document.createElement("div");
    document.body.append(root);
    const preview = mountPreview(root, parsed, {
      assetOrigins: [origin],
      editing,
    });
    const detach = attachPreviewReceiver({
      target: preview,
      root,
      parentWindow: window,
      parentOrigin: origin,
      channel,
      identity: { ownerId: "owner-1", portfolioId: "portfolio-1" },
      editing,
      loadRich: extra.loadRich,
    });
    cleanup = () => {
      detach();
      preview.dispose();
    };
    await display(parsed, 1);
    const field = (path: string) => {
      const element = root.querySelector<HTMLElement>(`[data-field="${path}"]`);
      if (!element) throw new Error(`Missing ${path}`);
      return element;
    };
    return { root, field };
  }

  it("marks nothing outside the editor's canvas", async () => {
    const { root } = await open(false);
    expect(root.querySelector("[data-field]")).toBeNull();
    expect(root.textContent).toContain("Umer");
    expect(root.textContent).toContain("Bio not added.");
  });

  it("stays read-only until the editor allows editing, then proposes edits", async () => {
    const { field } = await open(true);
    const name = field("profile.name");
    expect(name.textContent).toBe("Umer");
    expect(name.getAttribute("aria-label")).toBe("Name");
    expect(name.getAttribute("aria-disabled")).toBe("true");
    expect(name.hasAttribute("contenteditable")).toBe(false);
    // An empty optional field shows its placeholder in editing mode.
    expect(field("profile.location").getAttribute("data-placeholder")).toBe(
      "Location",
    );
    expect(
      field("components.work.entries.engine.contribution").textContent,
    ).toBe("");

    deliver({
      protocol: 1,
      channel,
      kind: "fields",
      editable: true,
      issues: [],
    });
    expect(name.getAttribute("contenteditable")).toBe("plaintext-only");
    const title = field("components.work.entries.engine.title");
    title.focus();
    title.textContent = "Engine two";
    title.dispatchEvent(new Event("input", { bubbles: true }));
    expect(sent()).toContainEqual({
      protocol: 1,
      channel,
      kind: "edit",
      path: "components.work.entries.engine.title",
      value: "Engine two",
    });
    // Focusing a field selects its section.
    expect(sent()).toContainEqual({
      protocol: 1,
      channel,
      kind: "select",
      selection: { kind: "component", id: "work" },
    });
  });

  it("keeps the focused field's text while an update renders, and restores it on leaving", async () => {
    const { field } = await open(true);
    deliver({
      protocol: 1,
      channel,
      kind: "fields",
      editable: true,
      issues: [],
    });
    const name = field("profile.name");
    name.focus();
    name.textContent = "Typed";
    name.dispatchEvent(new Event("input", { bubbles: true }));
    const parsed = parsePortfolioModel(model);
    if (!parsed) throw new Error("fixture model");
    // An older update arrives while the owner types.
    await display(parsed, 2);
    expect(name.textContent).toBe("Typed");
    // Enter commits a single-line field and returns to its section.
    name.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
    );
    expect(document.activeElement).toBe(name.closest("[data-component]"));
    await display(
      { ...parsed, profile: { ...parsed.profile, name: "Typed" } },
      3,
    );
    expect(name.textContent).toBe("Typed");
  });

  it("focuses a field for the checklist and shows issues on it", async () => {
    const { root, field } = await open(true);
    deliver({
      protocol: 1,
      channel,
      kind: "fields",
      editable: true,
      issues: [
        {
          path: "profile.bio",
          message: "Shorten your bio to 160 characters.",
          value: "Unfinished bio",
        },
      ],
    });
    const bio = field("profile.bio");
    expect(bio.textContent).toBe("Unfinished bio");
    expect(bio.getAttribute("aria-invalid")).toBe("true");
    const message = document.getElementById(
      bio.getAttribute("aria-describedby") ?? "",
    );
    expect(message?.textContent).toBe("Shorten your bio to 160 characters.");
    expect(root.contains(message)).toBe(false);

    deliver({
      protocol: 1,
      channel,
      kind: "focus",
      path: "components.work.entries.engine.summary",
    });
    expect(document.activeElement).toBe(
      field("components.work.entries.engine.summary"),
    );
    // A path outside the canvas grammar is not a message at all.
    deliver({ protocol: 1, channel, kind: "focus", path: "seo.title" });
    expect(document.activeElement).toBe(
      field("components.work.entries.engine.summary"),
    );
  });

  it("loads the body editor on first focus, moves to it with Tab and keeps a recovered body whole", async () => {
    const paragraph = (text: string) => ({
      type: "doc",
      content: [{ type: "paragraph", content: [{ type: "text", text }] }],
    });
    const synced: unknown[] = [];
    let mounted: RichFieldEditor | null = null;
    let change: ((value: unknown) => void) | null = null;
    const mount: MountRichField = (options) => {
      const dom = document.createElement("div");
      dom.tabIndex = 0;
      options.host.appendChild(dom);
      change = options.change;
      synced.push(options.document);
      mounted = {
        dom,
        sync: (next) => synced.push(next),
        setEditable() {},
        focus: () => dom.focus(),
        destroy: () => options.host.remove(),
      };
      return mounted;
    };
    const loadRich = vi.fn(async () => mount);
    const { root, field } = await open(true, {
      components: [
        {
          id: "notes",
          type: "text",
          data: { title: "Notes", body: paragraph("Saved body") },
        },
      ],
      loadRich,
    });
    deliver({
      protocol: 1,
      channel,
      kind: "fields",
      editable: true,
      issues: [],
    });
    const view = root.querySelector<HTMLElement>(
      '[data-rich-field="components.notes.body"] [data-rich-view]',
    );
    expect(view?.textContent).toBe("Saved body");
    expect(view?.getAttribute("aria-label")).toBe("Section body");
    expect(loadRich).not.toHaveBeenCalled();
    // Tab from the title reaches the body, which loads its editor.
    const title = field("components.notes.title");
    title.focus();
    title.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Tab", bubbles: true }),
    );
    expect(document.activeElement).toBe(view);
    await vi.waitFor(() => expect(mounted).not.toBeNull());
    await vi.waitFor(() =>
      expect(document.activeElement).toBe((mounted as RichFieldEditor).dom),
    );
    expect(view?.hidden).toBe(true);
    expect(loadRich).toHaveBeenCalledTimes(1);
    (change as unknown as (value: unknown) => void)(paragraph("Typed"));
    expect(sent()).toContainEqual({
      protocol: 1,
      channel,
      kind: "edit",
      path: "components.notes.body",
      value: JSON.stringify(paragraph("Typed")),
    });
    // A body the draft could not take comes back whole, even past the plain
    // field limit; a plain field's value that long is not a message.
    const long = paragraph("x".repeat(FIELD_TEXT_MAX * 2));
    deliver({
      protocol: 1,
      channel,
      kind: "fields",
      editable: true,
      issues: [
        {
          path: "components.notes.body",
          message: "Unfinished",
          value: JSON.stringify(long),
        },
      ],
    });
    expect(synced.at(-1)).toEqual(long);
    expect(
      (mounted as unknown as RichFieldEditor).dom.getAttribute("aria-invalid"),
    ).toBe("true");
    deliver({
      protocol: 1,
      channel,
      kind: "fields",
      editable: true,
      issues: [
        {
          path: "profile.bio",
          message: "Unfinished",
          value: "x".repeat(FIELD_TEXT_MAX + 1),
        },
      ],
    });
    expect(field("profile.bio").getAttribute("aria-invalid")).toBeNull();
    expect(
      (mounted as unknown as RichFieldEditor).dom.getAttribute("aria-invalid"),
    ).toBe("true");
  });
});
