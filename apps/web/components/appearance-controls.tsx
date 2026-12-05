"use client";

import type { DraftDoc } from "@hasaweb/schema";
import { appearanceCatalog } from "@hasaweb/theme";
import {
  type GeneratedPalette,
  generatePalette,
  heatColors,
  type PaletteMode,
  resolvePalette,
  seedMode,
} from "@hasaweb/theme/palette";
import { useEffect, useId, useMemo, useState } from "react";
import { useStore } from "zustand";
import { privateImageUrl } from "../lib/assets/browser";
import type { DraftController } from "../lib/draft/controller";
import {
  catalogFontFamily,
  loadCatalogFont,
} from "../lib/editor/catalog-fonts";
import { useImageSwatches } from "../lib/editor/image-swatches";
import { DraftUnavailable } from "./draft-unavailable";
import {
  ColorPicker,
  Icon,
  IconButton,
  SegmentedControl,
  Toggle,
} from "./workbench";
import "./style-panel.css";

type Appearance = DraftDoc["appearance"];
const HEX = /^#?([0-9a-f]{6})$/i;

// Replaces the saved appearance through the shared draft controller. Choosing
// a preset drops the custom color, which restores that preset's palette.
function saveAppearance(controller: DraftController, next: Appearance): void {
  const draft = controller.store.getState().working;
  if (draft) controller.update({ ...draft, appearance: next });
}
function withoutCustom(appearance: Appearance): Appearance {
  const { customColor: _, ...rest } = appearance;
  return rest;
}
// A custom color is the page background in its own mode, so choosing one
// also shows that mode.
function withSeed(appearance: Appearance, seed: string): Appearance {
  return { ...appearance, customColor: seed, colorMode: seedMode(seed) };
}
// Without the visitor toggle every visitor sees one mode, so System (each
// visitor's device setting) becomes the custom color's mode, or Light.
export function withModeToggle(
  appearance: Appearance,
  enabled: boolean,
): Appearance {
  const { modeToggle: _, ...rest } = appearance;
  if (enabled) return rest;
  const fixed: PaletteMode = appearance.customColor
    ? seedMode(appearance.customColor)
    : "light";
  return {
    ...rest,
    modeToggle: false,
    colorMode: rest.colorMode === "system" ? fixed : rest.colorMode,
  };
}
// The graph setting is stored only when on, like `modeToggle: false`.
export function withGraphTheme(
  appearance: Appearance,
  enabled: boolean,
): Appearance {
  const { graphTheme: _, ...rest } = appearance;
  return enabled ? { ...rest, graphTheme: true } : rest;
}

