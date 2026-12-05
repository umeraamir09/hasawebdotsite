import { Buffer } from "node:buffer";
import {
  PortfolioCaseStudy,
  PortfolioProfile,
  PortfolioSection,
  projectPortfolio,
} from "@hasaweb/components";
import { renderFragment } from "@hasaweb/render";
import {
  cleanSkillSvg,
  createEmptyDraft,
  type DraftDoc,
  richText,
  skillLogoKey,
} from "@hasaweb/schema";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  advancePreparation,
  type Command,
  type PreparationSource,
  type SourceNode,
} from "./publication-preparation";

// The bounded commands must emit exactly the markup the React renderer
// produces for the same draft. This source answers the same paths as the
// D1-backed one in publication-dispatch.ts, from an in-memory draft.
function memorySource(
  draft: DraftDoc,
  logos: ReadonlyMap<string, string> = new Map(),
  cases: readonly { path: string; slug: string }[] = [],
): PreparationSource {
  const profileLinks = draft.links
    .filter((link) => link.showInProfile)
    .map((link) => ({
      label: link.label,
      href: link.kind === "email" ? `mailto:${link.value}` : link.value,
    }));
  const root = { ...draft, profileLinks } as Record<string, unknown>;
  const at = (path: string): unknown => {
    let value: unknown = root;
    for (const [, key, index] of path
      .slice(1)
      .matchAll(/\.([A-Za-z_][\w]*)|\[(\d+)\]/g)) {
      if (value === null || typeof value !== "object") return undefined;
      value = (value as Record<string, unknown>)[key ?? Number(index)];
    }
    return value;
  };
  const node = (value: unknown, offset = 0): SourceNode => {
    if (typeof value === "string") {
      const quoted = Buffer.from(JSON.stringify(value).slice(1, -1));
      return {
        type: "text",
        length: quoted.byteLength,
        value: offset ? null : value,
        wire: quoted.subarray(offset, offset + 8192).toString(),
        count: 0,
      };
    }
    if (Array.isArray(value))
      return {
        type: "array",
        length: 0,
        value: null,
        wire: "",
        count: value.length,
      };
    if (typeof value === "boolean")
      return {
        type: value ? "true" : "false",
        length: 0,
        value: value ? 1 : 0,
        wire: "",
        count: 0,
      };
    if (typeof value === "number")
      return { type: "integer", length: 0, value, wire: "", count: 0 };
    return {
      type: value === undefined ? null : "object",
      length: 0,
      value: null,
      wire: "",
      count: 0,
    };
  };
  const entries = (path: string, category: string | null) =>
    (at(`${path}.data.entries`) as { categoryId?: string }[])
      .map((entry, index) => ({ entry, index }))
      .filter(({ entry }) => (entry.categoryId ?? null) === category);
  return {
    async read(path, offset) {
      if (path === "$.contactSection")
        return node(
          draft.components.some((component) => component.type === "contact"),
        );
      return node(at(path), offset);
    },
    discover: async () => false,
    caseAt: async (index) => cases[index] ?? null,
    resumeAt: async () => null,
    resume: async () => "",
    project: async () => null,
    components: async () => ({ html: "", count: 0 }),
    async category(path, index) {
      const categories = at(`${path}.data.categories`) as { id: string }[];
      if (index > categories.length) return null;
      const id = index === categories.length ? null : categories[index]?.id;
      return {
        id: id ?? null,
        count: entries(path, id ?? null).length,
        namePath: `${path}.data.categories[${index}].name`,
      };
    },
    async skill(path, category, index) {
      return entries(path, category)[index]?.index ?? null;
    },
    async skillLogo(path) {
      const name = at(`${path}.name`);
      const iconId = at(`${path}.iconId`);
      if (typeof name !== "string") return "";
      const key = skillLogoKey({
        name,
        ...(typeof iconId === "string" ? { iconId } : {}),
      });
      const svg = key ? logos.get(key) : undefined;
      return svg
        ? `<span aria-hidden="true" class="pf-skill-logo">${svg}</span>`
        : "";
    },
    async image(path, purpose, side) {
      if (side !== "open") return "";
      if (purpose === "logo") {
        const result = renderFragment(
          {
            kind: "asset",
            usage: "logo",
            asset: {
              state: "ready",
              url: `${ASSET_ORIGIN}/assets/${at(`${path}.assetId`)}`,
              alt: "",
            },
          },
          { assetOrigins: [ASSET_ORIGIN] },
        );
        if (result.status !== "ready") throw new Error("logo envelope");
        return result.html.replace(/<link rel="preload"[^>]*\/>/g, "");
      }
      if (purpose === "case_study") {
        const result = renderFragment(
          {
            kind: "asset",
            usage: "image",
            asset: {
              state: "ready",
              url: `${ASSET_ORIGIN}/assets/${at(`${path}.assetId`)}`,
              alt: "",
            },
          },
          { assetOrigins: [ASSET_ORIGIN] },
        );
        if (result.status !== "ready") throw new Error("figure envelope");
        return result.html.replace(/<link rel="preload"[^>]*\/>/g, "");
      }
      const result = renderFragment({
        kind: "asset",
        asset: { state: "missing" },
        usage: purpose === "avatar" ? "avatar" : "banner",
      });
      return result.status === "ready" ? result.html : "";
    },
  };
}

