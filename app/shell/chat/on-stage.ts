"use client";

import { createContext, useContext, type ReactNode } from "react";
import { createPortal } from "react-dom";

/**
 * A chat with WidToday is one screen and the box under it. What can be done with that screen is in
 * the box's "…", so nothing lies over the screen itself. `slot` is there while that sheet is open.
 */
export type Stage = { slot: HTMLElement | null; close: () => void };
export const StageContext = createContext<Stage | null>(null);
export const useStage = () => useContext(StageContext);

/** Puts the open thing's own choices in the sheet. Nothing is drawn while it is closed. */
export function inSheet(stage: Stage | null, menu: ((close: () => void) => ReactNode) | undefined) {
  return stage?.slot && menu ? createPortal(menu(stage.close), stage.slot) : null;
}
