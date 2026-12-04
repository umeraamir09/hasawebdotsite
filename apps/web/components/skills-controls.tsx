"use client";

import { useId, useRef, useState } from "react";
import { useStore } from "zustand";
import type { DraftController } from "../lib/draft/controller";
import { moveEditorItem } from "../lib/editor/components";
import { readEditorField } from "../lib/editor/fields";
import { sectionSpriteUrl } from "../lib/editor/sections";
import {
  addNamedCategory,
  addNamedSkill,
  moveSkillsToEdge,
  removeSkill,
  removeSkillCategory,
  removeSkills,
  setSkillCategory,
  setSkillsCategory,
} from "../lib/editor/skills";
import { ConfirmRemoval } from "./confirm-removal";
import { DraftTextField } from "./draft-text-field";
import { ItemList } from "./item-list";
import { SkillLogoPicker } from "./skill-logo-picker";
import { QuickAdd } from "./skill-quick-add";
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
  const [target, setTarget] = useState<string | null>(null);
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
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
  const selected = entries.filter((entry) => picked.has(entry.id));
  const selectedIds = selected.map((entry) => entry.id);
  const togglePicked = (id: string, on: boolean) =>
    setPicked((current) => {
      const next = new Set(current);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  const targetCategory = categories.find((category) => category.id === target);
  const sprite = <img src={sectionSpriteUrl("skills")} alt="" />;
  return (
    <section
      ref={section}
      aria-label="Skills and technologies controls"
      className="section-editor skills-controls"
    >
      <QuickAdd
        label="Add a skill"
        placeholder="Type a skill, press Enter"
        disabled={inactive}
        entered={entries.map((entry) => entry.name)}
        suggest
        data-add-skill
        onAdd={(name) => {
          const id = addNamedSkill(
            controller,
            componentId,
            name,
            targetCategory?.id,
          );
          setMessage(id ? `${name.trim()} added.` : full);
          return id !== null;
        }}
      />
      {categories.length > 0 && (
        <fieldset className="quick-add-target">
          <legend className="wb-visually-hidden">
            Category for new skills
          </legend>
          <span className="quick-add-target-label" aria-hidden="true">
            Add to
          </span>
          {[{ id: null, name: "No category" }, ...categories].map(
            (category, index) => (
              <label key={category.id ?? "none"} className="quick-add-chip">
                <input
                  type="radio"
                  name={`${prefix}-target`}
                  checked={
                    (category.id ?? null) === (targetCategory?.id ?? null)
                  }
                  disabled={inactive}
                  onChange={() => setTarget(category.id)}
                />
                <span>{category.name || `Category ${index}`}</span>
              </label>
            ),
          )}
        </fieldset>
      )}
      {selected.length > 0 && (
        <div
          className="bulk-bar"
          role="toolbar"
          aria-label="Actions for selected skills"
        >
          <span className="bulk-count">{selected.length} selected</span>
          <Button
            size="s"
            disabled={inactive}
            onClick={() =>
              setPicked(
                selected.length === entries.length
                  ? new Set()
                  : new Set(entries.map((entry) => entry.id)),
              )
            }
          >
            {selected.length === entries.length ? "Clear" : "Select all"}
          </Button>
          {categories.length > 0 && (
            <select
              className="bulk-select"
              aria-label="Move selected skills to a category"
              disabled={inactive}
              value=""
              onChange={(event) => {
                const value = event.target.value;
                if (!value) return;
                const category = categories.find((item) => item.id === value);
                setSkillsCategory(
                  controller,
                  componentId,
                  selectedIds,
                  value === "none" ? null : value,
                );
                setMessage(
                  `${selected.length} skills moved to ${category?.name || "No category"}.`,
                );
              }}
            >
              <option value="">Set category</option>
              <option value="none">No category</option>
              {categories.map((category, index) => (
                <option key={category.id} value={category.id}>
                  {category.name || `Category ${index + 1}`}
                </option>
              ))}
            </select>
          )}
          <Button
            size="s"
            icon="arrow-up"
            disabled={inactive}
            onClick={() =>
              moveSkillsToEdge(controller, componentId, selectedIds, "start")
            }
          >
            To top
          </Button>
          <Button
            size="s"
            icon="arrow-down"
            disabled={inactive}
            onClick={() =>
              moveSkillsToEdge(controller, componentId, selectedIds, "end")
            }
          >
            To bottom
          </Button>
          <Button
            size="s"
            icon="trash"
            disabled={inactive}
            onClick={() => setRemoving("selected")}
          >
            Remove
          </Button>
          {removing === "selected" && (
            <ConfirmRemoval
              label="Confirm selected skills removal"
              confirm={`Remove ${selected.length} skills`}
              keep="Keep skills"
              onConfirm={() => {
                removeSkills(controller, componentId, selectedIds);
                removed(`${selected.length} skills removed`);
                setPicked(new Set());
                setRemoving(null);
                focus("[data-add-skill]");
              }}
              onKeep={() => setRemoving(null)}
            />
          )}
        </div>
      )}
      {entries.length > 0 && (
        <ItemList
          label="Skill order"
          autoOpen={false}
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
              select: {
                selected: picked.has(entry.id),
                onChange: (on) => togglePicked(entry.id, on),
              },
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
      <h3 className="section-editor-kicker">Categories</h3>
      <QuickAdd
        label="Add a category"
        placeholder="Group skills, e.g. Frontend"
        disabled={inactive}
        entered={[]}
        suggest={false}
        data-add-category
        onAdd={(name) => {
          const id = addNamedCategory(controller, componentId, name);
          setMessage(id ? `${name.trim()} category added.` : full);
          if (id) setTarget(id);
          return id !== null;
        }}
      />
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
              detail: String(members),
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
      <p role="status" className="section-editor-status">
        {message}
      </p>
    </section>
  );
}