/** Style (Figma 413:6305): theme, custom color, mode and font. */
export function AppearanceControls({
  controller,
  disabled: blocked = false,
}: {
  controller: DraftController;
  disabled?: boolean;
}) {
  const id = useId();
  const state = useStore(controller.store);
  const appearance = state.working?.appearance;
  const profile = state.working?.profile;
  const disabled =
    blocked ||
    !appearance ||
    state.suspended ||
    state.error === "owner_changed";
  useEffect(() => {
    for (const font of appearanceCatalog.fonts) loadCatalogFont(font);
  }, []);
  if (!appearance) return <DraftUnavailable controller={controller} />;
  const save = (next: Appearance) => {
    if (!disabled) saveAppearance(controller, next);
  };
  const preset = appearanceCatalog.themes.find(
    (theme) => theme.id === appearance.themeId,
  );
  const custom = appearance.customColor;
  const toggle = appearance.modeToggle !== false;
  const sampleMode = appearance.colorMode === "dark" ? "dark" : "light";
  const heat = preset
    ? heatColors(
        resolvePalette({ themeId: preset.id, customColor: custom })[sampleMode],
        sampleMode,
      )
    : undefined;
  return (
    <div className="style-panel">
      <fieldset className="style-group" data-publication-field="themeId">
        <legend className="style-label">Theme</legend>
        {!preset && (
          <p className="style-note" role="status">
            Your saved theme is no longer available. Choose a theme.
          </p>
        )}
        <div className="style-themes">
          {appearanceCatalog.themes.map((theme) => (
            <label key={theme.id} className="style-tile">
              <input
                type="radio"
                className="style-choice-input"
                name={`${id}-theme`}
                value={theme.id}
                checked={!custom && appearance.themeId === theme.id}
                disabled={disabled}
                onChange={() =>
                  save({ ...withoutCustom(appearance), themeId: theme.id })
                }
              />
              <span
                className="style-swatch"
                aria-hidden="true"
                style={
                  {
                    "--swatch-page": theme.light.page,
                    "--swatch-text": theme.light.text,
                    "--swatch-accent": theme.light.accent,
                    "--swatch-raised": theme.light.raised,
                    "--swatch-border": theme.light.border,
                  } as React.CSSProperties
                }
              >
                <span className="style-swatch-type">Aa</span>
                <span className="style-swatch-bar" />
                <span className="style-swatch-dot" />
              </span>
              <span className="style-tile-name">{theme.name}</span>
            </label>
          ))}
          <label className="style-tile">
            <input
              type="radio"
              className="style-choice-input"
              name={`${id}-theme`}
              value="custom"
              checked={Boolean(custom)}
              disabled={disabled || !preset}
              onChange={() =>
                preset && save(withSeed(appearance, preset.light.accent))
              }
            />
            <span
              className="style-swatch"
              data-custom=""
              aria-hidden="true"
              style={
                custom
                  ? ({ "--swatch-seed": custom } as React.CSSProperties)
                  : undefined
              }
            >
              <span className="style-swatch-ring" />
              <span className="style-swatch-check">
                <Icon name="check" size={12} />
              </span>
            </span>
            <span className="style-tile-name">Custom</span>
          </label>
        </div>
        {custom && (
          <CustomColor
            seed={custom}
            mode={appearance.colorMode}
            presetName={preset?.name ?? "preset"}
            images={[
              profile?.banner && {
                kind: "banner" as const,
                url: privateImageUrl(profile.banner.assetId, "banner"),
              },
              profile?.avatar && {
                kind: "avatar" as const,
                url: privateImageUrl(profile.avatar.assetId, "avatar"),
              },
            ]}
            disabled={disabled}
            onSeed={(seed) => save(withSeed(appearance, seed))}
            onReset={() => save(withoutCustom(appearance))}
          />
        )}
      </fieldset>
      <div className="style-group">
        <span className="style-label" aria-hidden="true">
          Mode
        </span>
        <SegmentedControl
          label="Mode"
          value={appearance.colorMode}
          onChange={(colorMode) => save({ ...appearance, colorMode })}
          options={[
            { value: "light", label: "Light", icon: "sun" },
            { value: "dark", label: "Dark", icon: "moon" },
            {
              value: "system",
              label: "System",
              icon: "monitor",
              disabled: !toggle,
            },
          ]}
        />
        <div className="style-switch">
          <span className="style-switch-sample" aria-hidden="true">
            <Icon
              name={appearance.colorMode === "dark" ? "sun" : "moon"}
              size={16}
            />
          </span>
          <span className="style-switch-name" id={`${id}-mode-toggle`}>
            Visitors can switch
          </span>
          <Toggle
            aria-labelledby={`${id}-mode-toggle`}
            checked={toggle}
            disabled={disabled}
            onCheckedChange={(next) => save(withModeToggle(appearance, next))}
          />
        </div>
        <div className="style-switch">
          <span className="style-switch-sample" aria-hidden="true">
            {heat && (
              <span className="style-graph-sample">
                {heat.map((color) => (
                  <span
                    key={color}
                    style={{ "--heat": color } as React.CSSProperties}
                  />
                ))}
              </span>
            )}
          </span>
          <span className="style-switch-name" id={`${id}-graph-theme`}>
            Color the graph with the theme
          </span>
          <Toggle
            aria-labelledby={`${id}-graph-theme`}
            checked={appearance.graphTheme === true}
            disabled={disabled}
            onCheckedChange={(next) => save(withGraphTheme(appearance, next))}
          />
        </div>
      </div>
      <fieldset className="style-group" data-publication-field="fontId">
        <legend className="style-label">Font</legend>
        {!appearanceCatalog.fonts.some(
          (font) => font.id === appearance.fontId,
        ) && (
          <p className="style-note" role="status">
            Your saved font is no longer available. Choose a font.
          </p>
        )}
        <div className="style-fonts">
          {appearanceCatalog.fonts.map((font) => (
            <label key={font.id} className="style-font">
              <input
                type="radio"
                className="style-choice-input"
                name={`${id}-font`}
                value={font.id}
                checked={appearance.fontId === font.id}
                disabled={disabled}
                onChange={() => save({ ...appearance, fontId: font.id })}
              />
              <span
                className="style-font-sample"
                aria-hidden="true"
                style={{ fontFamily: catalogFontFamily(font) }}
              >
                Aa
              </span>
              <span className="style-tile-name">{font.name}</span>
            </label>
          ))}
        </div>
      </fieldset>
    </div>
  );
}

type ImageSource = { kind: "banner" | "avatar"; url: string };

