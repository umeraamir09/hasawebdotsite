import { describe, expect, it } from "vitest";
import { monthLabel, parseMonth } from "./month";

describe("parseMonth", () => {
  it.each([
    ["2024-05", "2024-05"],
    ["2024-5", "2024-05"],
    ["2024/05", "2024-05"],
    ["May 2024", "2024-05"],
    ["may 2024", "2024-05"],
    ["MAY 2024", "2024-05"],
    ["may 24", "2024-05"],
    ["may24", "2024-05"],
    ["May, 2024", "2024-05"],
    ["Sept 2023", "2023-09"],
    ["September 2023", "2023-09"],
    ["Jan 99", "2099-01"],
    ["05/2024", "2024-05"],
    ["5/2024", "2024-05"],
    ["5/24", "2024-05"],
    ["12 2019", "2019-12"],
    ["  Dec   2019  ", "2019-12"],
  ])("reads %j as %s", (input, expected) => {
    expect(parseMonth(input)).toBe(expected);
  });

  it.each([
    "",
    "   ",
    "2024",
    "2024-",
    "2024-13",
    "2024-00",
    "13/2024",
    "0/2024",
    "May",
    "Ma 2024",
    "Mayo 2024",
    "May 202",
    "May 20245",
    "0999-05",
    "2024-05-01",
    "yesterday",
  ])("rejects %j", (input) => {
    expect(parseMonth(input)).toBeNull();
  });
});

describe("monthLabel", () => {
  it("shows a stored month as a name and a year", () => {
    expect(monthLabel("2024-05")).toBe("May 2024");
  });

  it("keeps text that is not a month as typed", () => {
    expect(monthLabel("")).toBe("");
    expect(monthLabel("2024-1")).toBe("Jan 2024");
    expect(monthLabel("soon")).toBe("soon");
  });
});
