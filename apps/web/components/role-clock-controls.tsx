"use client";

import { type DraftDoc, ROLE_MAX, ROLES_MAX } from "@hasaweb/schema";
import { useEffect, useId, useRef, useState } from "react";
import { useStore } from "zustand";
import type { DraftController } from "../lib/draft/controller";
import { editEditorField, readEditorField } from "../lib/editor/fields";
import {
  suggestTimeZone,
  timeZoneOptions,
  withClock,
  withRoleAdded,
  withRoleMoved,
  withRoleRemoved,
  withTimeZone,
} from "../lib/editor/role-clock";
import { Button, Field, Icon, IconButton, Toggle } from "./workbench";
import "./role-clock-controls.css";

const UNFINISHED =
  "Unfinished input stays in this browser. The preview keeps the last valid value.";
// The lookup waits for the owner to stop typing the location.
const LOOKUP_DELAY_MS = 800;

function useDraft(controller: DraftController, disabled: boolean) {
  const state = useStore(controller.store);
  const inactive =
    disabled || state.suspended || state.error === "owner_changed";
  const update = (change: (current: DraftDoc) => DraftDoc | null) => {
    const current = controller.store.getState().working;
    const next = current && change(current);
    if (inactive || !next) return false;
    controller.update(next);
    return true;
  };
  return { state, inactive, update };
}

// The role line's roles (Figma 512:792): add, edit, move and remove, up to
// five of at most 40 characters. Saves address roles by index, so a move or
// removal drops unfinished role input rather than apply it to another role.
export function RolesEditor({
  controller,
  disabled,
}: {
  controller: DraftController;
  disabled: boolean;
}) {
  const { state, inactive, update } = useDraft(controller, disabled);
  const [announcement, setAnnouncement] = useState("");
  const list = useRef<HTMLOListElement>(null);
  const draft = state.working;
  if (!draft) return null;
  const roles = draft.profile.roles ?? [];
  const focus = (selector: string) =>
    requestAnimationFrame(() =>
      list.current?.querySelector<HTMLElement>(selector)?.focus(),
    );
  const structural = (
    change: (current: DraftDoc) => DraftDoc | null,
    message: string,
    focusSelector?: string,
  ) => {
    for (const input of Object.values(controller.store.getState().inputs))
      if (input.path[0] === "profile" && input.path[1] === "roles")
        controller.clearInput(input.path);
    if (!update(change)) return;
    setAnnouncement(message);
    if (focusSelector) focus(focusSelector);
  };
  return (
    <fieldset className="roles-editor" data-publication-field="roles">
      <legend className="wb-visually-hidden">Roles</legend>
      <div className="roles-editor-head">
        <span className="wb-field-label" aria-hidden="true">
          Roles
        </span>
        <span className="wb-field-counter" aria-hidden="true">
          {roles.length}/{ROLES_MAX}
        </span>
      </div>
      {roles.length > 0 && (
        <ol className="roles-editor-list" ref={list}>
          {roles.map((_, index) => {
            const path = ["profile", "roles", index];
            const value = readEditorField(state, path);
            const position = `${index + 1} of ${roles.length}`;
            return (
              // Roles have no ids. The index is the role's address.
              // biome-ignore lint/suspicious/noArrayIndexKey: see above
              <li key={index} className="roles-editor-row">
                <Field
                  label={`Role ${index + 1}`}
                  disabled={inactive}
                  value={value}
                  maxLength={ROLE_MAX}
                  error={
                    state.inputs[JSON.stringify(path)] ? UNFINISHED : undefined
                  }
                  trail={`${Array.from(value).length}/${ROLE_MAX}`}
                  data-role-index={index}
                  onChange={(event) =>
                    editEditorField(controller, path, event.target.value)
                  }
                />
                <div className="roles-editor-actions">
                  <IconButton
                    icon="arrow-up"
                    label={`Move role ${index + 1} up`}
                    disabled={inactive || index === 0}
                    onClick={() =>
                      structural(
                        (current) => withRoleMoved(current, index, -1),
                        `Role moved to position ${index} of ${roles.length}.`,
                        `[data-role-index="${index - 1}"]`,
                      )
                    }
                  />
                  <IconButton
                    icon="arrow-down"
                    label={`Move role ${index + 1} down`}
                    disabled={inactive || index === roles.length - 1}
                    onClick={() =>
                      structural(
                        (current) => withRoleMoved(current, index, 1),
                        `Role moved to position ${index + 2} of ${roles.length}.`,
                        `[data-role-index="${index + 1}"]`,
                      )
                    }
                  />
                  <IconButton
                    icon="trash"
                    label={`Remove role ${index + 1}`}
                    disabled={inactive}
                    onClick={() =>
                      structural(
                        (current) => withRoleRemoved(current, index),
                        `Role ${position} removed.`,
                      )
                    }
                  />
                </div>
              </li>
            );
          })}
        </ol>
      )}
      <Button
        size="s"
        icon="plus"
        disabled={inactive || roles.length >= ROLES_MAX}
        onClick={() =>
          structural(
            withRoleAdded,
            `Role ${roles.length + 1} added.`,
            `[data-role-index="${roles.length}"]`,
          )
        }
      >
        Add role
      </Button>
      <p role="status" className="wb-visually-hidden">
        {announcement}
      </p>
    </fieldset>
  );
}

