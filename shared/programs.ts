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
};

/** Sent while a request is worked on, one JSON object on each line. */
export type AskEvent =
  | { type: "job"; id: string }
  | { type: "state"; state: "working" | "checking" | "repairing" }
  /** The new screen so far. It is a preview until `saved`. */
  | { type: "preview"; source: string }
  | { type: "saved"; module: ModuleView }
  | { type: "failed"; message: string };