const ASSET_ORIGIN = "https://assets.example";

async function prepare(stack: Command[], source: PreparationSource) {
  let html = "";
  while (stack.length) {
    const kind = stack.at(-1)?.kind;
    if (
      kind === "profile-end" ||
      kind === "page-start" ||
      kind === "page-end"
    ) {
      stack.pop();
      continue;
    }
    html += await advancePreparation(stack, source);
  }
  return html;
}

function sampleDraft(): DraftDoc {
  const draft = createEmptyDraft({
    themeId: "leaf",
    fontId: "dm-sans",
    colorMode: "system",
  });
  draft.profile.name = `Ada "A" O'Neil <dev>`;
  draft.profile.bio = "Builds things.\r\nDraws too.";
  draft.profile.location = "Lahore";
  draft.links = [
    {
      id: "gh",
      label: "@ada",
      kind: "github",
      value: "https://github.com/ada",
      showInProfile: true,
    },
    {
      id: "mail",
      label: "ada@example.com",
      kind: "email",
      value: "ada@example.com",
      showInProfile: true,
    },
    {
      id: "site",
      label: "Blog",
      kind: "website",
      value: "https://ada.example/blog",
      showInProfile: true,
    },
    {
      id: "hidden",
      label: "Hidden",
      kind: "website",
      value: "https://hidden.example",
      showInProfile: false,
    },
  ];
  draft.components = [
    {
      id: "projects",
      type: "projects",
      version: 1,
      data: {
        entries: [
          {
            id: "one",
            title: "Mixer & <co>",
            summary: "Playlists by taste.",
            technologies: ["Next.js", "Automation"],
            contribution: "Wrote the scoring service.",
            codeUrl: "https://github.com/ada/mixer",
            demoUrl: "https://mixer.example",
            caseStudy: { slug: "mixer", body: richText("Story") },
          },
          {
            id: "two",
            title: "Plain",
            summary: "No links.",
            technologies: [],
            contribution: "",
            codeUrl: "https://gitlab.example/ada/plain",
          },
        ],
      },
    },
    {
      id: "skills",
      type: "skills",
      version: 1,
      data: {
        categories: [{ id: "lang", name: "Languages" }],
        entries: [
          { id: "ts", name: "TypeScript", categoryId: "lang" },
          { id: "go", name: "Go", categoryId: "lang", iconId: "logos:go" },
          { id: "figma", name: "Figma", iconId: "none" },
        ],
      },
    },
    {
      id: "work",
      type: "work-experience",
      version: 1,
      data: {
        entries: [
          {
            id: "a",
            role: "Lead",
            organization: "élan studio",
            organizationUrl: "https://elan.example",
            startDate: "2024-01",
            current: true,
            description: "Ran it.\nShipped it.",
          },
          {
            id: "b",
            role: "Intern",
            organization: "Acme",
            startDate: "2018-06",
            endDate: "2018-09",
            current: false,
            description: "",
          },
        ],
      },
    },
    {
      id: "text",
      type: "text",
      version: 1,
      data: {
        title: "About",
        body: {
          type: "doc",
          content: [
            ...richText("Hello there").content,
            {
              type: "paragraph",
              content: [
                { type: "text", text: "Plain " },
                { type: "text", text: "bold", marks: [{ type: "bold" }] },
                { type: "text", text: " ", marks: [{ type: "italic" }] },
                {
                  type: "text",
                  text: "both",
                  marks: [{ type: "italic" }, { type: "bold" }],
                },
                {
                  type: "text",
                  text: "linked",
                  marks: [
                    { type: "italic" },
                    { type: "link", attrs: { href: "https://example.test/x" } },
                    { type: "bold" },
                  ],
                },
              ],
            },
            {
              type: "heading",
              attrs: { level: 2 },
              content: [
                { type: "text", text: "Head", marks: [{ type: "italic" }] },
              ],
            },
          ],
        },
      },
    },
    {
      id: "github",
      type: "github",
      version: 1,
      data: { username: "ada", includePrivate: false },
    },
    {
      id: "contact",
      type: "contact",
      version: 1,
      data: { recipientId: "recipient" },
    },
  ] as DraftDoc["components"];
  return draft;
}