type Lookup = "idle" | "looking" | "unavailable";

// The local clock (Figma 512:843) under Location: the on/off switch and the
// time zone. A location edit asks the jobs Worker for its zone and fills it
// in; the owner can choose another. The clock needs a zone to turn on.
export function ClockControls({
  controller,
  disabled,
}: {
  controller: DraftController;
  disabled: boolean;
}) {
  const { state, inactive, update } = useDraft(controller, disabled);
  const [lookup, setLookup] = useState<Lookup>("idle");
  const clockId = useId();
  const zoneId = useId();
  const location = state.working?.profile.location ?? "";
  const previous = useRef(location);
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);
  useEffect(() => {
    if (inactive) {
      request.current?.abort();
      setLookup("idle");
    }
  }, [inactive]);
  // Only an edit in this editor asks; opening the draft does not.
  useEffect(() => {
    if (location === previous.current) return;
    previous.current = location;
    request.current?.abort();
    if (inactive || location.trim().length < 2) {
      setLookup("idle");
      return;
    }
    const pending = new AbortController();
    request.current = pending;
    const timer = setTimeout(async () => {
      setLookup("looking");
      try {
        const zone = await suggestTimeZone({
          ownerId: controller.identity.ownerId,
          location,
          signal: pending.signal,
        });
        if (pending.signal.aborted) return;
        setLookup("idle");
        if (
          zone &&
          zone !== controller.store.getState().working?.profile.timeZone
        )
          update((current) => withTimeZone(current, zone));
      } catch {
        if (!pending.signal.aborted) setLookup("unavailable");
      }
    }, LOOKUP_DELAY_MS);
    pending.signal.addEventListener("abort", () => clearTimeout(timer));
  });
  const draft = state.working;
  if (!draft) return null;
  const zone = draft.profile.timeZone;
  const on = Boolean(draft.profile.clock && zone);
  return (
    <div className="clock-controls" data-publication-field="clock">
      <div className="profile-editor-rows">
        <div className="profile-editor-row">
          <Icon name="globe" size={18} />
          <span className="profile-editor-row-name" id={clockId}>
            Local clock
          </span>
          <Toggle
            aria-labelledby={clockId}
            checked={on}
            disabled={inactive || !zone}
            onCheckedChange={(next) =>
              update((current) => withClock(current, next))
            }
          />
        </div>
      </div>
      <div className="wb-field">
        <label className="wb-field-label" htmlFor={zoneId}>
          Time zone
        </label>
        <div className="wb-field-box clock-controls-zone">
          <select
            id={zoneId}
            className="wb-field-input"
            value={zone ?? ""}
            disabled={inactive}
            aria-busy={lookup === "looking" || undefined}
            onChange={(event) =>
              update((current) =>
                withTimeZone(current, event.target.value || null),
              )
            }
          >
            <option value="">None</option>
            {timeZoneOptions(zone).map((option) => (
              <option key={option} value={option}>
                {option.replaceAll("_", " ")}
              </option>
            ))}
          </select>
          <Icon name="chevron-down" size={16} />
        </div>
      </div>
      {lookup === "unavailable" && (
        <p role="alert" className="profile-editor-issue">
          The time zone lookup is unavailable. Choose a time zone.
        </p>
      )}
    </div>
  );
}
