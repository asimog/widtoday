/** The parts of private planning. Only the Owner and OwnerDelegate ever receive any of this. */
export const PLAN_PARTS = ["keepsake", "role", "paper", "decision", "wish"] as const;
export type PlanPart = (typeof PLAN_PARTS)[number];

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

export const SITUATIONS = ["away", "unable", "died"] as const;
export type Situation = (typeof SITUATIONS)[number];
export type Source = "recorded" | "inferred" | "unknown";

/** What the family has recorded, as the calculation needs it. */
export type FamilyMap = {
  people: { id: string; name: string; role: string }[];
  /** Something that gets done: care, a job, a bill. */
  duties: {
    id: string;
    kind: "care" | "job" | "bill";
    what: string;
    /** Who relies on it. */
    forWho: string | null;
    doneBy: string | null;
    standIn: string | null;
    source: Source;
    /** The next day it falls due, if it has one. */
    next?: string | null;
    amount?: number;
  }[];
  income: { name: string; by: string; amount: number }[];
  /** Regular spending in a month, whoever pays it. */
  spending: number;
  savings: number | null;
  papers: { id: string; name: string; knownBy: string[]; keptAt: string | null }[];
  decisions: { guardian: boolean; executor: boolean; wishes: string[]; unassigned: { id: string; name: string }[] };
};

export type Gap = {
  key: string;
  kind: "care" | "job" | "bill" | "paper" | "decision";
  what: string;
  why: string;
  /** Which place in planning puts it right. */
  fix: "rolecall" | "papertrail" | "keepsake" | "wish" | "everyday";
  source: Source;
  next: string | null;
};

export type WhatIf = {
  person: string;
  situation: Situation;
  depends: { what: string; kind: string; source: Source; coveredBy: string | null }[];
  gaps: Gap[];
  /** People who rely on each other, shown once as a loop. */
  loops: string[][];
  money: { incomeNow: number; incomeThen: number; spending: number; leftEachMonth: number; monthsSavingsLast: number | null; known: boolean };
};
