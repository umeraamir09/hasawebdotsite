// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { paintResume } from "./resume-view";

const VIEW = "https://hasaweb.site/api/assets/resume-pdf/view?purpose=resume";

function stage() {
  const root = document.createElement("div");
  root.innerHTML = `<div class="pf-resume-stage"><object class="pf-resume-viewer" data="${VIEW}" type="application/pdf"><div data-resume-fallback="">The PDF can't be shown here.</div></object></div>`;
  document.body.append(root);
  return root;
}

afterEach(() => {
  document.body.replaceChildren();
  vi.unstubAllGlobals();
});

describe("resume sheet", () => {
  it("paints the fetched PDF and hides the embedded object", async () => {
    const root = stage();
    const bytes = new Uint8Array([37, 80, 68, 70]);
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        return new Response(bytes, {
          status: 200,
          headers: { "Content-Type": "application/pdf" },
        });
      }),
    );
    await paintResume(root, {
      render: async (data) => {
        expect(Array.from(data)).toEqual(Array.from(bytes));
        const canvas = document.createElement("canvas");
        canvas.width = 12;
        canvas.height = 12;
        return [canvas];
      },
    });
    const sheet = root.querySelector(".pf-resume-stage");
    expect(sheet?.getAttribute("data-resume-rendered")).toBe("");
    expect(sheet?.querySelectorAll("canvas")).toHaveLength(1);
    expect(
      sheet?.querySelector("[data-resume-pages]")?.getAttribute("aria-label"),
    ).toBe("Resume PDF");
    expect(root.querySelector("object.pf-resume-viewer")).not.toBeNull();
  });

  it("leaves the object in place when the file is missing or not a PDF", async () => {
    for (const response of [
      new Response(null, { status: 404 }),
      new Response("nope", {
        status: 200,
        headers: { "Content-Type": "text/plain" },
      }),
    ]) {
      const root = stage();
      vi.stubGlobal(
        "fetch",
        vi.fn(async () => response),
      );
      await paintResume(root, {
        render: async () => {
          throw new Error("should not decode");
        },
      });
      expect(
        root
          .querySelector(".pf-resume-stage")
          ?.hasAttribute("data-resume-rendered"),
      ).toBe(false);
      expect(root.querySelector("[data-resume-fallback]")).not.toBeNull();
      root.remove();
    }
  });

  it("leaves the object in place when rendering fails", async () => {
    const root = stage();
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(new Uint8Array([1]), {
            status: 200,
            headers: { "Content-Type": "application/pdf" },
          }),
      ),
    );
    await paintResume(root, {
      render: async () => {
        throw new Error("unreadable");
      },
    });
    expect(
      root
        .querySelector(".pf-resume-stage")
        ?.hasAttribute("data-resume-rendered"),
    ).toBe(false);
    expect(
      root.querySelector(".pf-resume-stage")?.hasAttribute("data-resume-paint"),
    ).toBe(false);
  });
});
