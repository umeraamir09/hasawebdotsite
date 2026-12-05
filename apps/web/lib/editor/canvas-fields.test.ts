import { FIELD_TEXT_MAX } from "@hasaweb/components/browser";
import {
  BIO_MAX,
  DRAFT_MAX_BYTES,
  type RichTextDocument,
} from "@hasaweb/schema";
import { afterEach, expect, it } from "vitest";
import { createDraftController } from "../draft/controller";
import { fixtureTransport, memoryStorage } from "../draft/test-fixtures";
import {
  applyCanvasEdit,
  canvasDraftField,
  canvasFieldIssues,
  canvasFieldOf,
} from "./canvas-fields";
import { addCaseStudy, caseStudyImageFits } from "./case-studies";
import { addEditorComponent } from "./components";
import { UNFINISHED_INPUT } from "./fields";
import { addProject } from "./projects";
import { addWorkEntry } from "./work-experience";

const controllers: ReturnType<typeof createDraftController>[] = [];
afterEach(() => {
  for (const controller of controllers.splice(0)) controller.dispose();
});
async function setup() {
  const network = fixtureTransport();
  const controller = createDraftController({
    ownerId: "owner-a",
    portfolioId: "portfolio-a",
    context: "content",
    transport: network.transport,
    storage: memoryStorage(),
    coordinator: {
      exclusive: true,
      run: (work) => work(),
      publish: () => {},
      publishAttempt: () => {},
      close: () => {},
    },
  });
  controllers.push(controller);
  await controller.initialize();
  const draft = controller.store.getState().working;
  if (!draft) throw new Error("Missing draft");
  controller.update({ ...draft, components: [], samples: {} });
  const projects = addEditorComponent(controller, "projects");
  const work = addEditorComponent(controller, "work-experience");
  const text = addEditorComponent(controller, "text");
  if (!projects || !work || !text) throw new Error("Missing sections");
  const project = addProject(controller, projects);
  const role = addWorkEntry(controller, work);
  if (!project || !role) throw new Error("Missing entries");
  return { controller, projects, work, text, project, role };
}
const working = (controller: ReturnType<typeof createDraftController>) => {
  const draft = controller.store.getState().working;
  if (!draft) throw new Error("Missing draft");
  return draft;
};

it("allows only the canvas text fields of sections and entries that exist", async () => {
  const { controller, projects, work, text, project, role } = await setup();
  const draft = working(controller);
  expect(canvasDraftField(draft, "profile.bio")).toEqual(["profile", "bio"]);
  expect(canvasDraftField(draft, `components.${text}.title`)).toEqual([
    "components",
    { id: text },
    "data",
    "title",
  ]);
  expect(
    canvasDraftField(draft, `components.${projects}.entries.${project}.title`),
  ).toEqual([
    "components",
    { id: projects },
    "data",
    "entries",
    { id: project },
    "title",
  ]);
  expect(
    canvasDraftField(draft, `components.${work}.entries.${role}.organization`),
  ).not.toBeNull();
  for (const path of [
    // Not a canvas text field.
    "profile.avatar",
    "profile.decorationId",
    "appearance.themeId",
    "seo.title",
    "requestedSubdomain",
    `components.${projects}.entries.${project}.codeUrl`,
    `components.${projects}.entries.${project}.caseStudy`,
    `components.${projects}.entries.${project}.image`,
    // A field another section type has.
    `components.${projects}.title`,
    `components.${projects}.entries.${project}.role`,
    `components.${work}.entries.${role}.title`,
    `components.${text}.entries.${project}.title`,
    // An entry or section that is not in this draft.
    `components.${projects}.entries.${role}.title`,
    `components.missing.title`,
    // Prototype and path tricks.
    "profile.__proto__",
    "components.__proto__.title",
    `components.${text}.title.extra`,
    `components.${text}..title`,
  ])
    expect(canvasDraftField(draft, path), path).toBeNull();
});

