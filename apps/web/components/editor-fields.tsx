"use client";

import type { PreviewSelection } from "@hasaweb/components/browser";
import { useStore } from "zustand";
import type { DraftController } from "../lib/draft/controller";
import { ContactControls } from "./contact-controls";
import { DraftUnavailable } from "./draft-unavailable";
import { GitHubControls } from "./github-controls";
import { ProfileEditor } from "./profile-editor";
import { ProjectControls } from "./project-controls";
import { SkillsControls } from "./skills-controls";
import { TextControls } from "./text-controls";
import { WorkExperienceControls } from "./work-experience-controls";
import "./section-editors.css";

// The Build panel's editor for the selected section.
export function EditorFields(props: Parameters<typeof SectionFields>[0]) {
  if (props.selection.kind === "profile")
    return (
      <ProfileEditor controller={props.controller} disabled={props.disabled} />
    );
  return <SectionFields {...props} />;
}

function SectionFields({
  controller,
  selection,
  disabled,
  publicationKey,
  githubNotice = "",
  openItem,
}: {
  controller: DraftController;
  selection: PreviewSelection;
  disabled: boolean;
  publicationKey?: string | undefined;
  // A refused GitHub link that started in the graph section.
  githubNotice?: string;
  // A list row to open, such as the item a publication correction targets.
  openItem?: string | null | undefined;
}) {
  const state = useStore(controller.store);
  const draft = state.working;
  if (!draft) return <DraftUnavailable controller={controller} />;
  if (selection.kind === "profile") return null;
  const component = draft.components.find((item) => item.id === selection.id);
  if (!component) return null;
  if (component.type === "projects")
    return (
      <ProjectControls
        controller={controller}
        componentId={component.id}
        disabled={disabled}
        openItem={openItem}
        publicationKey={publicationKey}
      />
    );
  if (component.type === "github")
    return (
      <GitHubControls
        key={`${controller.scopeKey}:${component.id}`}
        controller={controller}
        componentId={component.id}
        disabled={disabled}
        notice={githubNotice}
      />
    );
  if (component.type === "contact")
    return (
      <ContactControls
        key={controller.scopeKey}
        ownerId={controller.identity.ownerId}
        disabled={
          disabled || state.suspended || state.error === "owner_changed"
        }
      />
    );
  if (component.type === "text")
    return (
      <TextControls
        controller={controller}
        componentId={component.id}
        disabled={disabled}
      />
    );
  if (component.type === "skills")
    return (
      <SkillsControls
        controller={controller}
        componentId={component.id}
        disabled={disabled}
        openItem={openItem}
      />
    );
  if (component.type === "work-experience")
    return (
      <WorkExperienceControls
        controller={controller}
        componentId={component.id}
        disabled={disabled}
        openItem={openItem}
      />
    );
  // Every registry type has a panel above; the type check proves it.
  component satisfies never;
  return null;
}
