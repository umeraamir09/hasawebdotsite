"use client";

import { Fragment, useState } from "react";
import {
  isApplePlatform,
  keyCapLabel,
  SHORTCUTS,
} from "../lib/editor/shortcuts";
import { Dialog } from "./workbench";
import "./shortcuts-dialog.css";

export function ShortcutsDialog({
  open,
  onClose,
}: {
  open: boolean;
  onClose(): void;
}) {
  const [apple] = useState(isApplePlatform);
  return (
    <Dialog
      open={open}
      title="Keyboard shortcuts"
      width={480}
      onClose={onClose}
    >
      <dl className="shortcut-list">
        {SHORTCUTS.map((shortcut) => (
          <Fragment key={shortcut.label}>
            <dt>{shortcut.label}</dt>
            <dd>
              {shortcut.keys.map((key) => (
                <kbd className="shortcut-cap" key={key}>
                  {keyCapLabel(key, apple)}
                </kbd>
              ))}
            </dd>
          </Fragment>
        ))}
      </dl>
    </Dialog>
  );
}
