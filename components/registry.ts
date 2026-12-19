/**
 * Every component WidToday registers with OpenUI, in one place. What the AI is offered, what a Card may
 * hold, and which components the checker refuses in a new program are all worked out from here, never
 * written twice. This file has no React in it, so the server reads it too.
 *
 * Tiers:
 * - core: layout, words and values, presses and inputs. Every screen is offered them.
 * - capability: a general behaviour with its own state, media or flow. Offered when a chosen domain needs it.
 * - domain: made for one side of running a home, such as a Chore or a Bill. Offered only when a request is about that subject (shared/domains.ts).
 * - surface: the vocabulary of one kind of experience, offered only there.
 * - root: the one component everything on a surface stands in.
 */

export type Tier = "core" | "capability" | "domain" | "surface" | "root";

/** General behaviours that any domain can ask for. */
export const CAPABILITIES = ["records", "charts", "people", "time", "media", "deciding", "simple", "starting", "history", "checkins", "sharing"] as const;
export type Capability = (typeof CAPABILITIES)[number];

/**
 * What a component is, for holding:
 * - piece: holds nothing and draws no card of its own, so it may sit in a Card
 * - holder: arranges others (Row, Stack, Section, Tabs, Tab)
 * - card: draws its own card, so it may never sit inside a Card, through any holder
 * - root: the whole screen
 */
export type Holds = "piece" | "holder" | "card" | "root";

export type Entry = {
  tier: Tier;
  capability?: Capability;
  holds: Holds;
  /**
   * Pressing it does something by itself, without being given an action: it opens messages, plays a
   * recording, starts a timer, takes a photo. A component that acts only through an action prop or a
   * bound $variable doesn't say so here; the checker reads that from its props.
   */
  presses?: boolean;
  /** Lists of props that go together, one of each for every row. */
  pairs?: readonly (readonly string[])[];
  /** Rules that hold wherever it is used. The checker and the tools enforce them; these say which. */
  safety?: readonly string[];
};

const core = (holds: Holds = "piece", more: Partial<Entry> = {}): Entry => ({ tier: "core", holds, ...more });
const can = (capability: Capability, holds: Holds = "piece", more: Partial<Entry> = {}): Entry => ({ tier: "capability", capability, holds, ...more });

export const SAFETY = {
  dose: "Never suggest a dose. A medicine shows only what was recorded.",
  recipient: "Never say who a treasured thing goes to outside the private planner.",
  secret: "Never show a code, a password, a number that opens something, or what a paper says.",
} as const;

/** The everyday library and the sixteen sides of family life. */
export const REGISTRY: Record<string, Entry> = {
  // Core: arranging
  Section: core("holder"),
  Tiles: core("holder"),
  Row: core("holder"),
  Stack: core("holder"),
  Tabs: core("holder"),
  Tab: core("holder"),
  Card: core("holder"),
  // Core: words and values
  Heading: core(),
  Facts: core("piece", { pairs: [["labels", "values", "people"]] }),
  Amount: core(),
  Text: core(),
  Stat: core(),
  Badge: core(),
  Callout: core(),
  Empty: core("piece"),
  Divider: core(),
  Soon: core(),
  Quote: core(),
  Lines: core(),
  // Core: presses and inputs
  Button: core("piece"),
  TextBox: core("piece"),
  Choice: core("piece"),
  Switch: core("piece"),
  Slider: core("piece"),
  DatePicker: core("piece"),
  CheckItem: core("piece"),
  Rating: core("piece"),

  // Capabilities
  Item: can("records", "piece"),
  Steps: can("records", "piece"),
  Table: can("records", "piece", { pairs: [["headings", "columns"]] }),
  MoneyRow: can("records"),
  BarChart: can("charts", "piece", { pairs: [["labels", "values"]] }),
  LineChart: can("charts", "piece", { pairs: [["labels", "values"]] }),
  PartsChart: can("charts", "piece", { pairs: [["labels", "values"]] }),
  Sparkline: can("charts"),
  Progress: can("charts"),
  People: can("people"),
  FamilyFaces: can("people", "piece", { presses: true }),
  Cover: can("people"),
  StandIn: can("people", "card"),
  Relation: can("people"),
  PersonCard: can("people", "card"),
  Week: can("time"),
  Countdown: can("time", "piece", { presses: true }),
  Photo: can("media"),
  PhotoCard: can("media", "card"),
  PhotoAlbum: can("media"),
  Gallery: can("media", "card", { presses: true }),
  AddPhoto: can("media", "piece", { presses: true }),
  RecordVoice: can("media", "piece", { presses: true }),
  Recording: can("media", "piece", { presses: true }),
  VoiceNote: can("media", "card", { presses: true }),
  PhotoStory: can("media"),
  Timeline: can("media"),
  VoteRow: can("deciding", "piece"),
  VoteCard: can("deciding", "card"),
  ApprovalCard: can("deciding", "card"),
  Pending: can("deciding"),
  BigText: can("simple"),
  BigChoice: can("simple", "piece"),
  OneTap: can("simple", "piece"),
  FaceRow: can("simple", "piece", { presses: true }),
  StartCard: can("starting", "card", { presses: true }),
  Shelf: can("starting", "piece", { presses: true }),
  FamilyTree: can("history"),
  FamilyStories: can("history", "piece", { presses: true }),
  CheckInCard: can("checkins", "card"),
  AudienceBadge: can("sharing"),
  NewFrom: can("sharing"),

  // Made for one subject each. Which subject offers which is in config/domains.ts.
  Chore: { tier: "domain", holds: "piece", presses: true },
  Bill: { tier: "domain", holds: "piece" },
  Dose: { tier: "domain", holds: "piece", safety: [SAFETY.dose] },
  DateTile: { tier: "domain", holds: "piece" },
  Goal: { tier: "domain", holds: "piece" },
  Contact: { tier: "domain", holds: "piece", presses: true, safety: [SAFETY.secret] },
  Paper: { tier: "domain", holds: "piece", safety: [SAFETY.secret] },
  // A Recipe draws a card when it has a photo or steps; it still holds like a piece in a list.
  Recipe: { tier: "domain", holds: "piece" },
  // One place's weather, from the weather tool: a card of its own, never inside another Card.
  WeatherCard: { tier: "domain", holds: "card" },

  // Roots
  Panel: { tier: "root", holds: "root" },
};

/** Every component of an experience's own library is that surface's vocabulary, except its root. */
export function entryOf(name: string, root?: string): Entry | undefined {
  if (REGISTRY[name]) return REGISTRY[name];
  if (root && name === root) return { tier: "root", holds: "root" };
  return undefined;
}

/** Components that draw a card of their own, so a Card may never hold them. */
export const drawsCard = (name: string) => REGISTRY[name]?.holds === "card";
export const presses = (name: string) => REGISTRY[name]?.presses === true;
export const coreNames = () => Object.entries(REGISTRY).filter(([, entry]) => entry.tier === "core").map(([name]) => name);
export const namesFor = (capabilities: Iterable<Capability>) => {
  const wanted = new Set(capabilities);
  return Object.entries(REGISTRY).filter(([, entry]) => entry.tier === "capability" && entry.capability && wanted.has(entry.capability)).map(([name]) => name);
};
