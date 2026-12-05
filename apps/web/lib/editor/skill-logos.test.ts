import {
  cleanSkillSvg,
  createEmptyDraft,
  type DraftDoc,
} from "@hasaweb/schema";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  resolveDraftSkillLogos,
  resolveSkillLogo,
  searchSkillLogos,
  skillLogoImage,
} from "./skill-logos";

const SVG =
  cleanSkillSvg(
    '<svg viewBox="0 0 24 24"><path fill="#fff" d="M0 0h24v24H0z"/></svg>',
  ) ?? "";
const signal = () => new AbortController().signal;

function draftWith(...entries: { name: string; iconId?: string }[]): DraftDoc {
  const draft = createEmptyDraft({
    themeId: "leaf",
    fontId: "dm-sans",
    colorMode: "system",
  } as never);
  draft.components = [
    {
      id: "skills",
      type: "skills",
      version: 1,
      data: {
        categories: [],
        entries: entries.map((entry, index) => ({ id: `e${index}`, ...entry })),
      },
    },
  ] as DraftDoc["components"];
  return draft;
}

afterEach(() => vi.unstubAllGlobals());

describe("skill logo client", () => {
  it("asks once per skill key and keeps the answer", async () => {
    const send = vi.fn(async () =>
      Response.json({ logo: { iconId: "logos:docker-icon", svg: SVG } }),
    );
    vi.stubGlobal("fetch", send);
    const draft = draftWith({ name: "Docker" }, { name: "docker " });
    const logos = await resolveDraftSkillLogos("owner-1", draft, signal());
    expect([...logos]).toEqual([["auto:docker", SVG]]);
    expect(send).toHaveBeenCalledTimes(1);
    const [url, init] = send.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("/api/owner/skill-logos/resolve");
    expect(init.headers).toMatchObject({ "X-Expected-Owner-Id": "owner-1" });
    await resolveDraftSkillLogos("owner-1", draft, signal());
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("shares one request between callers and drops it when all of them leave", async () => {
    let answer: (response: Response) => void = () => {};
    const send = vi.fn(
      (_url: string, init: RequestInit) =>
        new Promise<Response>((resolve, reject) => {
          answer = resolve;
          init.signal?.addEventListener("abort", () =>
            reject(init.signal?.reason),
          );
        }),
    );
    vi.stubGlobal("fetch", send);
    const first = resolveSkillLogo("owner-8", { name: "Figma" }, signal());
    const second = resolveSkillLogo("owner-8", { name: "figma" }, signal());
    await vi.waitFor(() => expect(send).toHaveBeenCalledTimes(1));
    answer(Response.json({ logo: { iconId: "logos:figma", svg: SVG } }));
    expect((await first)?.iconId).toBe("logos:figma");
    expect((await second)?.iconId).toBe("logos:figma");

    const gone = new AbortController();
    const left = resolveSkillLogo("owner-8", { name: "Sketch" }, gone.signal);
    await vi.waitFor(() => expect(send).toHaveBeenCalledTimes(2));
    const request = send.mock.calls[1]?.[1] as RequestInit;
    gone.abort();
    await expect(left).rejects.toBeDefined();
    expect(request.signal?.aborted).toBe(true);
  });

  it("sends nothing for none, for a name with no letters, or an empty draft", async () => {
    const send = vi.fn();
    vi.stubGlobal("fetch", send);
    const draft = draftWith({ name: "Rust", iconId: "none" }, { name: "?" });
    expect(await resolveDraftSkillLogos("owner-2", draft, signal())).toEqual(
      new Map(),
    );
    expect(send).not.toHaveBeenCalled();
  });

  it("leaves a skill without a logo when the lookup fails and tries again later", async () => {
    const send = vi
      .fn()
      .mockResolvedValueOnce(new Response("no", { status: 503 }))
      .mockResolvedValue(
        Response.json({ logo: { iconId: "logos:vue", svg: SVG } }),
      );
    vi.stubGlobal("fetch", send);
    const draft = draftWith({ name: "Vue" });
    expect(await resolveDraftSkillLogos("owner-3", draft, signal())).toEqual(
      new Map(),
    );
    expect([
      ...(await resolveDraftSkillLogos("owner-3", draft, signal())),
    ]).toEqual([["auto:vue", SVG]]);
  });

  it("asks again about a skill with no logo after a minute", async () => {
    vi.useFakeTimers();
    try {
      const send = vi.fn(async () => Response.json({ logo: null }));
      vi.stubGlobal("fetch", send);
      const draft = draftWith({ name: "Nothing" });
      await resolveDraftSkillLogos("owner-7", draft, signal());
      await resolveDraftSkillLogos("owner-7", draft, signal());
      expect(send).toHaveBeenCalledTimes(1);
      vi.advanceTimersByTime(61_000);
      await resolveDraftSkillLogos("owner-7", draft, signal());
      expect(send).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it("asks for at most 24 new skills in one pass", async () => {
    const send = vi.fn(async () => Response.json({ logo: null }));
    vi.stubGlobal("fetch", send);
    const names = Array.from({ length: 40 }, (_, index) => ({
      name: `Skill ${index}`,
    }));
    await resolveDraftSkillLogos("owner-4", draftWith(...names), signal());
    expect(send).toHaveBeenCalledTimes(24);
  });

  it("rejects an answer whose SVG is not clean", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json({
          logo: {
            iconId: "logos:evil",
            svg: '<svg viewBox="0 0 1 1"><script>x</script></svg>',
          },
        }),
      ),
    );
    await expect(
      resolveSkillLogo("owner-5", { name: "Evil" }, signal()),
    ).rejects.toThrow();
  });

  it("searches by query and validates the list", async () => {
    const send = vi.fn(async () =>
      Response.json({ logos: [{ iconId: "devicon:react", svg: SVG }] }),
    );
    vi.stubGlobal("fetch", send);
    expect(await searchSkillLogos("owner-6", "re act", signal())).toEqual([
      { iconId: "devicon:react", svg: SVG },
    ]);
    expect((send.mock.calls[0] as unknown[])[0]).toBe(
      "/api/owner/skill-logos/search?q=re%20act",
    );
  });

  it("makes a picker image with the two neutral colors and no script", () => {
    const url = skillLogoImage(SVG);
    expect(url.startsWith("data:image/svg+xml,")).toBe(true);
    const markup = decodeURIComponent(url.slice("data:image/svg+xml,".length));
    expect(markup).toContain(".sl-fill-page{fill:#fff}");
    expect(markup).not.toContain("<script");
  });
});
