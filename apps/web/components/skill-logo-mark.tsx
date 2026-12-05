"use client";

import { skillLogoKey } from "@hasaweb/schema";
import { type ReactNode, useEffect, useState } from "react";
import {
  rememberedSkillLogo,
  resolveSkillLogo,
  type SkillLogo,
  skillLogoImage,
} from "../lib/editor/skill-logos";
import "./skill-logo-picker.css";

// Typing changes the name on every key, so a lookup waits for a pause.
const WAIT_MS = 150;

/**
 * The logo a skill shows on the portfolio, on the light chip the logo picker
 * uses. Draws `fallback` while the lookup runs and when there is no logo.
 */
export function SkillLogoMark({
  ownerId,
  name,
  iconId,
  size = 20,
  fallback = null,
}: {
  ownerId: string;
  name: string;
  iconId?: string | undefined;
  size?: number;
  fallback?: ReactNode;
}) {
  const entry = { name, iconId };
  const key = skillLogoKey(entry);
  const [answer, setAnswer] = useState<{
    key: string | null;
    logo: SkillLogo | null;
  } | null>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: `key` is what the lookup depends on.
  useEffect(() => {
    if (key === null || rememberedSkillLogo(ownerId, entry) !== undefined)
      return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      resolveSkillLogo(ownerId, entry, controller.signal).then(
        (logo) => {
          if (!controller.signal.aborted) setAnswer({ key, logo });
        },
        () => {
          if (!controller.signal.aborted) setAnswer({ key, logo: null });
        },
      );
    }, WAIT_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [ownerId, key]);
  const remembered = rememberedSkillLogo(ownerId, entry);
  const logo =
    remembered !== undefined
      ? remembered
      : answer?.key === key
        ? answer.logo
        : null;
  if (!logo) return fallback;
  return (
    <span
      className="skill-logo-chip skill-logo-mark"
      style={{ width: size, height: size }}
      aria-hidden="true"
      data-skill-logo={logo.iconId}
    >
      {/* biome-ignore lint/performance/noImgElement: a data URL of cleaned SVG, drawn as an image so it cannot run script */}
      <img
        alt=""
        src={skillLogoImage(logo.svg)}
        width={Math.round(size * 0.75)}
        height={Math.round(size * 0.75)}
      />
    </span>
  );
}
