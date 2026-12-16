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
  | { type: "state"; state: "working" | "checking" | "repairing" }
  /** The new screen so far. It is a preview until `saved`. */
  | { type: "preview"; source: string }
  | { type: "saved"; module: ModuleView }
  /** An adult has to say yes first, and has been asked. */
  | { type: "asked"; message: string }
  | { type: "failed"; message: string };