it("applies canvas edits through the controller with history and unfinished input", async () => {
  const { controller, projects, project } = await setup();
  const path = `components.${projects}.entries.${project}.summary`;
  expect(applyCanvasEdit(controller, path, "A summary")).not.toBeNull();
  const component = working(controller).components.find(
    (item) => item.id === projects,
  );
  expect(
    component?.type === "projects" && component.data.entries[0]?.summary,
  ).toBe("A summary");
  expect(applyCanvasEdit(controller, "seo.title", "Nope")).toBeNull();
  expect(applyCanvasEdit(controller, "profile.avatar", "x")).toBeNull();
  // Text the draft cannot fit stays in this browser and is marked on the
  // canvas field.
  const huge = "x".repeat(DRAFT_MAX_BYTES);
  expect(applyCanvasEdit(controller, path, huge)).not.toBeNull();
  expect(canvasFieldIssues(controller.store.getState())).toEqual([
    { path, message: UNFINISHED_INPUT, value: huge.slice(0, FIELD_TEXT_MAX) },
  ]);
  applyCanvasEdit(controller, path, "Shorter");
  expect(canvasFieldIssues(controller.store.getState())).toEqual([]);
  controller.history.seal();
  expect(controller.history.canUndo()).toBe(true);
});

it("marks a bio over the Publish limit and maps checklist targets to canvas fields", async () => {
  const { controller, work, role } = await setup();
  applyCanvasEdit(controller, "profile.bio", "x".repeat(BIO_MAX + 1));
  expect(canvasFieldIssues(controller.store.getState())).toEqual([
    {
      path: "profile.bio",
      message: `Shorten your bio to ${BIO_MAX} characters.`,
    },
  ]);
  const draft = working(controller);
  expect(canvasFieldOf(draft, ["profile", "name"])).toBe("profile.name");
  expect(canvasFieldOf(draft, ["profile", "avatar"])).toBeNull();
  expect(
    canvasFieldOf(draft, [
      "components",
      { id: work },
      "data",
      "entries",
      { id: role },
      "description",
    ]),
  ).toBe(`components.${work}.entries.${role}.description`);
  expect(
    canvasFieldOf(draft, [
      "components",
      { id: work },
      "data",
      "entries",
      { id: role },
      "startDate",
    ]),
  ).toBeNull();
});

const body = (text: string): RichTextDocument => ({
  type: "doc",
  content: [
    {
      type: "paragraph",
      content: [{ type: "text", text, marks: [{ type: "bold" }] }],
    },
  ],
});

it("applies a text section body sent as JSON and keeps an oversized one whole", async () => {
  const { controller, projects, project, text } = await setup();
  const path = `components.${text}.body`;
  expect(canvasDraftField(working(controller), path)).toEqual([
    "components",
    { id: text },
    "data",
    "body",
  ]);
  // Only text sections have a body, and only as JSON.
  expect(
    canvasDraftField(working(controller), `components.${projects}.body`),
  ).toBeNull();
  expect(
    canvasDraftField(
      working(controller),
      `components.${projects}.entries.${project}.body`,
    ),
  ).toBeNull();
  expect(applyCanvasEdit(controller, path, "{not json")).toBeNull();
  expect(
    applyCanvasEdit(controller, path, JSON.stringify(body("Hello"))),
  ).not.toBeNull();
  const section = working(controller).components.find(
    (item) => item.id === text,
  );
  expect(section?.type === "text" && section.data.body).toEqual(body("Hello"));
  // A body over the draft budget stays in this browser and goes back to the
  // canvas whole, as JSON that parses.
  const huge = body("x".repeat(DRAFT_MAX_BYTES));
  applyCanvasEdit(controller, path, JSON.stringify(huge));
  const [issue] = canvasFieldIssues(controller.store.getState());
  expect(issue?.path).toBe(path);
  expect(JSON.parse(issue?.value ?? "")).toEqual(huge);
  expect(
    canvasFieldOf(working(controller), [
      "components",
      { id: text },
      "data",
      "body",
    ]),
  ).toBe(path);
});

it("accepts a sample text section from either canvas field in one step", async () => {
  const { controller, text } = await setup();
  const seeded = structuredClone(working(controller));
  const section = seeded.components.find((item) => item.id === text);
  if (section?.type !== "text") throw new Error("Missing text section");
  section.data.title = "Sample title";
  section.data.body = body("Sample body");
  seeded.samples[`components.${text}`] = true;
  controller.update(seeded);
  controller.history.seal();
  applyCanvasEdit(
    controller,
    `components.${text}.body`,
    JSON.stringify(body("Mine")),
  );
  const accepted = working(controller);
  const edited = accepted.components.find((item) => item.id === text);
  expect(accepted.samples[`components.${text}`]).toBeUndefined();
  expect(edited?.type === "text" && edited.data.title).toBe("");
  expect(edited?.type === "text" && edited.data.body).toEqual(body("Mine"));
  controller.history.seal();
  controller.history.undo();
  const restored = working(controller);
  expect(restored.samples[`components.${text}`]).toBe(true);
  const back = restored.components.find((item) => item.id === text);
  expect(back?.type === "text" && back.data.title).toBe("Sample title");
});

