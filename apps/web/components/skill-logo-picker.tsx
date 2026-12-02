"use client";

import { useEffect, useId, useState } from "react";
import type { DraftController } from "../lib/draft/controller";
import {
  resolveSkillLogo,
  type SkillLogo,
  searchSkillLogos,
  skillLogoImage,
} from "../lib/editor/skill-logos";
import { setSkillIcon } from "../lib/editor/skills";
import { Field, FilterChip, Glyph } from "./workbench";
import "./skill-logo-picker.css";

// The name after the set prefix: "logos:docker-icon" shows as "docker-icon".
const iconName = (id: string) => id.slice(id.indexOf(":") + 1);
const WAIT_MS = 300;

function Chip({ logo }: { logo: SkillLogo | null }) {
  return (
    <span className="skill-logo-chip" aria-hidden="true">
      {logo && (
        // biome-ignore lint/performance/noImgElement: a data URL of cleaned SVG, drawn as an image so it cannot run script
        <img alt="" height={24} src={skillLogoImage(logo.svg)} width={24} />
      )}
    </span>
  );
}

// Runs `load` after the user pauses, and aborts it when its inputs change.
function useDebounced<T>(
  load: (signal: AbortSignal) => Promise<T>,
  inputs: readonly unknown[],
  enabled: boolean,
): T | undefined {
  const [value, setValue] = useState<T>();
  // biome-ignore lint/correctness/useExhaustiveDependencies: `inputs` lists what `load` reads.
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      load(controller.signal).then(
        (next) => {
          if (!controller.signal.aborted) setValue(next);
        },
        () => {
          if (!controller.signal.aborted) setValue(undefined);
        },
      );
    }, WAIT_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [enabled, ...inputs]);
  return value;
}

export function SkillLogoPicker({
  controller,
  componentId,
  entry,
}: {
  controller: DraftController;
  componentId: string;
  entry: { id: string; name: string; iconId?: string | undefined };
}) {
  const { ownerId } = controller.identity;
  const panel = useId();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  // What this skill shows now: the owner's pick, or the automatic match. A
  // lookup that has not answered yet leaves the chip empty.
  const shown = useDebounced(
    (signal) => resolveSkillLogo(ownerId, entry, signal),
    [ownerId, entry.name, entry.iconId],
    true,
  );
  const results = useDebounced(
    (signal) => searchSkillLogos(ownerId, query, signal),
    [ownerId, query],
    open && query.trim().length > 0,
  );
  const choose = (iconId: string | null) =>
    setSkillIcon(controller, componentId, entry.id, iconId);
  const label =
    entry.iconId === "none"
      ? "No logo"
      : shown
        ? iconName(shown.iconId)
        : "No logo";
  return (
    <div className="skill-logo">
      <button
        type="button"
        className="skill-logo-toggle"
        aria-controls={panel}
        aria-expanded={open}
        onClick={() => {
          setOpen(!open);
          if (!open) setQuery(entry.name);
        }}
      >
        <Chip logo={entry.iconId === "none" ? null : (shown ?? null)} />
        <span>Logo: {label}</span>
        <Glyph name={open ? "chevron-up" : "chevron-down"} size={16} />
      </button>
      {open && (
        <fieldset
          id={panel}
          className="skill-logo-panel"
          aria-label="Choose a logo"
        >
          <div className="skill-logo-choices">
            <FilterChip
              selected={entry.iconId === undefined}
              onClick={() => choose(null)}
            >
              Automatic
            </FilterChip>
            <FilterChip
              selected={entry.iconId === "none"}
              onClick={() => choose("none")}
            >
              No logo
            </FilterChip>
          </div>
          <Field
            label="Search logos"
            lead="search"
            type="search"
            maxLength={100}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          {results && results.length > 0 && (
            <ul className="skill-logo-results">
              {results.map((logo) => (
                <li key={logo.iconId}>
                  <button
                    type="button"
                    aria-label={logo.iconId}
                    aria-pressed={entry.iconId === logo.iconId}
                    onClick={() => choose(logo.iconId)}
                  >
                    <Chip logo={logo} />
                    <span>{iconName(logo.iconId)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </fieldset>
      )}
    </div>
  );
}
