import type { CardId, LibraryId } from "./experiences";
import type { Look } from "./looks";

export type Role = "owner" | "owner_delegate" | "adult" | "child" | "grandparent";

/** What a screen needs to show one module. */
export type ModuleView = {
  id: string;
  title: string;
  source: string;
  version: number;
  /** The component library that shows it. */
  library: LibraryId;
  mayChange: boolean;
  /** Only its maker shares it or puts it away. */
  mine: boolean;
  /** Set when someone else put it on this person's page. */
  addedBy: string | null;
};

export type HomeView = {
  person: { id: string; name: string; currency: string; role: Role };
  /** Everyone else at home, to share with. */
  others: { id: string; name: string; role: Role }[];
  /** The features that are on for this person, by id. */
  features: string[];
  /** Empty until something is added to the home. */
  id: string | null;
  version: number;
  page: string;
  modules: ModuleView[];
  /** The names of the tools this person's screens may call. */
  tools: string[];
  /** False while making modules is turned off for them. What they have still works. */
  mayMake: boolean;
  /** Others waiting for this person to say yes. Always empty unless they help run the household. */
  toAnswer: { id: string; who: string; what: string; request: string | null; affects: string[] }[];
  /** What this person asked an adult for, and the answers. */
  asked: { id: string; what: string; request: string | null; answer: "yes" | "no" | null; note: string | null; by: string | null }[];
  /** Modules others would like to put on this person's page, or on a child's. `page` is null for their own. */
  offers: { id: string; who: string; title: string; page: string | null }[];
  /** What this person would like to put on someone else's page, and the answers. */
  offered: { id: string; title: string; page: string; answer: "yes" | "no" | null; note: string | null; by: string | null }[];
  /** Apps this person made or was given. */
  apps: { id: string; title: string; icon: string | null }[];
  /** False until this home has been set up. `alone` when the Owner hasn't said who is in the family yet. */
  started: boolean;
  alone: boolean;
  /** One thing to try asking for, a new one each day. */
  /** Up to three things to try asking for today. */
  tryAsking: string[];
  /** A module this person hasn't used for a long while. */
  unused: { id: string; title: string } | null;
  /** This person's own things that someone would like in the Family Storybook. */
  forStorybook: { id: string; who: string; title: string }[];
  /** Devices signed in as this person that they haven't been told about. */
  newDevices: { id: string; device: string }[];
  /** The cards this person can start something from. */
  cards: CardId[];
  /** How people and characters the family has described are drawn, by name. */
  looks: Record<string, Look>;
  /** Pictures people uploaded of themselves, by name in small letters. */
  photos: Record<string, string>;
  /** Whether pictures and a reading voice from a service are on for this person. */
  studio: { pictures: boolean; narration: boolean };
  /** The device shows only a child's home. */
  childMode: boolean;
};

/** Sent while a new home is being built. `elsewhere` means another window is already doing it. */
export type StartEvent = { type: "plan"; modules: { id: string; name: string }[] } | { type: "made"; id: string } | { type: "done" } | { type: "elsewhere" } | { type: "failed"; message: string };

/** Sent while a request is worked on, one JSON object on each line. */
export type AskEvent =
  | { type: "job"; id: string }
  | { type: "state"; state: "working" | "checking" | "repairing" | "retrying" }
  /** Something went wrong on the way and was dealt with. Always shown, so nothing fails silently. */
  | { type: "note"; message: string }
  /** The new screen so far. It is a preview until `saved`. */
  | { type: "preview"; source: string; library: LibraryId }
  | { type: "saved"; module: ModuleView }
  /** A story is ready to open. */
  | { type: "story"; id: string; title: string }
  /** An app was made, or something was added to one. */
  | { type: "app"; id: string }
  /** A child may need a grown-up. It offers people to message, and makes nothing. */
  | { type: "worried"; message: string; people: { id: string; name: string }[] }
  /** They already have what they asked for. */
  | { type: "open"; moduleId: string }
  | { type: "shared"; message: string }
  /** Something was added, ticked or changed in what they already have. The screen that shows it, if there is one. */
  /** Done in the records. The words are the app's own, built from what each tool did. `undo` takes all of it back, or is null when it can't be. */
  | { type: "did"; message: string; moduleId: string | null; undo: UndoCall[] | null }
  /** It could mean more than one thing, so they pick. The AI never asks in words. */
  | {
      type: "choose";
      message: string;
      request: string;
      /** `alone` leaves the app it was asked in. */
      options: { label: string; moduleId: string | null; open: boolean; alone?: boolean }[];
    }
  /** An adult has to say yes first, and has been asked. */
  | { type: "asked"; message: string }
  /** `details` says exactly what went wrong. */
  | { type: "failed"; message: string; details: string[] };

/** A save that takes back one the app made for someone, run through the same tool route as any screen's. */
export type UndoCall = { tool: string; input: Record<string, unknown> };