const IMAGE_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const IMAGE_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const withImage = (assetId: string) => ({
  type: "doc",
  content: [
    { type: "paragraph", content: [{ type: "text", text: "Intro" }] },
    { type: "image", attrs: { assetId, alt: "Diagram" } },
  ],
});
const caseStudyOf = (
  controller: ReturnType<typeof createDraftController>,
  projects: string,
  project: string,
) => {
  const section = working(controller).components.find(
    (item) => item.id === projects,
  );
  return section?.type === "projects"
    ? section.data.entries.find((entry) => entry.id === project)?.caseStudy
    : undefined;
};

it("edits a case study body only on a project that has one", async () => {
  const { controller, projects, project } = await setup();
  const path = `components.${projects}.entries.${project}.caseStudy.body`;
  expect(canvasDraftField(working(controller), path)).toBeNull();
  expect(addCaseStudy(controller, projects, project, [])).toBe(true);
  const field = [
    "components",
    { id: projects },
    "data",
    "entries",
    { id: project },
    "caseStudy",
    "body",
  ];
  expect(canvasDraftField(working(controller), path)).toEqual(field);
  expect(canvasFieldOf(working(controller), field)).toBe(path);
  expect(
    canvasDraftField(
      working(controller),
      `components.${projects}.entries.${project}.caseStudy.slug`,
    ),
  ).toBeNull();
  applyCanvasEdit(controller, path, JSON.stringify(body("Why it exists")));
  expect(caseStudyOf(controller, projects, project)?.body).toEqual(
    body("Why it exists"),
  );
});

it("takes only images the case study has or the editor uploaded", async () => {
  const { controller, projects, project } = await setup();
  addCaseStudy(controller, projects, project, []);
  const path = `components.${projects}.entries.${project}.caseStudy.body`;
  // An id the canvas made up is not applied.
  expect(
    applyCanvasEdit(controller, path, JSON.stringify(withImage(IMAGE_A))),
  ).toBeNull();
  expect(caseStudyOf(controller, projects, project)?.body.content).toEqual([]);
  // An upload this session issued is.
  expect(
    applyCanvasEdit(
      controller,
      path,
      JSON.stringify(withImage(IMAGE_A)),
      new Set([IMAGE_A]),
    ),
  ).not.toBeNull();
  // The body's own image stays editable, such as its description.
  const described = withImage(IMAGE_A);
  described.content[1] = {
    type: "image",
    attrs: { assetId: IMAGE_A, alt: "The pipeline" },
  };
  expect(
    applyCanvasEdit(controller, path, JSON.stringify(described)),
  ).not.toBeNull();
  // Swapping it for another asset is not.
  expect(
    applyCanvasEdit(controller, path, JSON.stringify(withImage(IMAGE_B))),
  ).toBeNull();
  expect(caseStudyOf(controller, projects, project)?.body).toEqual(described);
});

it("checks that one more image fits the draft budget", async () => {
  const { controller, projects, project } = await setup();
  addCaseStudy(controller, projects, project, []);
  expect(
    caseStudyImageFits(working(controller), projects, project, IMAGE_A),
  ).toBe(true);
  const full = structuredClone(working(controller));
  const section = full.components.find((item) => item.id === projects);
  const entry =
    section?.type === "projects"
      ? section.data.entries.find((item) => item.id === project)
      : undefined;
  if (!entry?.caseStudy) throw new Error("Missing case study");
  // Fill the body to just under the budget with one long paragraph.
  const size = new TextEncoder().encode(JSON.stringify(full)).byteLength;
  entry.caseStudy.body = body("x".repeat(DRAFT_MAX_BYTES - size - 80));
  expect(caseStudyImageFits(full, projects, project, IMAGE_A)).toBe(false);
  expect(caseStudyImageFits(full, projects, "missing", IMAGE_A)).toBe(false);
});
