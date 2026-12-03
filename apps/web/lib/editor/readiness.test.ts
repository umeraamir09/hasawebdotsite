import { describe, expect, it } from "vitest";
import { countReadiness, readinessCheck } from "./readiness";

const at = (...path: (string | number)[]) => ({ path });

describe("readiness", () => {
  it("sorts each issue into the check it belongs to", () => {
    expect(readinessCheck(at("profile", "name"))).toBe("profile");
    expect(readinessCheck(at("components", 2, "data", "title"))).toBe(
      "sections",
    );
    expect(readinessCheck(at("links", 0, "label"))).toBe("links");
    expect(readinessCheck(at("appearance", "themeId"))).toBe("style");
    expect(readinessCheck(at("seo", "title"))).toBe("share");
    expect(readinessCheck(at("requestedSubdomain"))).toBe("share");
  });

  it("passes every check when there are no issues", () => {
    expect(countReadiness([], false)).toEqual({
      total: 5,
      passed: 5,
      complete: true,
    });
  });

  it("counts a check once however many issues point at it", () => {
    const result = countReadiness(
      [at("profile", "name"), at("profile", "bio"), at("seo", "title")],
      false,
    );
    expect(result).toEqual({ total: 5, passed: 3, complete: false });
  });

  it("is never full while more issues are hidden", () => {
    expect(countReadiness([], true)).toEqual({
      total: 5,
      passed: 4,
      complete: false,
    });
  });
});
