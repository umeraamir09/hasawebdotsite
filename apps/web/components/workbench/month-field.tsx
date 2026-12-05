"use client";

import { type KeyboardEvent, useEffect, useRef, useState } from "react";
import { monthLabel, parseMonth } from "../../lib/editor/month";
import { IconButton } from "./controls";
import { Field } from "./field";
import { Glyph } from "./icons";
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
const FIRST_YEAR = 1900;
const FAR_YEAR = 9999;

const pad = (month: number) => String(month + 1).padStart(2, "0");
const monthValue = (year: number, month: number) => `${year}-${pad(month)}`;
const yearOf = (month: string) => Number(month.slice(0, 4));

type Cursor = { year: number; month: number };

function YearList({
  from,
  to,
  selected,
  onPick,
  onClose,
}: {
  from: number;
  to: number;
  selected: number;
  onPick: (year: number) => void;
  onClose: () => void;
}) {
  const list = useRef<HTMLDivElement>(null);
  // Newest first, so the years an owner most often wants are at the top.
  const years = Array.from({ length: to - from + 1 }, (_, i) => to - i);
  const [current, setCurrent] = useState(selected);

  // Centers the selected year when the list opens, then follows the focus.
  useEffect(() => {
    const box = list.current;
    const option = box?.querySelector<HTMLElement>(`[data-year="${current}"]`);
    if (!box || !option) return;
    box.scrollTop =
      option.offsetTop - box.clientHeight / 2 + option.offsetHeight / 2;
    option.focus({ preventScroll: true });
  }, [current]);

  function onKeyDown(event: KeyboardEvent) {
    const steps: Record<string, number> = {
      ArrowUp: 1,
      ArrowDown: -1,
      PageUp: 10,
      PageDown: -10,
    };
    let next: number | undefined;
    if (event.key in steps) next = current + (steps[event.key] ?? 0);
    else if (event.key === "Home") next = to;
    else if (event.key === "End") next = from;
    else if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      onClose();
      return;
    } else return;
    event.preventDefault();
    event.stopPropagation();
    setCurrent(Math.min(to, Math.max(from, next)));
  }

  return (
    <div
      ref={list}
      className="wb-month-years"
      role="listbox"
      aria-label="Year"
      onKeyDown={onKeyDown}
    >
      {years.map((year) => (
        <button
          key={year}
          type="button"
          role="option"
          className="wb-month-year-option"
          data-year={year}
          tabIndex={year === current ? 0 : -1}
          aria-selected={year === selected}
          onClick={() => onPick(year)}
        >
          {year}
        </button>
      ))}
    </div>
  );
}

function MonthGrid({
  value,
  min,
  max,
  onPick,
}: {
  /** The stored `YYYY-MM`, or text that is not a month. */
  value: string;
  /** Months before this `YYYY-MM` cannot be picked. */
  min: string | undefined;
  /** Months after this `YYYY-MM` cannot be picked. */
  max: string | undefined;
  onPick: (month: string) => void;
}) {
  const now = new Date();
  const today = monthValue(now.getFullYear(), now.getMonth());
  const selected = parseMonth(value);
  const firstYear = Math.min(FIRST_YEAR, min ? yearOf(min) : FIRST_YEAR);
  const lastYear = Math.max(
    max ? yearOf(max) : FAR_YEAR,
    selected ? yearOf(selected) : 0,
  );
  const [cursor, setCursor] = useState<Cursor>(() => {
    let start = selected ?? today;
    if (!selected && max && start > max) start = max;
    if (!selected && min && start < min) start = min;
    return { year: yearOf(start), month: Number(start.slice(5)) - 1 };
  });
  const [years, setYears] = useState(false);
  const cells = useRef<(HTMLButtonElement | null)[]>([]);
  const yearButton = useRef<HTMLButtonElement>(null);
  const refocus = useRef(false);

  useEffect(() => {
    if (!refocus.current) return;
    refocus.current = false;
    cells.current[cursor.month]?.focus();
  }, [cursor]);

  function move(next: Cursor) {
    refocus.current = true;
    setCursor({
      year: Math.min(lastYear, Math.max(firstYear, next.year)),
      month: next.month,
    });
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
          disabled={years || cursor.year <= firstYear}
          onClick={() => setCursor({ ...cursor, year: cursor.year - 1 })}
        />
        <button
          ref={yearButton}
          type="button"
          className="wb-month-year"
          aria-expanded={years}
          aria-label={`${cursor.year}, choose year`}
          onClick={() => setYears(!years)}
        >
          {cursor.year}
          <Glyph name="chevron-down" size={16} />
        </button>
        <IconButton
          icon="chevron-right"
          label="Next year"
          disabled={years || cursor.year >= lastYear}
          onClick={() => setCursor({ ...cursor, year: cursor.year + 1 })}
        />
      </div>
      {years ? (
        <YearList
          from={firstYear}
          to={lastYear}
          selected={cursor.year}
          onPick={(year) => {
            refocus.current = true;
            setCursor({ year, month: cursor.month });
            setYears(false);
          }}
          onClose={() => {
            setYears(false);
            yearButton.current?.focus();
          }}
        />
      ) : (
        // biome-ignore lint/a11y/useSemanticElements: a month grid has no native element.
        <div
          key={cursor.year}
          className="wb-month-grid"
          role="group"
          aria-label={`Months of ${cursor.year}`}
          onKeyDown={onKeyDown}
        >
          {MONTH_NAMES.map((name, month) => {
            const cell = monthValue(cursor.year, month);
            const blocked =
              (min !== undefined && cell < min) ||
              (max !== undefined && cell > max);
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
      )}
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
  /** The latest month the picker allows, as `YYYY-MM`. */
  max?: string | undefined;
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
  max,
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
            max={max}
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
