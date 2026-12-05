import { monthSchema } from "@hasaweb/schema";

// A fixed English table, not `Intl`, so the server, the preview and every
// browser print the same text.
export const MONTH_ABBREVIATIONS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

/** `"2020-01"` becomes `"Jan 2020"`. Anything that is not a month is returned unchanged. */
export function formatMonth(value: string): string {
  if (!monthSchema.safeParse(value).success) return value;
  const abbreviation = MONTH_ABBREVIATIONS[Number(value.slice(5, 7)) - 1];
  return `${abbreviation} ${value.slice(0, 4)}`;
}
