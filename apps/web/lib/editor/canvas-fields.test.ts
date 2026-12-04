import { FIELD_TEXT_MAX } from "@hasaweb/components/browser";
import { BIO_MAX, DRAFT_MAX_BYTES } from "@hasaweb/schema";
import { afterEach, expect, it } from "vitest";
import { createDraftController } from "../draft/controller";
import { fixtureTransport, memoryStorage } from "../draft/test-fixtures";
import {
  applyCanvasEdit,
  canvasDraftField,
  canvasFieldIssues,
  canvasFieldOf,
} from "./canvas-fields";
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