function CustomColor({
  seed,
  mode,
  presetName,
  images,
  disabled,
  onSeed,
  onReset,
}: {
  seed: string;
  mode: Appearance["colorMode"];
  presetName: string;
  images: (ImageSource | undefined | null | false)[];
  disabled: boolean;
  onSeed(seed: string): void;
  onReset(): void;
}) {
  const palette = useMemo(() => generatePalette(seed), [seed]);
  // The hex field keeps what the owner types until it is a full color.
  const [typed, setTyped] = useState<string | null>(null);
  const invalid = typed !== null && !HEX.test(typed);
  const dropper = useEyeDropper();
  const choose = (next: string) => {
    setTyped(null);
    onSeed(next);
  };
  const shown = mode === "system" ? palette.base : mode;
  return (
    <fieldset className="style-custom" aria-label="Custom color">
      <ColorPicker
        label="Pick a color"
        value={seed}
        disabled={disabled}
        onChange={choose}
      >
        {(live) => (
          <div className="style-custom-seed">
            <input
              className="style-custom-hex"
              aria-label="Hex color"
              aria-invalid={invalid || undefined}
              spellCheck={false}
              autoCapitalize="none"
              autoComplete="off"
              maxLength={7}
              value={typed ?? live.toUpperCase()}
              disabled={disabled}
              onChange={(event) => {
                const value = event.target.value;
                const match = HEX.exec(value.trim());
                setTyped(value);
                if (match) onSeed(`#${match[1]?.toLowerCase()}`);
              }}
              onBlur={() => setTyped(null)}
            />
            {dropper && (
              <IconButton
                icon="pipette"
                label="Pick from screen"
                disabled={disabled}
                onClick={async () => {
                  const picked = await dropper();
                  if (picked) choose(picked);
                }}
              />
            )}
            <IconButton
              icon="reset"
              label={`Reset to ${presetName}`}
              disabled={disabled}
              onClick={onReset}
            />
          </div>
        )}
      </ColorPicker>
      {images.map(
        (image) =>
          image && (
            <ImageColors
              key={image.kind}
              image={image}
              seed={seed}
              disabled={disabled}
              onSeed={choose}
            />
          ),
      )}
      <div className="style-custom-modes">
        <ModeSample palette={palette} mode="light" shown={shown === "light"} />
        <ModeSample palette={palette} mode="dark" shown={shown === "dark"} />
      </div>
    </fieldset>
  );
}

// The banner or avatar beside the colors it is made of. Choosing one makes it
// the page color.
function ImageColors({
  image,
  seed,
  disabled,
  onSeed,
}: {
  image: ImageSource;
  seed: string;
  disabled: boolean;
  onSeed(seed: string): void;
}) {
  const swatches = useImageSwatches(image.url);
  if (!swatches.length) return null;
  return (
    <fieldset
      className="style-custom-source"
      aria-label={`Colors from your ${image.kind}`}
    >
      <img
        className="style-custom-thumb"
        data-kind={image.kind}
        src={image.url}
        alt=""
      />
      {swatches.map((color) => (
        <button
          key={color}
          type="button"
          className="style-custom-chip"
          aria-label={`Use ${color.toUpperCase()}`}
          aria-pressed={color === seed}
          disabled={disabled}
          style={{ "--chip": color } as React.CSSProperties}
          onClick={() => onSeed(color)}
        />
      ))}
    </fieldset>
  );
}

type EyeDropperWindow = Window & {
  EyeDropper?: new () => { open(): Promise<{ sRGBHex: string }> };
};
// The browser's screen color picker where it exists (Chromium). Cancelling
// it rejects, which resolves to null here.
function useEyeDropper(): (() => Promise<string | null>) | null {
  const [available, setAvailable] = useState(false);
  useEffect(() => {
    setAvailable(Boolean((window as EyeDropperWindow).EyeDropper));
  }, []);
  if (!available) return null;
  return async () => {
    const EyeDropper = (window as EyeDropperWindow).EyeDropper;
    if (!EyeDropper) return null;
    const result = await new EyeDropper().open().catch(() => null);
    const match = result && HEX.exec(result.sRGBHex);
    return match ? `#${match[1]?.toLowerCase()}` : null;
  };
}

// The generated pair, drawn in its own colors (Figma 413:6437). `shown` marks
// the mode visitors see first.
function ModeSample({
  palette,
  mode,
  shown,
}: {
  palette: GeneratedPalette;
  mode: "light" | "dark";
  shown: boolean;
}) {
  const tokens = palette[mode];
  return (
    <span
      className="style-custom-mode"
      data-shown={shown || undefined}
      style={
        {
          "--sample-page": tokens.page,
          "--sample-text": tokens.text,
          "--sample-muted": tokens.muted,
          "--sample-accent": tokens.accent,
          "--sample-on-accent": tokens.onAccent,
          "--sample-border": tokens.border,
        } as React.CSSProperties
      }
    >
      <span className="style-custom-mode-type" aria-hidden="true">
        Aa
      </span>
      <span className="style-custom-mode-name">
        {mode === "light" ? "Light" : "Dark"}
      </span>
      <span className="style-custom-mode-button" aria-hidden="true" />
    </span>
  );
}
