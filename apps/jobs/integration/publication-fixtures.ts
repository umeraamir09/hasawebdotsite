import {
  PortfolioCaseStudy,
  PortfolioProfile,
  PortfolioResume,
  PortfolioSection,
  projectPortfolio,
} from "@hasaweb/components";
import {
  createComponent,
  createEmptyDraft,
  type DraftDoc,
  richText,
  serializeDraft,
} from "@hasaweb/schema";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
export function makeDraft(kind: string): DraftDoc {
  const draft = createEmptyDraft({
    themeId: "leaf",
    fontId: "dm-sans",
    colorMode: "system",
  });
  draft.requestedSubdomain = "s8-fixture";
  draft.profile = {
    name: "عمر Example",
    bio: "I build <tools> & interfaces.\r\n😀",
    location: "Karachi",
    avatar: { assetId: "avatar", accepted: true, alt: "Portrait" },
    banner: { assetId: "banner", alt: "Banner" },
    faceReveal: {
      enabled: false,
      image: { assetId: "private-face", alt: "Keep private" },
    },
  };
  draft.links = [
    {
      id: "website",
      label: "Website",
      kind: "website",
      value: "https://example.test",
      showInProfile: true,
    },
  ];
  if (kind !== "small") {
    const text = createComponent("text", "text");
    text.data = {
      title: "Notes",
      body: richText('Useful work <safe> & "escaped".'),
    };
    const projects = createComponent("projects", "projects");
    projects.data.entries = [
      {
        id: "project",
        title: "Project",
        summary: "Summary",
        contribution: "Built it",
        technologies: ["TypeScript", "SQLite"],
        image: { assetId: "project-image", alt: "Project <&>" },
        codeUrl: "https://example.test/code",
        caseStudy: {
          slug: "project",
          body: {
            type: "doc",
            content: [
              {
                type: "paragraph",
                content: [{ type: "text", text: "Case study" }],
              },
            ],
          },
        },
      },
    ];
    const skills = createComponent("skills", "skills");
    skills.data = {
      categories: [{ id: "language", name: "Languages" }],
      entries: [
        { id: "ts", name: "TypeScript", categoryId: "language" },
        { id: "sql", name: "SQL" },
      ],
    };
    const work = createComponent("work-experience", "work");
    work.data.entries = [
      {
        id: "role",
        role: "Engineer",
        organization: "Studio",
        startDate: "2020-01",
        current: true,
        description: "Built useful things",
        organizationUrl: "https://example.test",
        logo: { assetId: "work-logo" },
        favicon: {
          assetId: "work-stale-favicon",
          sourceUrl: "https://example.test",
        },
      },
      {
        id: "role-icon",
        role: "Intern",
        organization: "Icon studio",
        startDate: "2018-06",
        endDate: "2018-09",
        current: false,
        description: "Showed the site icon",
        organizationUrl: "https://icon.example.test",
        favicon: {
          assetId: "work-favicon",
          sourceUrl: "https://icon.example.test",
        },
      },
      {
        id: "role-moved",
        role: "Analyst",
        organization: "Moved studio",
        startDate: "2016-06",
        endDate: "2016-09",
        current: false,
        description: "Its icon belongs to an older link",
        organizationUrl: "https://moved.example.test",
        favicon: {
          assetId: "work-old-favicon",
          sourceUrl: "https://old.example.test",
        },
      },
    ];
    draft.profile.resume = { assetId: "resume" };
    draft.components = [text, projects, skills, work];
  }
  if (kind === "privacy") {
    const sample = draft.components.find(
      (component) => component.type === "projects",
    );
    if (sample?.type !== "projects")
      throw new Error("Missing sample project fixture");
    sample.data.entries = [
      {
        id: "sample",
        title: "PRIVATE_SAMPLE",
        summary: "PRIVATE_SAMPLE",
        technologies: [],
        contribution: "",
        image: { assetId: "sample-only", alt: "PRIVATE_SAMPLE" },
      },
    ];
    draft.samples[`components.${sample.id}`] = true;
    const contact = createComponent("contact", "contact");
    contact.data.recipientId = "s8-portfolio";
    draft.components.push(contact);
    draft.links.push({
      id: "hidden-email",
      label: "PRIVATE_EMAIL",
      kind: "email",
      value: "private@example.test",
      showInProfile: false,
    });
  }
  // Long text goes in the location, which has no length limit; a bio over
  // 160 characters would block publication.
  if (kind === "unicode" || kind === "max") {
    const size = kind === "max" ? 1_048_576 : 80_000;
    const pattern = kind === "max" ? "x" : 'عمر😀\r\n\u0000<&>"\\';
    draft.profile.location = pattern.repeat(Math.floor(size / 20));
    if (kind === "max") {
      draft.profile.location = "";
      const base = Buffer.byteLength(serializeDraft(draft).json);
      draft.profile.location = "x".repeat(size - base);
    }
  }
  if (kind === "assets" || kind === "assets-face") {
    const projects = draft.components.find(
      (component) => component.type === "projects",
    );
    if (projects?.type !== "projects")
      throw new Error("Missing project fixture");
    const original = projects.data.entries[0];
    if (!original) throw new Error("Missing project entry");
    projects.data.entries = Array.from({ length: 24 }, (_, index) => {
      const entry = {
        ...original,
        id: `gallery-${index}`,
        title: `Gallery ${index}`,
        image: {
          assetId: `gallery-image-${index % 4}`,
          alt: `Image ${index} 😀 <&>`,
        },
      };
      if (index) delete entry.caseStudy;
      return entry;
    });
    original.caseStudy?.body.content.push({
      type: "image",
      attrs: { assetId: "case-image", alt: "Case image 😀 <&>" },
    });
  }
  if (kind === "dense") {
    draft.components = Array.from({ length: 3000 }, (_, index) => {
      const component = createComponent("text", `text-${index}`);
      component.data = { title: `Section ${index}`, body: richText("Body") };
      return component;
    });
  }
  if (kind === "deep") {
    let list: {
      type: "bulletList";
      content: {
        type: "listItem";
        content: [
          { type: "paragraph"; content: { type: "text"; text: string }[] },
          ...unknown[],
        ];
      }[];
    } = {
      type: "bulletList",
      content: [
        {
          type: "listItem",
          content: [
            { type: "paragraph", content: [{ type: "text", text: "Deep" }] },
          ],
        },
      ],
    };
    for (let n = 0; n < 8; n++)
      list = {
        type: "bulletList",
        content: [
          {
            type: "listItem",
            content: [
              {
                type: "paragraph",
                content: [{ type: "text", text: `Level ${n}` }],
              },
              list,
            ],
          },
        ],
      };
    const component = createComponent("text", "deep");
    component.data.title = "Deep structure";
    component.data.body = richText("Start");
    // Fixture parsing below validates the generated recursive tree.
    Reflect.set(component.data.body, "content", [list]);
    draft.components = [component];
  }
  if (kind === "description") {
    if (draft.profile.banner)
      draft.profile.banner.alt = '😀<&>"\r\n'.repeat(2000);
  }
  if (kind === "hands" || kind === "cat") draft.profile.decorationId = kind;
  // Phase 38: a decoration over both Face Reveal images, with a photo
  // description that needs escaping in its own streamed slot.
  if (kind === "cat-face") {
    draft.profile.decorationId = "cat";
    draft.profile.faceReveal = {
      enabled: true,
      image: { assetId: "private-face", alt: 'Me 😀 <&> "quoted"' },
    };
  }
  if (kind === "face" || kind === "assets-face")
    draft.profile.faceReveal.enabled = true;
  if (kind === "surrogate-boundary")
    draft.profile.location = `${"a".repeat(32763)}😀\ud800\r\n${"عمر<&>\u0000".repeat(5000)}`;
  if (kind === "surrogate") draft.profile.bio = "A\ud800B\udc00Z";
  return serializeDraft(draft).draft;
}
export function assetReferences(draft: DraftDoc) {
  const found = new Map<
    string,
    { id: string; purpose: string; svg?: boolean }
  >();
  function visit(value: unknown, path: string) {
    if (!value || typeof value !== "object") return;
    if ("assetId" in value && typeof value.assetId === "string") {
      const purpose =
        path === "profile.avatar"
          ? "avatar"
          : path === "profile.banner"
            ? "banner"
            : path === "profile.faceReveal.image"
              ? "face"
              : path === "seo.ogImage"
                ? "og"
                : path === "profile.resume"
                  ? "resume"
                  : path.endsWith(".image")
                    ? "project"
                    : path.endsWith(".logo") || path.endsWith(".favicon")
                      ? "logo"
                      : "case_study";
      // Fetched favicons are stored as cleaned SVG, uploaded logos as PNG.
      found.set(value.assetId, {
        id: value.assetId,
        purpose,
        ...(path.endsWith(".favicon") ? { svg: true } : {}),
      });
    }
    for (const [key, child] of Object.entries(value))
      visit(child, `${path ? `${path}.` : ""}${key}`);
  }
  visit(draft, "");
  return [...found.values()];
}
// The display projection carries the saved decoration, so the expected profile
// is exactly the shared renderer's output for the model.
function profileHtml(profile: import("@hasaweb/components").ProfileModel) {
  return renderToStaticMarkup(
    createElement(PortfolioProfile, { profile }),
  ).replace(/<link rel="preload"[^>]*\/>/g, "");
}
export function expected(draft: DraftDoc, id: string) {
  const model = projectPortfolio(draft, {
    assetOrigins: ["https://s8-assets.invalid"],
    resolveAsset: ({ assetId, purpose }) => {
      const url = `https://s8-assets.invalid/candidate/${id}/assets/${assetId}`;
      return {
        state: "ready",
        url,
        ...(purpose === "resume" ? { viewUrl: `${url}/view` } : {}),
      };
    },
    graph: "live",
    contact: "live",
  });
  return [
    profileHtml(model.profile),
    ...model.components.map((component) =>
      renderToStaticMarkup(createElement(PortfolioSection, { component })),
    ),
  ]
    .join("")
    .replace(/<link rel="preload"[^>]*\/>/g, "");
}

