/// <reference path="./pdfjs.d.ts" />
// The editor preview iframe is sandboxed, so the browser will not run its PDF
// plugin there and the <object> falls back to the message. This paints the
// file's own pages into the sheet instead. A failed read leaves the object,
// and its fallback, in place.

const MAX_PAGES = 8;
const PAGE_WIDTH = 680;

export type ResumePages = (data: Uint8Array) => Promise<HTMLCanvasElement[]>;

async function renderPdfPages(data: Uint8Array): Promise<HTMLCanvasElement[]> {
  await import("pdfjs-dist/build/pdf.worker.mjs");
  const { getDocument } = await import("pdfjs-dist");
  const loading = getDocument({
    data,
    isEvalSupported: false,
    disableFontFace: true,
    useSystemFonts: true,
    verbosity: 0,
  });
  const document = await loading.promise;
  const pages: HTMLCanvasElement[] = [];
  try {
    const count = Math.min(document.numPages, MAX_PAGES);
    const ratio = Math.min(2, globalThis.devicePixelRatio || 1);
    for (let number = 1; number <= count; number += 1) {
      const page = await document.getPage(number);
      try {
        const base = page.getViewport({ scale: 1 });
        const viewport = page.getViewport({
          scale: (PAGE_WIDTH / base.width) * ratio,
        });
        const canvas = globalThis.document.createElement("canvas");
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        const context = canvas.getContext("2d");
        if (!context) continue;
        await page.render({ canvasContext: context, viewport }).promise;
        pages.push(canvas);
      } finally {
        page.cleanup();
      }
    }
  } finally {
    await document.destroy();
  }
  return pages;
}

// Reads the view URL already on the resume object and replaces that object
// with canvases of the file. `render` is the PDF decoder. Tests pass their own.
export async function paintResume(
  root: HTMLElement,
  options: { signal?: AbortSignal; render?: ResumePages } = {},
): Promise<void> {
  const object = root.querySelector("object.pf-resume-viewer");
  if (!(object instanceof HTMLObjectElement)) return;
  const stage = object.closest(".pf-resume-stage");
  if (
    !(stage instanceof HTMLElement) ||
    stage.hasAttribute("data-resume-rendered") ||
    stage.hasAttribute("data-resume-paint")
  )
    return;
  const url = object.getAttribute("data");
  if (!url) return;
  const render = options.render ?? renderPdfPages;
  stage.setAttribute("data-resume-paint", "");
  try {
    const response = await fetch(url, {
      credentials: "same-origin",
      cache: "no-store",
      ...(options.signal ? { signal: options.signal } : {}),
    });
    const type = response.headers.get("Content-Type") ?? "";
    if (!response.ok || !type.startsWith("application/pdf")) return;
    const data = new Uint8Array(await response.arrayBuffer());
    if (options.signal?.aborted || !stage.isConnected) return;
    const pages = await render(data);
    if (
      options.signal?.aborted ||
      !stage.isConnected ||
      pages.length === 0 ||
      stage.hasAttribute("data-resume-rendered")
    )
      return;
    const holder = stage.ownerDocument.createElement("div");
    holder.className = "pf-resume-pages";
    holder.setAttribute("data-resume-pages", "");
    holder.setAttribute("role", "img");
    holder.setAttribute("aria-label", "Resume PDF");
    for (const canvas of pages) holder.appendChild(canvas);
    stage.appendChild(holder);
    stage.setAttribute("data-resume-rendered", "");
  } catch {
    // The object stays. Its fallback is the path when the file cannot be read.
  } finally {
    if (!stage.hasAttribute("data-resume-rendered"))
      stage.removeAttribute("data-resume-paint");
  }
}

export function watchResumeSheets(root: HTMLElement): () => void {
  let stopped = false;
  const run = () => {
    if (!stopped) void paintResume(root);
  };
  const observer = new MutationObserver(run);
  observer.observe(root, { childList: true, subtree: true });
  run();
  return () => {
    stopped = true;
    observer.disconnect();
  };
}
