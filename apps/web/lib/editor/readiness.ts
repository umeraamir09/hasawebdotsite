import type { PublicationIssue } from "@hasaweb/schema";

// The checks the readiness meter counts. Each is one place the publish issue
// list can point at, so the meter and the list never disagree.
export const readinessChecks = [
  "profile",
  "sections",
  "links",
  "style",
  "share",
] as const;
export type ReadinessCheck = (typeof readinessChecks)[number];

export function readinessCheck(issue: Pick<PublicationIssue, "path">) {
  const root = issue.path[0];
  if (root === "components") return "sections";
  if (root === "links") return "links";
  if (root === "appearance") return "style";
  if (root === "seo" || root === "requestedSubdomain") return "share";
  return "profile";
}

/**
 * How many checks pass. A check fails while any issue points at it. The issue
 * list is capped, so with more issues than it shows the meter cannot be full.
 */
export function countReadiness(
  issues: readonly Pick<PublicationIssue, "path">[],
  hasMoreIssues: boolean,
) {
  const failing = new Set(issues.map(readinessCheck));
  const total = readinessChecks.length;
  const passed = Math.min(
    total - failing.size,
    hasMoreIssues ? total - 1 : total,
  );
  return { total, passed, complete: passed === total };
}
