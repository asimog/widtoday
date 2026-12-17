"use client";

import { createContext } from "react";
import type { CardId } from "@/shared/experiences";

/**
 * What a component can ask the app to do. The components only report what someone pressed; the app
 * decides what happens and checks it. Outside the app, such as on paper, nothing happens.
 */
export type Does = {
  /** Who is looking, so they aren't offered a message to themselves. */
  me: string;
  /** Opens a story, a module or an app where it lives. */
  open: (kind: string, id: string) => void;
  /** Opens the messages with one person. */
  talkTo: (person: string) => void;
  /** Opens the box for asking, with a kind already chosen. */
  start: (card: CardId, idea: string) => void;
  /** Keeps a photo or a recording as this person's own, and gives its id. Null if it couldn't, which the app has already said. */
  keep: ((kind: "photo" | "voice", file: Blob, seconds?: number) => Promise<string | null>) | null;
  say: (message: string) => void;
};
export const Doing = createContext<Does>({ me: "", open: () => {}, talkTo: () => {}, start: () => {}, keep: null, say: () => {} });
