import { describe, expect, it } from "vitest";
import { matchSkills, splitTyped } from "./skill-suggestions";

describe("skill suggestions", () => {
  it("puts names that start with the query first", () => {
    expect(matchSkills("f", [])).toEqual(["Fastify", "Figma", "Firebase"]);
    expect(matchSkills("script", [], 5)).toEqual(["JavaScript", "TypeScript"]);
  });

  it("ignores case and leaves out entered names", () => {
    expect(matchSkills("FIG", [])).toEqual(["Figma"]);
    expect(matchSkills("fi", [" figma "])).toEqual(["Firebase"]);
  });

  it("suggests nothing for an empty query", () => {
    expect(matchSkills("  ", [])).toEqual([]);
  });

  it("offers the owner's names first, once each", () => {
    expect(matchSkills("fi", [], 3, ["Fiber", "figma"])).toEqual([
      "Fiber",
      "figma",
      "Firebase",
    ]);
  });

  it("splits typed text at commas and line breaks", () => {
    expect(splitTyped("TypeScript, SQLite")).toEqual({
      done: ["TypeScript"],
      rest: " SQLite",
    });
    expect(splitTyped("Go\nRust,\n")).toEqual({
      done: ["Go", "Rust"],
      rest: "",
    });
    expect(splitTyped("Vue")).toEqual({ done: [], rest: "Vue" });
  });
});
