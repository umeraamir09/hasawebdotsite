"use client";

import { type KeyboardEvent, useEffect, useId, useRef, useState } from "react";
import { monthLabel, parseMonth } from "../../lib/editor/month";
import { IconButton } from "./controls";
import { Field } from "./field";
import { Popover } from "./popover";
import "./month-field.css";

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;
const FIRST_YEAR = 1000;
const LAST_YEAR = 9999;

const pad = (month: number) => String(month + 1).padStart(2, "0");
const monthValue = (year: number, month: number) => `${year}-${pad(month)}`;
const clampYear = (year: number) =>
  Math.min(LAST_YEAR, Math.max(FIRST_YEAR, year));

type Cursor = { year: number; month: number };

function MonthGrid({
  value,
  min,
  onPick,
}: {
  /** The stored `YYYY-MM`, or text that is not a month. */
  value: string;
  /** Months before this `YYYY-MM` cannot be picked. */
  min: string | undefined;
  onPick: (month: string) => void;
}) {
  const now = new Date();
  const today = monthValue(now.getFullYear(), now.getMonth());
  const selected = parseMonth(value);
  const [cursor, setCursor] = useState<Cursor>(() => {
    const start = selected ?? (min && min > today ? min : today);
    return {
      year: Number(start.slice(0, 4)),
      month: Number(start.slice(5)) - 1,
    };
  });
  const cells = useRef<(HTMLButtonElement | null)[]>([]);
  const refocus = useRef(false);
  const title = useId();

  useEffect(() => {
    if (!refocus.current) return;
    refocus.current = false;
    cells.current[cursor.month]?.focus();
  }, [cursor]);

  function move(next: Cursor) {
    refocus.current = true;
    setCursor({ year: clampYear(next.year), month: next.month });
  }
  function step(months: number) {
    const index = cursor.year * 12 + cursor.month + months;
    move({ year: Math.floor(index / 12), month: ((index % 12) + 12) % 12 });
  }
  function onKeyDown(event: KeyboardEvent) {
    const handlers: Record<string, () => void> = {
      ArrowLeft: () => step(-1),
      ArrowRight: () => step(1),
      ArrowUp: () => step(-3),
      ArrowDown: () => step(3),
      Home: () => move({ ...cursor, month: 0 }),
      End: () => move({ ...cursor, month: 11 }),
      PageUp: () => move({ ...cursor, year: cursor.year - 1 }),
      PageDown: () => move({ ...cursor, year: cursor.year + 1 }),
    };
    const handle = handlers[event.key];
    if (!handle) return;
    event.preventDefault();
    event.stopPropagation();
    handle();
  }

  return (
    <div className="wb-month-picker">
      <div className="wb-month-head">
        <IconButton
          icon="chevron-left"
          label="Previous year"
          disabled={cursor.year <= FIRST_YEAR}
          onClick={() => setCursor({ ...cursor, year: cursor.year - 1 })}
        />
        <span className="wb-month-year" id={title} aria-live="polite">
          {cursor.year}
        </span>
        <IconButton
          icon="chevron-right"
          label="Next year"
          disabled={cursor.year >= LAST_YEAR}
          onClick={() => setCursor({ ...cursor, year: cursor.year + 1 })}
        />
      </div>
      {/* biome-ignore lint/a11y/useSemanticElements: a month grid has no native element. */}
      <div
        className="wb-month-grid"
        role="group"
        aria-labelledby={title}
        onKeyDown={onKeyDown}
      >
        {MONTH_NAMES.map((name, month) => {
          const cell = monthValue(cursor.year, month);
          const blocked = min !== undefined && cell < min;
          return (
            <button
              key={name}
              ref={(element) => {
                cells.current[month] = element;
              }}
              type="button"
              className="wb-month-cell"
              tabIndex={cursor.month === month ? 0 : -1}
              aria-label={`${name} ${cursor.year}`}
              aria-pressed={cell === selected}
              aria-current={cell === today ? "date" : undefined}
              aria-disabled={blocked || undefined}
              onClick={() => {
                if (!blocked) onPick(cell);
              }}
            >
              {name.slice(0, 3)}
            </button>
          );
        })}
      </div>
    </div>
  );
}

type MonthFieldProps = {
  label: string;
  /** The stored `YYYY-MM`, or the text the owner typed when it is not a month. */
  value: string;
  /** Receives `YYYY-MM` when the text is a month, otherwise the text as typed. */
  onChange: (value: string) => void;
  disabled?: boolean | undefined;
  error?: string | undefined;
  /** The earliest month the picker allows, as `YYYY-MM`. */
  min?: string | undefined;
};

/**
 * MonthField: a text Field that shows `May 2024` and reads `2024-05`,
 * `May 2024`, `may 24` and `05/2024`, with a calendar button that opens a
 * year stepper and a month grid. No Figma frame draws a month grid, so it uses
 * the Popover (414:9500), IconButton (607:526) and menu item states.
 */
export function MonthField({
  label,
  value,
  onChange,
  disabled,
  error,
  min,
}: MonthFieldProps) {
  const [open, setOpen] = useState(false);
  // While the field has focus it shows what the owner typed, so "May 20" is
  // not rewritten to "May 2020" before the year is finished.
  const [edit, setEdit] = useState<{ text: string; sent: string } | null>(null);
  const input = useRef<HTMLInputElement>(null);

  // A change the field did not send, such as Undo, replaces the typed text.
  useEffect(() => {
    setEdit((current) => (current && current.sent !== value ? null : current));
  }, [value]);

  function send(text: string) {
    const next = parseMonth(text) ?? text;
    setEdit({ text, sent: next });
    onChange(next);
  }

  return (
    <div className="wb-month">
      <Field
        ref={input}
        label={label}
        value={edit?.text ?? monthLabel(value)}
        placeholder="May 2024"
        autoComplete="off"
        disabled={disabled}
        error={error}
        onFocus={() => setEdit({ text: monthLabel(value), sent: value })}
        onBlur={() => setEdit(null)}
        onChange={(event) => send(event.target.value)}
      />
      <span className="wb-month-trigger">
        <Popover
          label={`${label} month`}
          align="end"
          open={open && !disabled}
          onOpenChange={setOpen}
          initialFocus={(panel) =>
            panel.querySelector<HTMLElement>(".wb-month-cell[tabindex='0']")
          }
          trigger={(props) => (
            <IconButton
              {...props}
              icon="calendar"
              label={`Choose month for ${label}`}
              disabled={disabled}
            />
          )}
        >
          <MonthGrid
            value={value}
            min={min}
            onPick={(month) => {
              onChange(month);
              setEdit(null);
              setOpen(false);
              input.current?.focus();
            }}
          />
        </Popover>
      </span>
    </div>
  );
}
