"use client";

import {
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from "react";
import { type Hsv, hexToHsv, hsvFrom, hsvToHex } from "../../lib/editor/color";
import { Popover } from "./popover";
import "../pixel/pixel.css";
import "./workbench.css";
import "./color-picker.css";

// Arrow keys stop changing the saved color after this pause, like typing.
const KEY_COMMIT_MS = 400;

type ColorPickerProps = {
  /** Names the trigger, which also shows the color and its hex code. */
  label: string;
  /** The saved color as `#rrggbb`. */
  value: string;
  disabled?: boolean | undefined;
  /** Called once per drag, click or pause in arrow keys. */
  onChange(hex: string): void;
  /** More controls under the hue strip, given the color shown right now. */
  children?: ((shown: string) => ReactNode) | undefined;
};

/**
 * ColorPicker: a swatch that opens a Popover with a saturation and brightness
 * area and a hue strip. Dragging shows the color at once and saves it on
 * release.
 */
export function ColorPicker({
  label,
  value,
  disabled = false,
  onChange,
  children,
}: ColorPickerProps) {
  const [open, setOpen] = useState(false);
  // `synced` is the last color this picker saved or was given. A different
  // `value` came from elsewhere (hex field, image colors, undo), so the
  // picker moves to it. Its own saves keep the exact HSV, which a rounded
  // hex would lose.
  const [view, setView] = useState(() => ({
    hsv: hexToHsv(value) ?? { h: 0, s: 0, v: 0 },
    synced: value,
  }));
  if (value !== view.synced)
    setView({ hsv: hsvFrom(value, view.hsv), synced: value });
  const { hsv } = view;
  const shown = hsvToHex(hsv);

  const latest = useRef({ value, onChange });
  useEffect(() => {
    latest.current = { value, onChange };
  });
  // A key step waits here. A color set elsewhere in the meantime wins.
  const pending = useRef<{ hsv: Hsv; from: string; timer: number } | null>(
    null,
  );
  // Closing the popover saves a waiting step; unmounting drops it, since
  // the owner has left the custom color behind.
  useEffect(
    () => () => {
      if (pending.current) window.clearTimeout(pending.current.timer);
    },
    [],
  );

  function clearPending() {
    if (pending.current) window.clearTimeout(pending.current.timer);
    pending.current = null;
  }
  function commit(next: Hsv) {
    clearPending();
    const hex = hsvToHex(next);
    setView({ hsv: next, synced: hex });
    if (hex !== latest.current.value) latest.current.onChange(hex);
  }
  function flush() {
    const step = pending.current;
    clearPending();
    if (step && step.from === latest.current.value) commit(step.hsv);
  }
  function show(next: Hsv) {
    setView((current) => ({ ...current, hsv: next }));
  }
  function stepTo(next: Hsv) {
    show(next);
    clearPending();
    pending.current = {
      hsv: next,
      from: value,
      timer: window.setTimeout(flush, KEY_COMMIT_MS),
    };
  }

  // Drags capture the pointer, show each position and save the last one.
  function dragHandlers(
    at: (event: PointerEvent<HTMLDivElement>, rect: DOMRect) => Hsv,
  ) {
    const read = (event: PointerEvent<HTMLDivElement>) =>
      at(event, event.currentTarget.getBoundingClientRect());
    return {
      onPointerDown(event: PointerEvent<HTMLDivElement>) {
        if (disabled || event.button !== 0) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        clearPending();
        show(read(event));
      },
      onPointerMove(event: PointerEvent<HTMLDivElement>) {
        if (event.currentTarget.hasPointerCapture(event.pointerId))
          show(read(event));
      },
      onPointerUp(event: PointerEvent<HTMLDivElement>) {
        if (event.currentTarget.hasPointerCapture(event.pointerId))
          commit(read(event));
      },
      onPointerCancel() {
        commit(hsv);
      },
    };
  }

  function onAreaKey(event: KeyboardEvent) {
    if (disabled || event.altKey || event.ctrlKey || event.metaKey) return;
    const step = event.shiftKey ? 0.1 : 0.01;
    const moves: Record<string, Partial<Hsv>> = {
      ArrowLeft: { s: hsv.s - step },
      ArrowRight: { s: hsv.s + step },
      ArrowUp: { v: hsv.v + step },
      ArrowDown: { v: hsv.v - step },
      Home: { s: 0 },
      End: { s: 1 },
      PageUp: { v: hsv.v + 0.1 },
      PageDown: { v: hsv.v - 0.1 },
    };
    const move = moves[event.key];
    if (!move) return;
    event.preventDefault();
    const next = { ...hsv, ...move };
    stepTo({ h: hsv.h, s: percent(next.s), v: percent(next.v) });
  }
  function onHueKey(event: KeyboardEvent) {
    if (disabled || event.altKey || event.ctrlKey || event.metaKey) return;
    const step = event.shiftKey ? 10 : 1;
    const hues: Record<string, number> = {
      ArrowLeft: hsv.h - step,
      ArrowDown: hsv.h - step,
      ArrowRight: hsv.h + step,
      ArrowUp: hsv.h + step,
      PageDown: hsv.h - 10,
      PageUp: hsv.h + 10,
      Home: 0,
      End: 360,
    };
    const h = hues[event.key];
    if (h === undefined) return;
    event.preventDefault();
    stepTo({ ...hsv, h: Math.round(clamp(h, 0, 360)) });
  }

  const saturation = Math.round(hsv.s * 100);
  const brightness = Math.round(hsv.v * 100);
  const hue = Math.round(hsv.h);
  return (
    <Popover
      label={label}
      align="start"
      open={open}
      onOpenChange={(next) => {
        if (!next) flush();
        setOpen(next);
      }}
      trigger={(props) => (
        <button
          {...props}
          type="button"
          className="wb-color-trigger"
          disabled={disabled}
          style={{ "--color": shown } as CSSProperties}
        >
          <span className="wb-color-trigger-swatch" aria-hidden="true" />
          <span className="wb-visually-hidden">{`${label} `}</span>
          <span className="wb-color-trigger-hex">{shown.toUpperCase()}</span>
        </button>
      )}
    >
      <div
        className="wb-color-picker"
        style={
          {
            "--hue": `hsl(${hsv.h} 100% 50%)`,
            "--color": shown,
          } as CSSProperties
        }
      >
        {/* A 2D area has no native input; role="slider" with both axes in
            aria-valuetext is the pattern screen readers announce. */}
        <div
          className="wb-color-area"
          role="slider"
          tabIndex={disabled ? -1 : 0}
          aria-label="Color"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={saturation}
          aria-valuetext={`Saturation ${saturation}%, brightness ${brightness}%`}
          aria-disabled={disabled || undefined}
          onKeyDown={onAreaKey}
          {...dragHandlers((event, rect) => ({
            h: hsv.h,
            s: clamp((event.clientX - rect.left) / rect.width, 0, 1),
            v: 1 - clamp((event.clientY - rect.top) / rect.height, 0, 1),
          }))}
        >
          <span className="wb-color-plane" aria-hidden="true" />
          <span
            className="wb-color-thumb"
            aria-hidden="true"
            style={{ left: `${hsv.s * 100}%`, top: `${(1 - hsv.v) * 100}%` }}
          />
        </div>
        <div
          className="wb-color-hue"
          role="slider"
          tabIndex={disabled ? -1 : 0}
          aria-label="Hue"
          aria-valuemin={0}
          aria-valuemax={360}
          aria-valuenow={hue}
          aria-valuetext={`${hue} degrees`}
          aria-disabled={disabled || undefined}
          onKeyDown={onHueKey}
          {...dragHandlers((event, rect) => ({
            ...hsv,
            h: clamp((event.clientX - rect.left) / rect.width, 0, 1) * 360,
          }))}
        >
          <span className="wb-color-plane" aria-hidden="true" />
          <span
            className="wb-color-thumb"
            aria-hidden="true"
            style={{ left: `${(hsv.h / 360) * 100}%`, top: "50%" }}
          />
        </div>
        {children?.(shown)}
      </div>
    </Popover>
  );
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}
// Keyboard steps land on whole percents, so repeated steps don't drift.
function percent(value: number) {
  return clamp(Math.round(value * 100) / 100, 0, 1);
}
