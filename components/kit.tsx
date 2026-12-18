"use client";

import { createContext, Fragment, useContext, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { useTriggerAction } from "@openuidev/react-lang";

/** Small helpers every component library shares. */

/** Values can be empty for a moment while a screen loads. */
export const shown = (value: unknown) => (value === null || value === undefined ? "" : String(value));
export const listOf = <T,>(value: T[] | null | undefined): T[] => (Array.isArray(value) ? value.filter((each) => each !== null && each !== undefined) : []);

/** A child as OpenUI passes it, for components that read their children instead of showing them. */
export type Piece = { typeName?: string; componentId?: string; props: Record<string, unknown> };
export const piecesOf = (value: unknown, name?: string): Piece[] =>
  ([value].flat(3) as (Piece | null | undefined)[]).filter((each): each is Piece => Boolean(each?.props) && (!name || each?.typeName === name));

export type ActionPlan = Parameters<ReturnType<typeof useTriggerAction>>[2];

/**
 * True while a screen is arriving or changing and hasn't passed its checks. Nothing in it may act then:
 * an unchecked program could otherwise run a save. Every component that presses goes through usePress,
 * so this one rule covers them all.
 */
export const Unchecked = createContext(false);
export const useUnchecked = () => useContext(Unchecked);

/** Runs an action, and ignores more presses until it has finished. Does nothing while the screen is unchecked. */
export function usePress(label: unknown, plan: unknown) {
  const trigger = useTriggerAction();
  const unchecked = useContext(Unchecked);
  const running = useRef(false);
  const [busy, setBusy] = useState(false);
  const press = async () => {
    if (unchecked || running.current) return;
    running.current = true;
    setBusy(true);
    try {
      await trigger(shown(label), undefined, plan as ActionPlan);
    } finally {
      running.current = false;
      setBusy(false);
    }
  };
  return { press, busy };
}

/**
 * OpenUI numbers children by position, so adding one at the top would rebuild all the others and
 * lose the cursor. Keying by statement keeps them. Rows of one @Each share an id, so count them.
 */
export function keyed(children: unknown, renderNode: (value: unknown) => ReactNode) {
  const seen = new Map<string, number>();
  return [children].flat(3).map((child, index) => {
    const id = (child as { componentId?: string } | null)?.componentId ?? `at-${index}`;
    const row = seen.get(id) ?? 0;
    seen.set(id, row + 1);
    return <Fragment key={`${id}:${row}`}>{renderNode(child)}</Fragment>;
  });
}

const CALM = "(prefers-reduced-motion: reduce)";
const watchCalm = (changed: () => void) => {
  const query = matchMedia(CALM);
  query.addEventListener("change", changed);
  return () => query.removeEventListener("change", changed);
};
/** True for someone who asked their device for less movement. */
export const useCalm = () => useSyncExternalStore(watchCalm, () => matchMedia(CALM).matches, () => true);
