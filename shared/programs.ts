/** What a screen needs to show one module. */
export type ModuleView = {
  id: string;
  title: string;
  source: string;
  version: number;
  mayChange: boolean;
  /** Set when someone else put it on this person's page. */
  addedBy: string | null;
};

export type HomeView = {
  person: { name: string; currency: string };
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
  /** Devices signed in as this person that they haven't been told about. */
  newDevices: { id: string; device: string }[];
};

/** Sent while a request is worked on, one JSON object on each line. */
export type AskEvent =
  | { type: "job"; id: string }
  | { type: "state"; state: "working" | "checking" | "repairing" | "retrying" }
  /** Something went wrong on the way and was dealt with. Always shown, so nothing fails silently. */
  | { type: "note"; message: string }
  /** The new screen so far. It is a preview until `saved`. */
  | { type: "preview"; source: string }
  | { type: "saved"; module: ModuleView }
  /** They already have what they asked for. */
  | { type: "open"; moduleId: string }
  | { type: "shared"; message: string }
  /** It could mean more than one thing, so they pick. The AI never asks in words. */
  | {
      type: "choose";
      message: string;
      request: string;
      options: { label: string; moduleId: string | null; open: boolean }[];
    }
  /** An adult has to say yes first, and has been asked. */
  | { type: "asked"; message: string }
  /** `details` says exactly what went wrong. */
  | { type: "failed"; message: string; details: string[] };
