"use client";

import type { ReactNode } from "react";
import { Button, Dialog } from "./workbench";
import "./section-removal-dialog.css";

// Confirms removing an item from a list (a skill, a role, a project). It is
// the same dialog as section removal: Escape, the scrim and Keep all cancel.
export function ConfirmRemoval({
  title,
  confirm,
  keep,
  children,
  onConfirm,
  onKeep,
}: {
  // The question, for example "Remove 13 skills?".
  title: string;
  confirm: string;
  keep: string;
  children?: ReactNode;
  onConfirm(): void;
  onKeep(): void;
}) {
  return (
    <Dialog open title={title} width={420} onClose={onKeep}>
      <div className="component-removal">
        {children ? <p>{children}</p> : null}
        <div className="component-removal-actions">
          <Button kind="secondary" data-autofocus onClick={onKeep}>
            {keep}
          </Button>
          <Button kind="danger" icon="trash" onClick={onConfirm}>
            {confirm}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
