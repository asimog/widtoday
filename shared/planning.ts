import { z } from "zod/v4";

/**
 * Private planning. Only the Owner and OwnerDelegate ever receive any of this. Everything the family
 * already wrote down is read from where it is kept. Only three kinds of decision are kept here.
 */
const person = z.uuid();
export const SITUATIONS = ["away", "unable", "died"] as const;
export type Situation = (typeof SITUATIONS)[number];
export const SITUATION_WORDS: Record<Situation, string> = { away: "away for a while", unable: "unable to act", died: "no longer here" };

/** Someone at home, or someone outside it as they were named. The app never contacts anyone. */
const who = z.union([z.strictObject({ person }), z.strictObject({ outside: z.string().trim().min(1).max(120) })]);
export type Who = z.infer<typeof who>;
/** What a decision is about. A duty is known by where it is written down and what it is. */
const about = z.union([z.strictObject({ person }), z.strictObject({ thing: z.uuid() }), z.strictObject({ duty: z.string().min(1).max(260) })]);
export type About = z.infer<typeof about>;

export const ROLES = ["guardian", "executor", "money", "health", "online", "stand_in", "told"] as const;
export type ActingRole = (typeof ROLES)[number];
/** How each role is said: "Maya looks after", and from which situation it begins. */
export const ROLE_WORDS: Record<ActingRole, { does: string; from: Situation }> = {
  guardian: { does: "looks after", from: "died" },
  executor: { does: "carries out what you decide", from: "died" },
  money: { does: "acts on money for", from: "unable" },
  health: { does: "speaks about health for", from: "unable" },
  online: { does: "sees to the online accounts of", from: "died" },
  stand_in: { does: "covers", from: "away" },
  told: { does: "can find", from: "away" },
};

export const decisionShape = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("passing"),
    things: z.array(z.uuid()).max(60),
    /** Everything that isn't given any other way. */
    rest: z.boolean().optional(),
    to: z.array(who).min(1).max(12),
    /** Kept by someone until whoever receives it is this old. */
    held_by: who.optional(),
    until_age: z.number().int().min(1).max(40).optional(),
    /** Only once this person is no longer here either. */
    after: who.optional(),
    /** If the first can't. */
    instead: who.optional(),
    note: z.string().trim().max(8000).optional(),
  }),
  z.strictObject({
    kind: z.literal("acting"),
    role: z.enum(ROLES),
    who,
    for: about.optional(),
    instead: who.optional(),
    agreed: z.enum(["yes", "no", "not_asked"]).optional(),
    from: z.enum(SITUATIONS).optional(),
    /** Who says that someone is unable to act, such as "Dr Shah and my sister". The app never decides it. */
    decides: z.string().trim().min(1).max(200).optional(),
    /** The paper that says so. */
    paper: z.uuid().optional(),
    note: z.string().trim().max(8000).optional(),
  }),
  z.strictObject({ kind: z.literal("wish"), words: z.string().trim().min(1).max(8000), about: about.optional(), to: who.optional() }),
]);
export type Decision = z.infer<typeof decisionShape>;

/** How settled something is. Only a person can move it up. */
export const PLAN_LEVELS = [1, 2, 3, 4, 5] as const;
export type PlanLevel = (typeof PLAN_LEVELS)[number];
export function levelInWords(level: PlanLevel, by?: string | null, on?: string | null) {
  if (level === 1) return "Wish";
  if (level === 2) return "Intention";
  if (level === 3) return "Planning information";
  if (level === 4) return "Recorded — not checked";
  return `Reviewed by ${by || "someone"}${on ? `, ${on}` : ""} — recorded by the member`;
}
export const PLAN_LABEL = "Planning information — not a will, and not legal advice.";
/** Between what was streamed and a mended program. The planner throws away everything before it. */
export const PLAN_MENDED = "\n\n<!--widtoday-mended-->\n\n";

export type Kept = Decision & {
  id: string;
  version: number;
  level: PlanLevel;
  settled: string;
  onlyMe: boolean;
  mine: boolean;
  by: string;
  byId: string;
  changed: string;
  /** The whole of it in plain sentences, made by code. */
  said: string;
  /** Why it doesn't agree with another decision or a paper, if it doesn't. */
  disputed: string | null;
};