const SHAPES = (fill: string) =>
  cleanSkillSvg(
    `<svg viewBox="0 0 24 24"><path fill="${fill}" d="M0 0h24v24H0z"/><path fill="#000" d="M2 2h4v4z"/></svg>`,
    "logos:example",
  ) ?? "";

describe("bounded publication markup", () => {
  it("draws skill logos the way React does, and only where there is one", async () => {
    const draft = sampleDraft();
    const logos = new Map([
      ["auto:typescript", SHAPES("#3178c6")],
      ["logos:go", SHAPES("#00add8")],
      // A cached logo the owner turned off must not show.
      ["auto:figma", SHAPES("#f24e1e")],
    ]);
    const model = projectPortfolio(draft, {
      assetOrigins: [],
      resolveAsset: () => ({ state: "unavailable" }),
      skillLogos: logos,
    });
    const index = model.components.findIndex(({ type }) => type === "skills");
    const component = model.components[index];
    if (!component) throw new Error("Skills section missing");
    const expected = renderToStaticMarkup(
      <PortfolioSection component={component} />,
    );
    expect(expected.match(/class="pf-skill-logo"/g)).toHaveLength(2);
    expect(expected).toContain("sl-fill-ink");
    expect(
      await prepare(
        [{ kind: "view", view: "component", path: `$.components[${index}]` }],
        memorySource(draft, logos),
      ),
    ).toBe(expected);
    // Without a cache the section is the name-only markup.
    expect(
      await prepare(
        [{ kind: "view", view: "component", path: `$.components[${index}]` }],
        memorySource(draft),
      ),
    ).not.toContain("pf-skill-logo");
  });

  it("matches the React profile and sections exactly", async () => {
    const draft = sampleDraft();
    const source = memorySource(draft);
    const model = projectPortfolio(draft, {
      assetOrigins: [],
      resolveAsset: () => ({ state: "unavailable" }),
      graph: "live",
      contact: "live",
    });
    expect(model.components).toHaveLength(6);
    const expectedProfile = renderToStaticMarkup(
      <PortfolioProfile profile={model.profile} />,
    );
    expect(expectedProfile).toContain("Let&#x27;s talk");
    expect(expectedProfile.match(/class="pf-chip"/g)).toHaveLength(3);
    expect(
      // The draft has no images; both renderers show the missing slots.
      await prepare(
        [{ kind: "view", view: "profile", path: "$.profile" }],
        source,
      ),
    ).toBe(expectedProfile);
    for (const [index, component] of model.components.entries()) {
      const expected = renderToStaticMarkup(
        <PortfolioSection component={component} />,
      );
      if (component.type === "text") {
        expect(expected).toContain(
          "<span><strong><em>both</em></strong></span>",
        );
        expect(expected).toContain(
          '<a href="https://example.test/x" rel="noopener noreferrer"><strong><em>linked</em></strong></a>',
        );
      }
      expect(
        await prepare(
          [
            {
              kind: "view",
              view: "component",
              path: `$.components[${index}]`,
            },
          ],
          source,
        ),
      ).toBe(expected);
    }
  });

  it.each([
    {
      name: "several roles and a clock beside the location",
      profile: {
        roles: ["Developer", " ", "Web <Designer> & co"],
        location: "Lahore",
        timeZone: "Asia/Karachi",
        clock: true,
      },
      roles: 2,
      clock: true,
      zone: false,
    },
    {
      name: "one role and a clock with no location",
      profile: { roles: ["Developer"], timeZone: "Asia/Karachi", clock: true },
      roles: 1,
      clock: true,
      zone: true,
    },
    {
      name: "blank roles and a clock with no zone",
      profile: { roles: ["", "  "], location: "Lahore", clock: true },
      roles: 0,
      clock: false,
      zone: false,
    },
    {
      name: "a zone with the clock off",
      profile: { timeZone: "Asia/Karachi", clock: false, location: "" },
      roles: 0,
      clock: false,
      zone: false,
    },
  ])("matches the React role line and clock: $name", async (example) => {
    const draft = sampleDraft();
    const { location: _location, ...profile } = draft.profile;
    draft.profile = { ...profile, ...example.profile };
    const model = projectPortfolio(draft, {
      assetOrigins: [],
      resolveAsset: () => ({ state: "unavailable" }),
      graph: "live",
      contact: "live",
    });
    const expected = renderToStaticMarkup(
      <PortfolioProfile profile={model.profile} />,
    );
    expect(expected.match(/class="pf-role"/g) ?? []).toHaveLength(
      example.roles,
    );
    expect(expected.includes("pf-role-typed")).toBe(example.roles > 1);
    expect(expected.includes('data-time-zone="Asia/Karachi"')).toBe(
      example.clock,
    );
    expect(expected.includes("data-zone")).toBe(example.zone);
    expect(
      await prepare(
        [{ kind: "view", view: "profile", path: "$.profile" }],
        memorySource(draft),
      ),
    ).toBe(expected);
  });

  it("matches the React work entries for uploaded logos and favicons", async () => {
    const draft = sampleDraft();
    const work = draft.components.find(
      (component) => component.type === "work-experience",
    );
    if (work?.type !== "work-experience") throw new Error("missing work");
    const site = "https://elan.example";
    work.data.entries = [
      {
        id: "up",
        role: "Lead",
        organization: "Uploaded",
        organizationUrl: site,
        startDate: "2024-01",
        current: true,
        description: "",
        logo: { assetId: "logo-upload" },
        favicon: { assetId: "logo-favicon", sourceUrl: site },
      },
      {
        id: "fav",
        role: "Dev",
        organization: "Favicon",
        organizationUrl: site,
        startDate: "2023-01",
        current: true,
        description: "",
        favicon: { assetId: "logo-favicon", sourceUrl: site },
      },
      {
        id: "old",
        role: "Dev",
        organization: "Moved",
        organizationUrl: "https://moved.example",
        startDate: "2022-01",
        current: true,
        description: "",
        favicon: { assetId: "logo-favicon", sourceUrl: site },
      },
      {
        id: "none",
        role: "Dev",
        organization: "Plain",
        startDate: "2021-01",
        current: true,
        description: "",
      },
    ] as typeof work.data.entries;
    const source = memorySource(draft);
    const model = projectPortfolio(draft, {
      assetOrigins: [ASSET_ORIGIN],
      resolveAsset: ({ assetId }) => ({
        state: "ready",
        url: `${ASSET_ORIGIN}/assets/${assetId}`,
      }),
      graph: "live",
      contact: "live",
    });
    const index = model.components.findIndex(
      (component) => component.type === "work-experience",
    );
    const component = model.components[index];
    if (!component) throw new Error("missing work component");
    // React hoists image preloads. Published output carries none.
    const expected = renderToStaticMarkup(
      <PortfolioSection component={component} />,
    ).replace(/<link rel="preload"[^>]*\/>/g, "");
    expect(expected).toContain(
      `<img src="${ASSET_ORIGIN}/assets/logo-upload" alt="" width="40" height="40" decoding="async"/>`,
    );
    expect(expected.match(/<img /g)).toHaveLength(2);
    expect(expected).toContain(">M</span>");
    expect(
      await prepare(
        [{ kind: "view", view: "component", path: `$.components[${index}]` }],
        source,
      ),
    ).toBe(expected);
  });

  it("matches the React work dates, with fallbacks for missing months", async () => {
    const draft = sampleDraft();
    const work = draft.components.find(
      (component) => component.type === "work-experience",
    );
    if (work?.type !== "work-experience") throw new Error("missing work");
    work.data.entries = [
      {
        id: "range",
        role: "Dev",
        organization: "Range",
        startDate: "2018-06",
        endDate: "2018-09",
        current: false,
        description: "",
      },
      {
        id: "open",
        role: "Dev",
        organization: "Open",
        startDate: "2020-01",
        current: true,
        description: "",
      },
      {
        id: "blank",
        role: "Dev",
        organization: "Blank",
        startDate: "",
        current: false,
        description: "",
      },
    ] as typeof work.data.entries;
    const model = projectPortfolio(draft, {
      assetOrigins: [ASSET_ORIGIN],
      resolveAsset: ({ assetId }) => ({
        state: "ready",
        url: `${ASSET_ORIGIN}/assets/${assetId}`,
      }),
      graph: "live",
      contact: "live",
    });
    const index = model.components.findIndex(
      (component) => component.type === "work-experience",
    );
    const component = model.components[index];
    if (!component) throw new Error("missing work component");
    const expected = renderToStaticMarkup(
      <PortfolioSection component={component} />,
    );
    expect(expected).toContain(
      '<p class="pf-dates"><time dateTime="2018-06">Jun 2018</time> – <time dateTime="2018-09">Sep 2018</time></p>',
    );
    expect(expected).toContain(
      '<p class="pf-dates"><time dateTime="2020-01">Jan 2020</time> – Present</p>',
    );
    expect(expected).toContain(
      '<p class="pf-dates">Start date not added – End date not added</p>',
    );
    expect(
      await prepare(
        [{ kind: "view", view: "component", path: `$.components[${index}]` }],
        memorySource(draft),
      ),
    ).toBe(expected);
  });

  it("matches the React case study page, with figures and captions", async () => {
    const draft = sampleDraft();
    const projects = draft.components[0];
    const entry =
      projects?.type === "projects" ? projects.data.entries[0] : undefined;
    if (!entry?.caseStudy) throw new Error("Case study missing");
    const figure = "11111111-1111-4111-8111-111111111111";
    const bare = "22222222-2222-4222-8222-222222222222";
    entry.caseStudy.body = {
      type: "doc",
      content: [
        {
          type: "heading",
          attrs: { level: 2 },
          content: [{ type: "text", text: "Why" }],
        },
        ...richText("It <works>.").content,
        { type: "image", attrs: { assetId: figure, alt: "The mixer & me" } },
        { type: "image", attrs: { assetId: bare, alt: " " } },
      ],
    };
    const {
      id: _id,
      caseStudyPath: _path,
      ...project
    } = projectPortfolio(draft, {
      assetOrigins: [],
      resolveAsset: () => ({ state: "unavailable" }),
    }).components.flatMap((component) =>
      component.type === "projects" ? component.data.entries : [],
    )[0] ?? { id: "", caseStudyPath: "" };
    const expected = renderToStaticMarkup(
      <PortfolioCaseStudy
        project={project as Parameters<typeof PortfolioCaseStudy>[0]["project"]}
        document={entry.caseStudy.body}
        images={(id) => ({
          state: "ready",
          url: `${ASSET_ORIGIN}/assets/${id}`,
          alt: "",
        })}
        index={0}
      />,
    ).replace(/<link rel="preload"[^>]*\/>/g, "");
    expect(expected.match(/<figcaption>/g)).toHaveLength(1);
    // The page's title is its h1, so the body's top heading is an h2.
    expect(expected).toContain("<h2><span>Why</span></h2>");
    expect(expected).toContain("The mixer &amp; me</figcaption>");
    expect(
      await prepare(
        [{ kind: "case-pages", index: 0 }],
        memorySource(draft, new Map(), [
          { path: "$.components[0].data.entries[0]", slug: "mixer" },
        ]),
      ),
    ).toBe(expected);
  });
});
