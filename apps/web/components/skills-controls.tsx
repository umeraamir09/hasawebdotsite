"use client";

import { useId, useRef, useState } from "react";
import { useStore } from "zustand";
import type { DraftController } from "../lib/draft/controller";
import { moveEditorItem } from "../lib/editor/components";
import { readEditorField } from "../lib/editor/fields";
import { sectionSpriteUrl } from "../lib/editor/sections";
import {
  addSkill,
  addSkillCategory,
  removeSkill,
  removeSkillCategory,
  setSkillCategory,
} from "../lib/editor/skills";
import { ConfirmRemoval } from "./confirm-removal";
import { DraftTextField } from "./draft-text-field";
import { ItemList } from "./item-list";
import { SkillLogoPicker } from "./skill-logo-picker";
import { useRemovalToast } from "./use-removal-toast";
import { Button } from "./workbench";

export function SkillsControls(props: {
  controller: DraftController;
  componentId: string;
  disabled: boolean;
  openItem?: string | null | undefined;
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
  openItem,
}: {
  controller: DraftController;
  componentId: string;
  disabled: boolean;
  openItem?: string | null | undefined;
}) {
  const state = useStore(controller.store);
  const prefix = useId();
  const section = useRef<HTMLElement>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  const removed = useRemovalToast(controller);
  const [message, setMessage] = useState("");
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
  const sprite = <img src={sectionSpriteUrl("skills")} alt="" />;
  return (
    <section
      ref={section}
      aria-label="Skills and technologies controls"
      className="section-editor skills-controls"
    >
      {entries.length > 0 && (
        <ItemList
          label="Skill order"
          disabled={inactive}
          open={openItem}
          onMove={(id, target) =>
            moveEditorItem(controller, id, target, {
              componentId,
              collection: "entries",
            })
          }
          items={entries.map((entry, index) => {
            const path = [...base, "entries", { id: entry.id }];
            const label = entry.name || `Skill ${index + 1}`;
            return {
              id: entry.id,
              label,
              lead: sprite,
              attributes: { "data-skill-id": entry.id },
              removeLabel: "Remove skill",
              onRemove: () => setRemoving(entry.id),
              children: (
                <>
                  <DraftTextField
                    controller={controller}
                    disabled={inactive}
                    label="Skill name"
                    path={[...path, "name"]}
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
                          id={`${prefix}-${entry.id}-category`}
                          className="wb-field-input"
                          disabled={inactive}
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
                  {removing === entry.id && (
                    <ConfirmRemoval
                      label="Confirm skill removal"
                      confirm="Confirm remove skill"
                      keep="Keep skill"
                      onConfirm={() => {
                        removeSkill(controller, componentId, entry.id);
                        removed("Skill removed");
                        setRemoving(null);
                        focus("[data-add-skill]");
                      }}
                      onKeep={() => setRemoving(null)}
                    />
                  )}
                </>
              ),
            };
          })}
        />
      )}
      <Button
        icon="plus"
        data-add-skill
        disabled={inactive}
        onClick={() => {
          const id = addSkill(controller, componentId);
          setMessage(id ? "Skill ready to edit." : full);
          if (id) focus(`[data-skill-id="${id}"] input`);
        }}
      >
        Add skill
      </Button>
      <h3 className="section-editor-kicker">Categories</h3>
      {categories.length > 0 && (
        <ItemList
          label="Category order"
          disabled={inactive}
          onMove={(id, target) =>
            moveEditorItem(controller, id, target, {
              componentId,
              collection: "categories",
            })
          }
          items={categories.map((category, index) => {
            const path = [...base, "categories", { id: category.id }];
            const members = entries.filter(
              (entry) => entry.categoryId === category.id,
            ).length;
            return {
              id: category.id,
              label: category.name || `Category ${index + 1}`,
              attributes: { "data-category-id": category.id },
              removeLabel: "Remove category",
              onRemove: () => setRemoving(`category:${category.id}`),
              children: (
                <>
                  <DraftTextField
                    controller={controller}
                    disabled={inactive}
                    label="Category name"
                    path={[...path, "name"]}
                    error={
                      !readEditorField(state, [...path, "name"]).trim()
                        ? "Add a category name before Publish."
                        : undefined
                    }
                  />
                  {removing === `category:${category.id}` && (
                    <ConfirmRemoval
                      label="Confirm category removal"
                      confirm="Confirm remove category"
                      keep="Keep category"
                      onConfirm={() => {
                        removeSkillCategory(
                          controller,
                          componentId,
                          category.id,
                        );
                        removed("Category removed");
                        setRemoving(null);
                        focus("[data-add-category]");
                      }}
                      onKeep={() => setRemoving(null)}
                    >
                      {members
                        ? `Its ${members} ${members === 1 ? "skill stays" : "skills stay"} in your list as uncategorized.`
                        : null}
                    </ConfirmRemoval>
                  )}
                </>
              ),
            };
          })}
        />
      )}
      <Button
        icon="plus"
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
      <p role="status" className="section-editor-status">
        {message}
      </p>
    </section>
  );
}
