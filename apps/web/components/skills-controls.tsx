"use client";

import { useId, useRef, useState } from "react";
import { useStore } from "zustand";
import type { DraftController } from "../lib/draft/controller";
import { moveEditorItem } from "../lib/editor/components";
import { readEditorField } from "../lib/editor/fields";
import {
  addSkill,
  addSkillCategory,
  duplicateSkill,
  removeSkill,
  removeSkillCategory,
  setSkillCategory,
} from "../lib/editor/skills";
import { DraftTextField } from "./draft-text-field";
import { EntryList } from "./entry-card";
import { OrderedItems } from "./ordered-items";
import { SkillLogoPicker } from "./skill-logo-picker";
import { Button } from "./workbench";

export function SkillsControls(props: {
  controller: DraftController;
  componentId: string;
  disabled: boolean;
  reveal?: boolean;
}) {
  return (
    <Controls
      key={`${props.controller.scopeKey}:${props.componentId}`}
      {...props}
    />
  );
}

function Controls({
  controller,
  componentId,
  disabled,
  reveal = false,
}: {
  controller: DraftController;
  componentId: string;
  disabled: boolean;
  reveal?: boolean;
}) {
  const state = useStore(controller.store);
  const prefix = useId();
  const section = useRef<HTMLElement>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [openIds, setOpenIds] = useState<Record<string, boolean>>({});
  const component = state.working?.components.find(
    (item) => item.id === componentId,
  );
  if (component?.type !== "skills") return null;
  const inactive =
    disabled || state.suspended || state.error === "owner_changed";
  const { entries, categories } = component.data;
  const base = ["components", { id: componentId }, "data"];
  const focus = (selector: string) =>
    requestAnimationFrame(() =>
      section.current?.querySelector<HTMLElement>(selector)?.focus(),
    );
  const full =
    "This draft cannot fit more skills. Shorten text or remove unused content and try again.";
  return (
    <section
      ref={section}
      aria-label="Skills and technologies controls"
      className="skills-controls"
    >
      <EntryList
        label="Skills"
        disabled={inactive}
        onMove={(id, target) =>
          moveEditorItem(controller, id, target, {
            componentId,
            collection: "entries",
          })
        }
        items={entries.map((entry, index) => {
          const path = [...base, "entries", { id: entry.id }];
          const summary = entry.name || `Skill ${index + 1}`;
          const raw = Object.keys(state.inputs).some((key) =>
            key.includes(entry.id),
          );
          return {
            id: entry.id,
            summary,
            expanded: openIds[entry.id] ?? raw,
            onToggle: () =>
              setOpenIds((current) => ({
                ...current,
                [entry.id]: !(current[entry.id] ?? raw),
              })),
            extra: { "data-skill-id": entry.id },
            actions: (
              <>
                <Button
                  kind="secondary"
                  size="s"
                  disabled={inactive}
                  onClick={() => {
                    const id = duplicateSkill(
                      controller,
                      componentId,
                      entry.id,
                    );
                    setMessage(id ? "Skill copied." : full);
                    if (id)
                      setOpenIds((current) => ({ ...current, [id]: true }));
                  }}
                >
                  Duplicate skill
                </Button>
                <Button
                  kind="secondary"
                  size="s"
                  onClick={() => setRemoving(entry.id)}
                >
                  Remove skill
                </Button>
                {removing === entry.id && (
                  <fieldset aria-label="Confirm skill removal">
                    <p>
                      Remove this skill and its entered content? Your public
                      site changes after Publish.
                    </p>
                    <Button
                      kind="danger"
                      size="s"
                      onClick={() => {
                        removeSkill(controller, componentId, entry.id);
                        setRemoving(null);
                        focus("[data-add-skill]");
                      }}
                    >
                      Confirm remove skill
                    </Button>
                    <Button
                      kind="secondary"
                      size="s"
                      onClick={() => setRemoving(null)}
                    >
                      Keep skill
                    </Button>
                  </fieldset>
                )}
              </>
            ),
            body: (
              <>
                <DraftTextField
                  controller={controller}
                  disabled={inactive}
                  label="Skill name"
                  path={[...path, "name"]}
                  deferError
                  reveal={reveal}
                  error={
                    !readEditorField(state, [...path, "name"]).trim()
                      ? "Add a skill name before Publish."
                      : undefined
                  }
                />
                {categories.length > 0 && (
                  <div className="wb-field">
                    <label
                      className="wb-field-label"
                      htmlFor={`${prefix}-${entry.id}-category`}
                    >
                      Category (optional)
                    </label>
                    <div className="wb-field-box">
                      <select
                        className="wb-field-input"
                        id={`${prefix}-${entry.id}-category`}
                        value={entry.categoryId ?? ""}
                        onChange={(event) =>
                          setSkillCategory(
                            controller,
                            componentId,
                            entry.id,
                            event.target.value || null,
                          )
                        }
                      >
                        <option value="">Uncategorized</option>
                        {categories.map((category, categoryIndex) => (
                          <option key={category.id} value={category.id}>
                            {category.name || `Category ${categoryIndex + 1}`}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                )}
                <SkillLogoPicker
                  controller={controller}
                  componentId={componentId}
                  entry={entry}
                />
              </>
            ),
          };
        })}
      />
      <Button
        kind="secondary"
        data-add-skill
        disabled={inactive}
        onClick={() => {
          const id = addSkill(controller, componentId);
          setMessage(id ? "Skill ready to edit." : full);
          if (id) {
            setOpenIds((current) => ({ ...current, [id]: true }));
            focus(`[data-skill-id="${id}"] input`);
          }
        }}
      >
        Add skill
      </Button>
      <h3 className="wb-kicker">Categories</h3>
      {categories.length > 1 && (
        <OrderedItems
          label="Category order"
          disabled={inactive}
          items={categories.map((category, index) => ({
            id: category.id,
            label: category.name || `Category ${index + 1}`,
          }))}
          onMove={(id, target) =>
            moveEditorItem(controller, id, target, {
              componentId,
              collection: "categories",
            })
          }
        />
      )}
      {categories.map((category, index) => {
        const path = [...base, "categories", { id: category.id }];
        const members = entries.filter(
          (entry) => entry.categoryId === category.id,
        ).length;
        return (
          <fieldset
            key={category.id}
            disabled={inactive}
            className="skill-category"
            data-category-id={category.id}
          >
            <legend>
              Category {index + 1}
              {category.name ? ` · ${category.name}` : ""}
            </legend>
            <DraftTextField
              controller={controller}
              disabled={inactive}
              label="Category name"
              path={[...path, "name"]}
              deferError
              reveal={reveal}
              error={
                !readEditorField(state, [...path, "name"]).trim()
                  ? "Add a category name before Publish."
                  : undefined
              }
            />
            <Button
              kind="secondary"
              size="s"
              onClick={() => setRemoving(`category:${category.id}`)}
            >
              Remove category
            </Button>
            {removing === `category:${category.id}` && (
              <fieldset aria-label="Confirm category removal">
                <p>
                  Remove this category?{" "}
                  {members
                    ? `Its ${members} ${members === 1 ? "skill stays" : "skills stay"} in your list as uncategorized.`
                    : "It has no skills."}{" "}
                  Your public site changes after Publish.
                </p>
                <Button
                  kind="danger"
                  size="s"
                  onClick={() => {
                    removeSkillCategory(controller, componentId, category.id);
                    setRemoving(null);
                    focus("[data-add-category]");
                  }}
                >
                  Confirm remove category
                </Button>
                <Button
                  kind="secondary"
                  size="s"
                  onClick={() => setRemoving(null)}
                >
                  Keep category
                </Button>
              </fieldset>
            )}
          </fieldset>
        );
      })}
      <Button
        kind="secondary"
        data-add-category
        disabled={inactive}
        onClick={() => {
          const id = addSkillCategory(controller, componentId);
          setMessage(id ? "Category ready to edit." : full);
          if (id) focus(`[data-category-id="${id}"] input`);
        }}
      >
        Add category
      </Button>
      <p role="status">{message}</p>
    </section>
  );
}
