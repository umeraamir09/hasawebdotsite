"use client";

import type { ReactNode } from "react";
import { Button } from "./workbench";

// The inline confirmation inside a list row after Remove.
export function ConfirmRemoval({
  label,
  confirm,
  keep,
  children,
  onConfirm,
  onKeep,
}: {
  label: string;
  confirm: string;
  keep: string;
  children?: ReactNode;
  onConfirm(): void;
  onKeep(): void;
}) {
  return (
    <fieldset className="item-confirm" aria-label={label}>
      {children ? <p>{children}</p> : null}
      <div className="item-confirm-actions">
        <Button kind="secondary" size="s" autoFocus onClick={onKeep}>
          {keep}
        </Button>
        <Button kind="danger" size="s" icon="trash" onClick={onConfirm}>
          {confirm}
        </Button>
      </div>
    </fieldset>
  );
}
