import { describe, expect, it } from "vitest";
import { formatMonth, MONTH_ABBREVIATIONS } from "./month";

describe("formatMonth", () => {
  it("prints the English abbreviation and the year", () => {
    expect(formatMonth("2020-01")).toBe("Jan 2020");
    expect(formatMonth("2024-05")).toBe("May 2024");
    expect(formatMonth("1999-12")).toBe("Dec 1999");
  });

  it("covers all twelve months", () => {
    const names = Array.from({ length: 12 }, (_, index) =>
      formatMonth(`2001-${String(index + 1).padStart(2, "0")}`),
    );
    expect(names).toEqual(MONTH_ABBREVIATIONS.map((name) => `${name} 2001`));
  });

  it("leaves anything that is not a month as it is", () => {
    expect(formatMonth("")).toBe("");
    expect(formatMonth("2024-13")).toBe("2024-13");
    expect(formatMonth("2024-00")).toBe("2024-00");
    expect(formatMonth("May 2024")).toBe("May 2024");
  });
});
