import { formatMonth } from "@hasaweb/components";
import { monthSchema } from "@hasaweb/schema";

const FULL_NAMES = [
  "january",
  "february",
  "march",
  "april",
  "may",
  "june",
  "july",
  "august",
  "september",
  "october",
  "november",
  "december",
];

function monthByName(word: string): number {
  if (word.length < 3) return 0;
  const lower = word.toLowerCase();
  // "sept" and "janu" are prefixes of the full name, "may" is its own.
  const index = FULL_NAMES.findIndex((name) => name.startsWith(lower));
  return index + 1;
}

function build(year: number, month: number): string | null {
  if (month < 1 || month > 12) return null;
  const value = `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}`;
  return monthSchema.safeParse(value).success ? value : null;
}

// A two-digit year is always 20xx, so "may 24" is May 2024.
function expandYear(year: string): number {
  return year.length === 2 ? 2000 + Number(year) : Number(year);
}

/**
 * Reads a month as the owner types it: `2024-05`, `May 2024`, `may 24` or
 * `05/2024`. Returns `YYYY-MM`, or null when the text is not one month.
 */
export function parseMonth(input: string): string | null {
  const text = input.trim().replace(/\s+/g, " ");
  let match = /^(\d{4})[-/. ](\d{1,2})$/.exec(text);
  if (match) return build(Number(match[1]), Number(match[2]));
  match = /^(\d{1,2})[-/. ](\d{4}|\d{2})$/.exec(text);
  if (match) return build(expandYear(match[2] ?? ""), Number(match[1]));
  match = /^([a-z]{3,9})\.?[ ,-]*(\d{4}|\d{2})$/i.exec(text);
  if (match) {
    const month = monthByName(match[1] ?? "");
    return month ? build(expandYear(match[2] ?? ""), month) : null;
  }
  return null;
}

/** The text a month field shows: `May 2024` for a month, else the text as typed. */
export function monthLabel(value: string): string {
  return formatMonth(parseMonth(value) ?? value);
}

/** The current month as `YYYY-MM`, in the browser's time zone. */
export function currentMonth(now = new Date()): string {
  return `${String(now.getFullYear()).padStart(4, "0")}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}
