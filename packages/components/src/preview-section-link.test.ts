// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { parsePortfolioModel } from "./model";
import { attachPreviewReceiver, encodePreview } from "./preview-transport";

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
    contact: true,
  },
  components: [
    {
      id: "contact-1",
      type: "contact",
      data: { mode: "preview", links: [] },
    },
  ],
};

function deliver(data: unknown) {
  window.dispatchEvent(
    new MessageEvent("message", { data, origin, source: window }),
  );
}

async function show(root: HTMLElement) {
  const parsed = parsePortfolioModel(model);
  if (!parsed) throw new Error("fixture model");
  const detach = attachPreviewReceiver({
    target: { update: () => true },
    root,
    parentWindow: window,
    parentOrigin: origin,
    channel,
    identity: { ownerId: "owner-1", portfolioId: "portfolio-1" },
  });
  const chunks = await encodePreview(parsed, new AbortController().signal);
  const bytes = chunks.reduce((total, chunk) => total + chunk.byteLength, 0);
  deliver({ protocol: 1, channel, kind: "begin", sequence: 1, bytes });
  let offset = 0;
  for (const chunk of chunks) {
    const buffer = new ArrayBuffer(chunk.byteLength);
    new Uint8Array(buffer).set(chunk);
    deliver({
      protocol: 1,
      channel,
      kind: "chunk",
      sequence: 1,
      offset,
      data: buffer,
    });
    offset += buffer.byteLength;
  }
  deliver({ protocol: 1, channel, kind: "finish", sequence: 1 });
  return detach;
}

function click(target: Element, type = "click") {
  const event = new MouseEvent(type, {
    bubbles: true,
    cancelable: true,
    button: type === "auxclick" ? 1 : 0,
  });
  target.dispatchEvent(event);
  return event;
}

describe("editor preview section links", () => {
  let detach: (() => void) | undefined;

  afterEach(() => {
    detach?.();
    detach = undefined;
    document.body.replaceChildren();
  });

  it("scrolls to the contact section and focuses it", async () => {
    const root = document.createElement("div");
    root.innerHTML = `
      <a class="pf-page-link pf-button pf-button-primary" href="/#contact"><span>Let's talk</span></a>
      <a class="pf-page-link" href="/resume">Resume</a>
      <a href="https://github.com/example">GitHub</a>
      <a class="pf-page-link" href="/#skills">Skills</a>
      <section id="contact" data-component="contact" data-component-id="contact-1"></section>
    `;
    document.body.append(root);
    detach = await show(root);
    const section = root.querySelector<HTMLElement>("#contact");
    if (!section) throw new Error("contact section");
    const scroll = vi.fn();
    section.scrollIntoView = scroll;
    const sent: unknown[] = [];
    vi.spyOn(window, "postMessage").mockImplementation((data) => {
      sent.push(data);
    });

    const talk = root.querySelector("a[href='/#contact'] span");
    if (!talk) throw new Error("talk button");
    const event = click(talk);

    expect(event.defaultPrevented).toBe(true);
    expect(scroll).toHaveBeenCalledWith({ block: "start" });
    expect(document.activeElement).toBe(section);
    expect(section.getAttribute("data-editor-selected")).toBe("");
    expect(sent).toContainEqual({
      protocol: 1,
      channel,
      kind: "select",
      selection: { kind: "component", id: "contact-1" },
    });

    const resume = click(root.querySelector("a[href='/resume']") as Element);
    const external = click(
      root.querySelector("a[href='https://github.com/example']") as Element,
    );
    expect(resume.defaultPrevented).toBe(false);
    expect(external.defaultPrevented).toBe(false);

    const missing = click(root.querySelector("a[href='/#skills']") as Element);
    expect(missing.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(section);
  });

  it("does not open a new page for a middle click on Let's talk", async () => {
    const root = document.createElement("div");
    root.innerHTML = `<a href="/#contact">Let's talk</a><section id="contact" data-component="contact" data-component-id="contact-1"></section>`;
    document.body.append(root);
    detach = await show(root);
    const section = root.querySelector<HTMLElement>("#contact");
    if (!section) throw new Error("contact section");
    section.scrollIntoView = vi.fn();
    const event = click(root.querySelector("a") as Element, "auxclick");
    expect(event.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(section);
  });

  describe("reveal on open", () => {
    const select = (reveal?: "smooth" | "instant") =>
      deliver({
        protocol: 1,
        channel,
        kind: "select",
        selection: { kind: "component", id: "contact-1" },
        ...(reveal && { reveal }),
      });
    async function setup(top: number, bottom: number) {
      const root = document.createElement("div");
      root.innerHTML = `<section data-component="contact" data-component-id="contact-1"></section>`;
      document.body.append(root);
      detach = await show(root);
      const section = root.querySelector<HTMLElement>("section");
      if (!section) throw new Error("section");
      section.getBoundingClientRect = () => ({ top, bottom }) as DOMRect;
      const scroll = vi.fn();
      const into = vi.fn();
      section.scrollIntoView = into;
      vi.stubGlobal("scrollTo", scroll);
      vi.stubGlobal("scrollY", 300);
      return scroll;
    }
    const reduced = (matches: boolean) =>
      vi.stubGlobal("matchMedia", () => ({ matches }));

    afterEach(() => vi.unstubAllGlobals());

    it("scrolls a hidden section into view, once per request", async () => {
      reduced(false);
      const scroll = await setup(2000, 2400);
      select();
      expect(scroll).not.toHaveBeenCalled();
      select("smooth");
      expect(scroll).toHaveBeenCalledWith({ top: 2284, behavior: "smooth" });
      expect(scroll).toHaveBeenCalledTimes(1);
    });

    it("leaves a fully visible section alone", async () => {
      reduced(false);
      const scroll = await setup(100, 400);
      select("smooth");
      expect(scroll).not.toHaveBeenCalled();
    });

    it("jumps with reduced motion or an instant request", async () => {
      reduced(true);
      const scroll = await setup(-500, -100);
      select("smooth");
      reduced(false);
      select("instant");
      expect(scroll).toHaveBeenNthCalledWith(1, {
        top: 0,
        behavior: "instant",
      });
      expect(scroll).toHaveBeenNthCalledWith(2, {
        top: 0,
        behavior: "instant",
      });
    });
  });

  describe("case study page", () => {
    afterEach(() => vi.unstubAllGlobals());

    it("lands on the body when a case study opens, and has no section outline", async () => {
      vi.stubGlobal("matchMedia", () => ({ matches: false }));
      const scroll = vi.fn();
      vi.stubGlobal("scrollTo", scroll);
      vi.stubGlobal("scrollY", 0);
      const root = document.createElement("main");
      document.body.append(root);
      detach = await show(root);
      // The page as the editor renders it once the case study model arrives.
      root.innerHTML = `<section data-component="text" data-component-id="case-0"><div class="pf-case-head"><h1>Mixer</h1></div><div data-rich-field="components.p.entries.e.caseStudy.body"></div></section>`;
      const body = root.querySelector<HTMLElement>("[data-rich-field]");
      if (!body) throw new Error("fixture body");
      body.getBoundingClientRect = () => ({ top: 900 }) as DOMRect;
      const page = (path: string) =>
        deliver({ protocol: 1, channel, kind: "page", path });

      page("/projects/mixer");
      expect(scroll).toHaveBeenCalledWith({ top: 884, behavior: "instant" });
      expect(root.querySelector("section")?.tabIndex).toBe(-1);
      // The same page again, as after the parent reconnects, stays put.
      page("/projects/mixer");
      expect(scroll).toHaveBeenCalledTimes(1);
      root.remove();
    });
  });
});
