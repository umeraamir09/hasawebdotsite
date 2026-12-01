// @vitest-environment jsdom

import { afterEach, describe, expect, it } from "vitest";
import { completeDraft } from "../../schema/src/fixtures.test-support";
import { mountPreview } from "./browser";
import { projectPortfolio } from "./model";

const ORIGIN = "https://hasaweb.site";

function model() {
  return projectPortfolio(completeDraft(), {
    assetOrigins: [ORIGIN],
    resolveAsset: ({ assetId, purpose }) => ({
      state: "ready" as const,
      url: `${ORIGIN}/api/assets/${assetId}?purpose=${purpose}`,
      ...(purpose === "resume"
        ? { viewUrl: `${ORIGIN}/api/assets/${assetId}/view?purpose=resume` }
        : {}),
    }),
  });
}

function click(target: Element) {
  const event = new MouseEvent("click", {
    bubbles: true,
    cancelable: true,
    button: 0,
  });
  target.dispatchEvent(event);
  return event;
}

describe("editor preview resume page", () => {
  afterEach(() => {
    document.body.replaceChildren();
  });

  it("stays in the preview and points the sheet at the uploaded PDF", () => {
    window.matchMedia = ((query: string) => ({
      matches: false,
      media: query,
      addEventListener() {},
      removeEventListener() {},
    })) as unknown as typeof window.matchMedia;
    const root = document.createElement("div");
    document.body.append(root);
    const preview = mountPreview(root, model(), { assetOrigins: [ORIGIN] });
    const resume = root.querySelector("a[href='/resume']");
    if (!resume) throw new Error("resume link");
    const event = click(resume);
    expect(event.defaultPrevented).toBe(true);
    expect(root.querySelector("[data-component=profile]")).toBeNull();
    expect(root.querySelector("h2")?.textContent).toBe("Resume");
    expect(
      root.querySelector("object.pf-resume-viewer")?.getAttribute("data"),
    ).toBe(`${ORIGIN}/api/assets/resume-pdf/view?purpose=resume`);
    const back = root.querySelector("a[href='/']");
    if (!back) throw new Error("back link");
    expect(click(back).defaultPrevented).toBe(true);
    expect(root.querySelector("object.pf-resume-viewer")).toBeNull();
    expect(root.querySelector("[data-component=profile]")).not.toBeNull();
    preview.dispose();
  });
});
