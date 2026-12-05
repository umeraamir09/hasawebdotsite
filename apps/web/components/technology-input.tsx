"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useStore } from "zustand";
import type { DraftController } from "../lib/draft/controller";
import type { FieldPath } from "../lib/draft/types";
import { editEditorField } from "../lib/editor/fields";
import { matchSkills, splitTyped } from "../lib/guide/skill-suggestions";
import { AnchoredSurface, revealOption } from "./anchored-overlay";
import { SkillLogoMark } from "./skill-logo-mark";
import { Icon } from "./workbench";
import "./technology-input.css";

// A project's technologies as pills inside one field. A comma, Enter or a
// pasted list adds them; Backspace in the empty field takes the last one
// back. Suggestions start with the owner's own skills.
export function TechnologyInput({
  controller,
  path,
  technologies,
  disabled,
}: {
  controller: DraftController;
  path: FieldPath;
  technologies: readonly string[];
  disabled: boolean;
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const field = useRef<HTMLDivElement>(null);
  const [text, setText] = useState("");
  const [active, setActive] = useState(0);
  const [closed, setClosed] = useState(false);
  const [message, setMessage] = useState("");
  const working = useStore(controller.store, (state) => state.working);
  const skills = (working?.components ?? []).flatMap((component) =>
    component.type === "skills"
      ? component.data.entries.map((entry) => entry.name)
      : [],
  );
  const listed = technologies.filter((name) => name.trim());
  const options = closed ? [] : matchSkills(text, listed, 5, skills);
  const highlighted = options[Math.min(active, options.length - 1)];
  const highlightedIndex = highlighted ? options.indexOf(highlighted) : -1;
  const { ownerId } = controller.identity;
  useEffect(() => {
    if (highlightedIndex < 0) return;
    revealOption(document.getElementById(`${id}-option-${highlightedIndex}`));
  }, [highlightedIndex, id]);

  function save(next: string[]) {
    const accepted = editEditorField(controller, path, next);
    setMessage(
      accepted
        ? ""
        : "This draft cannot fit more technologies. Shorten text and try again.",
    );
    return accepted;
  }
  // Adds names that are not listed yet, ignoring case.
  function add(names: readonly string[]) {
    const taken = new Set(listed.map((name) => name.toLowerCase()));
    const fresh = names.filter((name) => {
      const key = name.toLowerCase();
      if (taken.has(key)) return false;
      taken.add(key);
      return true;
    });
    return fresh.length === 0 || save([...listed, ...fresh]);
  }
  function type(value: string) {
    const { done, rest } = splitTyped(value);
    if (done.length > 0 && !add(done)) return;
    setText(done.length > 0 ? rest.trimStart() : rest);
    setActive(0);
    setClosed(false);
  }
  function commit(name: string) {
    const trimmed = name.trim();
    if (trimmed && add([trimmed])) {
      setText("");
      setActive(0);
    }
  }
  return (
    <div className="technology-input" data-technologies="">
      <label htmlFor={id} className="wb-field-label">
        Technologies
      </label>
      <div className="technology-field" ref={field}>
        {/* biome-ignore lint/a11y/noStaticElementInteractions: a click on the box's empty space focuses its input, which keyboard users reach directly. */}
        {/* biome-ignore lint/a11y/useKeyWithClickEvents: as above. */}
        <div
          className="technology-box"
          data-disabled={disabled ? "" : undefined}
          onClick={(event) => {
            if (event.target === event.currentTarget) input.current?.focus();
          }}
        >
          {listed.length > 0 && (
            <ul className="technology-pills" aria-label="Technologies">
              {listed.map((name) => (
                <li key={name} className="technology-pill">
                  <SkillLogoMark ownerId={ownerId} name={name} size={18} />
                  <span>{name}</span>
                  <button
                    type="button"
                    aria-label={`Remove ${name}`}
                    disabled={disabled}
                    onClick={() => {
                      save(listed.filter((item) => item !== name));
                      input.current?.focus();
                    }}
                  >
                    <Icon name="x" size={12} />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <input
            ref={input}
            id={id}
            className="technology-text"
            value={text}
            placeholder={listed.length === 0 ? "Add a technology" : ""}
            role="combobox"
            aria-expanded={options.length > 0}
            aria-controls={options.length > 0 ? `${id}-options` : undefined}
            aria-autocomplete="list"
            aria-activedescendant={
              highlightedIndex >= 0
                ? `${id}-option-${highlightedIndex}`
                : undefined
            }
            autoComplete="off"
            disabled={disabled}
            onChange={(event) => type(event.target.value)}
            onBlur={() => {
              commit(text);
              setClosed(true);
            }}
            onKeyDown={(event) => {
              if (event.key === "ArrowDown" && options.length > 0) {
                event.preventDefault();
                setActive((value) => (value + 1) % options.length);
              } else if (event.key === "ArrowUp" && options.length > 0) {
                event.preventDefault();
                setActive(
                  (value) => (value - 1 + options.length) % options.length,
                );
              } else if (event.key === "Escape" && options.length > 0) {
                event.preventDefault();
                event.stopPropagation();
                setClosed(true);
              } else if (event.key === "Enter" && text.trim()) {
                event.preventDefault();
                commit(highlighted ?? text);
              } else if (
                event.key === "Backspace" &&
                text === "" &&
                listed.length > 0
              ) {
                event.preventDefault();
                const last = listed.at(-1) ?? "";
                if (save(listed.slice(0, -1))) setText(last);
              }
            }}
          />
        </div>
        <AnchoredSurface
          open={options.length > 0}
          anchorRef={field}
          width="anchor"
          layer="above"
          id={`${id}-options`}
          role="listbox"
          aria-label="Suggested technologies"
          data-anchored-overlay=""
          className="technology-options"
          onPointerDown={(event) => event.stopPropagation()}
          onMouseDown={(event) => event.preventDefault()}
        >
          {options.map((name, index) => (
            // biome-ignore lint/a11y/useKeyWithClickEvents: options are chosen from the combobox with the arrow keys and Enter.
            <div
              key={name}
              id={`${id}-option-${index}`}
              role="option"
              tabIndex={-1}
              aria-selected={name === highlighted}
              className="technology-option"
              onClick={() => commit(name)}
            >
              <SkillLogoMark
                ownerId={ownerId}
                name={name}
                fallback={<span className="skill-logo-slot" />}
              />
              {name}
            </div>
          ))}
        </AnchoredSurface>
      </div>
      {message && (
        <p className="wb-field-error" role="alert">
          {message}
        </p>
      )}
    </div>
  );
}