export const THING_SORTS = {
  object: "Treasured things", property: "Home and belongings", account: "Accounts", policy: "Insurance", pension: "Pensions", loan: "Loans", document_record: "Papers", recipe: "Recipes", subscription: "Subscriptions", key: "Keys", home_system: "Around the house",
} as const;
export type ThingSort = keyof typeof THING_SORTS;
export type PlanThing = {
  id: string;
  sort: ThingSort;
  name: string;
  photo: string | null;
  holders: string[];
  /** Goes to the other holder by itself, whatever is decided here. */
  passesItself: boolean;
  /** Whoever is named on it to receive it, as it was written. */
  named: string | null;
  /** Who can find or reach it. Null where that isn't a question. */
  knownBy: string[] | null;
  expires: string | null;
  checked: string | null;
  lines: [string, string][];
};
export type PlanDuty = {
  key: string; kind: "care" | "job" | "bill" | "home" | "pet"; what: string; forId: string | null; forWhom: string; doneId: string | null; standId: string | null; howOften: string; next: string | null; source: "recorded" | "inferred"; amount: number | null;
};
/** What the family has already written down, as this person may see it. Nothing here is copied or kept. */
export type PlanFacts = {
  today: string;
  people: { id: string; name: string; role: string; age: number | null }[];
  /** Professionals among the contacts, for saying who looked at something. */
  reviewers: { id: string; name: string; what: string }[];
  things: PlanThing[];
  duties: PlanDuty[];
  money: { income: { name: string; by: string; amount: number }[]; spending: number; savings: number | null } | null;
  /** A wedding, a birth, a move: what may change what was decided before it. */
  changes: { name: string; date: string }[];
};

export type Source = "recorded" | "inferred" | "decided";
/** How two things in the picture are joined. `forward` is said under the far end, `back` under the near one. */
export type PlanLine = {
  id: string; from: string; to: string; kind: "cares" | "does" | "covers" | "knows" | "holds" | "named" | "passes" | "keeps" | "acts"; forward: string; back: string; source: Source; decision: string | null; disputed: boolean;
};
export type PlanNode = { id: string; sort: "person" | "child" | "outside" | "duty" | "bill" | ThingSort; name: string; photo: string | null; lines: [string, string][] };
/** One question that can be answered by pressing. */
export type PlanAsk = { question: string; people: string[]; say: { value: string; label: string }[]; words: boolean };
/** Something that would be good to settle. */
export type PlanCheck = { key: string; what: string; why: string; node: string | null; weight: number; ask: PlanAsk | null };
/** What was pressed. The server works out what it means. */
export type PlanAnswer = { person?: string; outside?: string; say?: string; words?: string };
export type PlanView = {
  me: string;
  currency: string;
  nodes: PlanNode[];
  lines: PlanLine[];
  decisions: Kept[];
  checks: PlanCheck[];
  reviewers: PlanFacts["reviewers"];
  sentence: string;
  /** Who else has kept something to themselves. Only that, and never what. */
  alsoPrivate: string[];
};

export const STAGES = ["tomorrow", "week", "month", "later"] as const;
export type Stage = (typeof STAGES)[number];
export const STAGE_WORDS: Record<Stage, string> = { tomorrow: "Tomorrow", week: "This week", month: "This month", later: "Later" };
export type LookItem = {
  key: string;
  node: string;
  what: string;
  why: string;
  /** open: nobody. moves: someone steps in, or it goes to someone by itself. begins: a decision takes effect. */
  state: "open" | "moves" | "begins";
  to: string | null;
  stage: Stage;
  source: Source;
  ask: PlanAsk | null;
};
export type PlanLook = {
  person: string;
  name: string;
  situation: Situation;
  items: LookItem[];
  /** People who rely on each other, each loop once. */
  loops: string[][];
  unsure: string | null;
  money: { incomeNow: number; incomeThen: number; spending: number; left: number; months: number | null; why: string } | null;
};
export type LookSince = { on: string | null; solved: string[]; left: string[]; added: string[] };
