import type { AskEvent, ModuleView } from "./programs";
import type { Cover, Theme } from "./stories";

/**
 * `home`: everyone in the household, always. `mine`: one person and WidToday, always. `chat`: another
 * of their own. `thing`: the chat of a screen, an app or a story. `two` and `group`: people.
 */
export const THREAD_KINDS = ["two", "group", "home", "mine", "chat", "thing"] as const;
export type ThreadKind = (typeof THREAD_KINDS)[number];

export type Thread = {
  id: string;
  kind: ThreadKind;
  title: string;
  people: { id: string; name: string }[];
  /** Something arrived since they last looked. Never what. */
  isNew: boolean;
  /** What a thing's chat is about. */
  about: { id: string; kind: string } | null;
  /** WidToday answers every message here, not only those that ask it to. */
  always: boolean;
  mayAdd: boolean;
  mayRename: boolean;
  mayClose: boolean;
};

/** Something made in WidToday, as a chat shows it. `gone` when this person may not see it. */
export type Shown =
  | { kind: "screen"; module: ModuleView }
  | { kind: "story"; id: string; title: string; theme: Theme; playable: boolean; cover: Cover }
  | { kind: "app"; id: string; title: string; icon: string | null; version: number }
  | { kind: "photo" | "voice"; id: string; title: string }
  | { kind: "other"; title: string }
  | { kind: "gone" };

/** What WidToday says when the answer isn't a thing: which one, who has to agree, or what went wrong. */
export type Reply = Extract<AskEvent, { type: "choose" | "worried" | "asked" | "shared" | "failed" | "did" }> | Moved;
/** Asked in a chat that belongs to one thing, but about something else. It has its own chat now, which only this person can open. */
export type Moved = { type: "moved"; thread: string };

export type ThreadMessage = {
  id: string;
  by: string;
  byId: string;
  mine: boolean;
  fromWidToday: boolean;
  text: string;
  shown: Shown | null;
  reply: Reply | null;
  at: string;
};

/** What a message can be kept as, so the household can find it again. */
export const KEEP_AS = ["decision", "household_fact", "memory"] as const;
export type KeepAs = (typeof KEEP_AS)[number];

/** Whether a message is for WidToday. */
export const CALLS = /@widtoday\b/i;
export const withoutCall = (text: string) => text.replace(/@widtoday\b[,:]?\s*/gi, "").trim();

/** The tools a reply arrives through. The browser shows each with its own renderer. */
export const REPLY_TOOLS = { screen: "show_screen", story: "show_story", app: "show_app", card: "show_card", working: "working" } as const;
