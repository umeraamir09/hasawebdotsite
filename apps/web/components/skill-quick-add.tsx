"use client";

import { useEffect, useId, useRef, useState } from "react";
import { matchSkills } from "../lib/guide/skill-suggestions";
import { AnchoredSurface, revealOption } from "./anchored-overlay";
import { SkillLogoMark } from "./skill-logo-mark";
import { Icon } from "./workbench";

// A text input that adds on Enter. With `suggest` it offers matching skill
// names; Enter adds the highlighted one, or the text as typed. The field
// keeps focus so a list of names can be typed one after another.
export function QuickAdd({
  label,
  placeholder,
  disabled,
  entered,
  suggest,
  ownerId,
  onAdd,
  ...rest
}: {
  label: string;
  placeholder: string;
  disabled: boolean;
  entered: readonly string[];
  suggest: boolean;
  // Suggestions show each skill's logo when this is set.
  ownerId?: string | undefined;
  onAdd: (name: string) => boolean;
  [attribute: `data-${string}`]: boolean | undefined;
}) {
  const id = useId();
  const field = useRef<HTMLDivElement>(null);
  const [text, setText] = useState("");
  const [active, setActive] = useState(0);
  const [closed, setClosed] = useState(false);
  const options = suggest && !closed ? matchSkills(text, entered, 5) : [];
  const highlighted = options[Math.min(active, options.length - 1)];
  const highlightedIndex = highlighted ? options.indexOf(highlighted) : -1;
  useEffect(() => {
    if (highlightedIndex < 0) return;
    revealOption(document.getElementById(`${id}-option-${highlightedIndex}`));
  }, [highlightedIndex, id]);

  function add(name: string) {
    if (!onAdd(name)) return;
    setText("");
    setActive(0);
    setClosed(false);
  }
  return (
    <div className="quick-add" ref={field}>
      <div className="quick-add-box">
        <Icon name="plus" size={16} />
        <label htmlFor={id} className="wb-visually-hidden">
          {label}
        </label>
        <input
          {...rest}
          id={id}
          className="quick-add-input"
          value={text}
          placeholder={placeholder}
          {...(suggest && {
            role: "combobox",
            "aria-expanded": options.length > 0,
            "aria-controls": options.length > 0 ? `${id}-options` : undefined,
            "aria-autocomplete": "list" as const,
            "aria-activedescendant":
              highlightedIndex >= 0
                ? `${id}-option-${highlightedIndex}`
                : undefined,
          })}
          autoComplete="off"
          disabled={disabled}
          onChange={(event) => {
            setText(event.target.value);
            setActive(0);
            setClosed(false);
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
              setClosed(true);
            } else if (event.key === "Enter" && text.trim()) {
              event.preventDefault();
              add(highlighted ?? text);
            }
          }}
        />
        {text.trim() && (
          <span className="quick-add-kbd" aria-hidden="true">
            ↵
          </span>
        )}
      </div>
      {suggest && (
        <AnchoredSurface
          open={options.length > 0}
          anchorRef={field}
          width="anchor"
          layer="above"
          id={`${id}-options`}
          role="listbox"
          aria-label="Suggested skills"
          data-anchored-overlay=""
          className="quick-add-options"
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
              className="quick-add-option"
              onClick={() => add(name)}
            >
              {ownerId && (
                <SkillLogoMark
                  ownerId={ownerId}
                  name={name}
                  fallback={<span className="skill-logo-slot" />}
                />
              )}
              {name}
            </div>
          ))}
        </AnchoredSurface>
      )}
    </div>
  );
}