export function expectedPages(draft: DraftDoc, id: string) {
  const pages = [{ path: "/", html: expected(draft, id) }];
  const origin = "https://s8-assets.invalid";
  const image = (assetId: string, alt: string) => ({
    state: "ready" as const,
    url: `${origin}/candidate/${id}/assets/${assetId}`,
    alt,
  });
  const model = projectPortfolio(draft, {
    assetOrigins: [origin],
    resolveAsset: ({ assetId, purpose }) => ({
      ...image(assetId, ""),
      ...(purpose === "resume"
        ? { viewUrl: `${image(assetId, "").url}/view` }
        : {}),
    }),
    graph: "live",
    contact: "live",
  });
  let ordinal = 1;
  for (const component of draft.components) {
    if (
      component.type !== "projects" ||
      draft.samples[`components.${component.id}`]
    )
      continue;
    for (const entry of component.data.entries) {
      if (!entry.caseStudy) continue;
      // The projected card has the project's display fields and image.
      const section = model.components.find((item) => item.id === component.id);
      const card =
        section?.type === "projects"
          ? section.data.entries.find((item) => item.id === entry.id)
          : undefined;
      if (!card) throw new Error("Missing projected project");
      const { id: _id, caseStudyPath: _path, ...project } = card;
      const body = createElement(PortfolioCaseStudy, {
        project,
        document: entry.caseStudy.body,
        images: image,
        index: ordinal - 1,
      });
      pages.push({
        path: `/projects/${entry.caseStudy.slug}`,
        html: renderToStaticMarkup(body),
      });
      ordinal++;
    }
  }
  const resume = model.profile.resume;
  if (resume)
    pages.push({
      path: "/resume",
      html: renderToStaticMarkup(
        createElement(PortfolioResume, { file: resume }),
      ),
    });
  return pages.map((page) => ({
    ...page,
    html: page.html.replace(/<link rel="preload"[^>]*\/>/g, ""),
  }));
}
