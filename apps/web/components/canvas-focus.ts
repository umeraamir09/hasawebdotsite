"use client";

import type { CanvasField } from "@hasaweb/components/browser";
import { createContext } from "react";

// Moves focus to a field in the editor's canvas, such as a new project's
// title. Outside the editor it does nothing.
export const CanvasFocus = createContext<(path: CanvasField) => void>(() => {});
