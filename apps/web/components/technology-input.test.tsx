// @vitest-environment jsdom
import { act, type ReactNode, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, it } from "vitest";
import { createDraftController } from "../lib/draft/controller";
import { fixtureTransport, memoryStorage } from "../lib/draft/test-fixtures";
import type { FieldPath } from "../lib/draft/types";
import { addEditorComponent } from "../lib/editor/components";
import { addProject } from "../lib/editor/projects";
import { TechnologyInput } from "./technology-input";
import { Popover } from "./workbench";

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const controllers: ReturnType<typeof createDraftController>[] = [];
let root: Root | undefined;
let host: HTMLElement | undefined;

afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  root = undefined;
  host = undefined;
  for (const controller of controllers.splice(0)) controller.dispose();
});

async function setup() {
  const controller = createDraftController({
    ownerId: "owner-a",
    portfolioId: "portfolio-a",
    context: "content",
    transport: fixtureTransport().transport,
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
  const componentId = addEditorComponent(controller, "projects");
  const projectId = componentId && addProject(controller, componentId);
  if (!componentId || !projectId) throw new Error("Missing project");
  const path: FieldPath = [
    "components",
    { id: componentId },
    "data",
    "entries",
    { id: projectId },
    "technologies",
  ];
  return { controller, path };
}

function Harness({
  controller,
  path,
}: {
  controller: ReturnType<typeof createDraftController>;
  path: FieldPath;
}) {
  const [open, setOpen] = useState(true);
  const technologies =
    controller.store
      .getState()
      .working?.components.find((item) => item.type === "projects")?.data
      .entries[0]?.technologies ?? [];
  return (
    <div className="setup-guide workbench">
      <section
        className="guide-card"
        data-clip=""
        style={{ overflow: "hidden", clipPath: "inset(0)" }}
      >
        <Popover
          label="Technologies"
          align="start"
          placement="auto"
          open={open}
          onOpenChange={setOpen}
          trigger={(props) => (
            <button type="button" {...props}>
              Technologies
            </button>
          )}
        >
          <TechnologyInput
            controller={controller}
            path={path}
            technologies={technologies}
            disabled={false}
          />
        </Popover>
      </section>
    </div>
  );
}

function render(node: ReactNode) {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  act(() => root?.render(node));
}

const input = () => {
  const found = document.querySelector<HTMLInputElement>(".technology-text");
  if (!found) throw new Error("No technology field");
  return found;
};

function typeInto(value: string) {
  const field = input();
  act(() => {
    const set = Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value",
    )?.set;
    set?.call(field, value);
    field.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

it("ports the technology list and its popover out of the clipping card", async () => {
  const { controller, path } = await setup();
  render(<Harness controller={controller} path={path} />);
  const clip = document.querySelector("[data-clip]");
  const panel = document.querySelector("[role='dialog']");
  if (!clip || !panel) throw new Error("Missing the technologies popover");
  expect(clip.contains(panel)).toBe(false);
  expect(panel.closest(".wb-overlay-root")).toBeTruthy();

  typeInto("t");
  const list = document.querySelector("[role='listbox']");
  if (!list) throw new Error("Missing suggestions");
  expect(clip.contains(list)).toBe(false);
  expect(list.closest(".wb-overlay-root")).not.toBe(
    panel.closest(".wb-overlay-root"),
  );
  expect(input().getAttribute("aria-expanded")).toBe("true");
  expect(input().getAttribute("aria-controls")).toBe(list.id);
  expect(input().getAttribute("aria-activedescendant")).toBe(
    list.querySelector("[role='option']")?.id,
  );

  act(() => {
    input().dispatchEvent(
      new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }),
    );
  });
  const options = [...list.querySelectorAll("[role='option']")];
  expect(input().getAttribute("aria-activedescendant")).toBe(options[1]?.id);
  expect(options[1]?.getAttribute("aria-selected")).toBe("true");

  act(() => {
    options[1]?.dispatchEvent(new Event("pointerdown", { bubbles: true }));
  });
  expect(document.querySelector("[role='dialog']")).toBe(panel);

  act(() => {
    input().dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "Escape",
        bubbles: true,
        cancelable: true,
      }),
    );
  });
  expect(document.querySelector("[role='listbox']")).toBeNull();
  expect(document.querySelector("[role='dialog']")).toBe(panel);

  typeInto("TypeScript");
  const choice = document.querySelector("[role='option']");
  act(() => choice?.dispatchEvent(new MouseEvent("click", { bubbles: true })));
  const saved = controller.store
    .getState()
    .working?.components.find((item) => item.type === "projects")?.data
    .entries[0]?.technologies;
  expect(saved).toEqual(["TypeScript"]);
});
