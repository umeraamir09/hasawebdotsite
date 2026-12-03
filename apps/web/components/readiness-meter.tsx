"use client";

import type { PublicationIssue } from "@hasaweb/schema";
import { useEffect, useId, useRef, useState } from "react";
import { countReadiness } from "../lib/editor/readiness";
import { type ChecklistRow, issuePlace } from "./publication-checklist";
import { Icon, Popover, Progress } from "./workbench";
import "./readiness-meter.css";

// How long the cheer shows before the meter hides.
const cheerMs = 1800;

/**
 * Readiness meter: one segment per check behind the Publish issue list. It
 * opens the issues still open; each one jumps to its field. When the last
 * check passes it turns lime, shows a sprite cheer, then hides.
 */
export function ReadinessMeter({
  readiness,
  draft,
  disabled,
  onOpen,
}: {
  readiness: { rows: ChecklistRow[]; hasMoreIssues: boolean } | null;
  draft: Parameters<typeof issuePlace>[1];
  disabled: boolean;
  onOpen(issue: PublicationIssue): void;
}) {
  const [open, setOpen] = useState(false);
  const [cheering, setCheering] = useState(false);
  const listId = useId();
  const counts = readiness
    ? countReadiness(
        readiness.rows.map((row) => row.issue),
        readiness.hasMoreIssues,
      )
    : null;
  const complete = counts?.complete ?? null;
  // The cheer plays only when a draft with issues becomes ready, not for a
  // draft that was ready when the editor opened.
  const wasIncomplete = useRef(false);
  useEffect(() => {
    if (complete === null) return;
    if (!complete) {
      wasIncomplete.current = true;
      setCheering(false);
      return;
    }
    if (!wasIncomplete.current) return;
    wasIncomplete.current = false;
    setOpen(false);
    setCheering(true);
    const timer = setTimeout(() => setCheering(false), cheerMs);
    return () => clearTimeout(timer);
  }, [complete]);
  if (!counts || !readiness || (counts.complete && !cheering)) return null;
  const { rows } = readiness;
  const label = `${counts.passed} of ${counts.total} checks passed`;
  return (
    <span
      className="readiness-meter"
      data-complete={counts.complete || undefined}
    >
      <Popover
        label="Readiness"
        open={open && !counts.complete}
        onOpenChange={setOpen}
        trigger={(props) => (
          <button
            {...props}
            type="button"
            className="readiness-trigger"
            aria-label={`Readiness, ${label}`}
            disabled={counts.complete}
          >
            <span aria-hidden="true">
              <Progress
                label="Readiness"
                value={counts.passed}
                max={counts.total}
              />
            </span>
          </button>
        )}
      >
        <ul className="readiness-issues" id={listId}>
          {rows.map((row, index) => {
            const { place, icon } = issuePlace(row.issue, draft);
            const rowId = `${listId}-${index}`;
            return (
              <li key={row.key}>
                <button
                  type="button"
                  className="publish-issue"
                  disabled={disabled}
                  aria-labelledby={`${rowId}-label`}
                  aria-describedby={`${rowId}-place`}
                  onClick={() => {
                    setOpen(false);
                    onOpen(row.issue);
                  }}
                >
                  <span className="publish-issue-icon" aria-hidden="true">
                    <Icon name={icon} size={16} />
                  </span>
                  <span className="publish-issue-text">
                    <span className="publish-issue-label" id={`${rowId}-label`}>
                      {row.label}
                    </span>
                    <span className="publish-issue-place" id={`${rowId}-place`}>
                      {place}
                    </span>
                  </span>
                  <Icon name="chevron-right" size={16} />
                </button>
              </li>
            );
          })}
        </ul>
      </Popover>
      {cheering && (
        <span className="readiness-cheer" role="status">
          {/* biome-ignore lint/performance/noImgElement: a fixed pixel sprite from public/landing/town. */}
          <img
            src="/landing/town/s_sparkles.webp"
            alt=""
            width={24}
            height={24}
          />
          <span className="wb-visually-hidden">All checks passed</span>
        </span>
      )}
    </span>
  );
}
