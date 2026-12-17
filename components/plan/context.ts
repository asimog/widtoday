import { createContext, useContext } from "react";
import type { Decision, Kept, LookSince, PlanAnswer, PlanLevel, PlanLook, PlanNode, PlanView, Situation, Stage } from "@/shared/planning";

/** The parts of planning that can be looked at by themselves. Each is one component of the private library. */
export const VIEWS = [
  ["CareMap", "The picture"], ["PersonPicker", "What if"], ["KeepsakeList", "Who gets what"], ["RoleList", "Who acts"], ["PaperReach", "Papers"], ["WishList", "Wishes"], ["PlanSummary", "One page"],
] as const;
export type ViewName = (typeof VIEWS)[number][0];

/** Something WidToday understood from what was said. It is only drawn until somebody keeps it. */
export type Heard = { key: string; decision: Decision | null; said: string; missing: string[] };
export type Looking = PlanLook & { since: LookSince | null; keptOn: string | null };

export type PlanValue = {
  view: PlanView;
  /** What stands in the middle: an id, "home", or a group such as "sort:object". */
  middle: string;
  goTo: (id: string) => void;
  /** The line that was pressed while looking ahead. */
  picked: string | null;
  show: (name: ViewName) => void;
  heard: Heard[];
  setHeard: (heard: Heard[]) => void;
  keep: (heard: Heard) => void;
  pushAway: (key: string) => void;
  join: (one: string, other: string) => void;
  answer: (key: string, answer: PlanAnswer) => void;
  skipped: ReadonlySet<string>;
  skip: (key: string) => void;
  takeBack: (decision: Kept) => void;
  onlyMe: (decision: Kept, only: boolean) => void;
  settle: (decision: Kept, level: PlanLevel, how?: { paper?: string; reviewer?: string }) => void;
  look: Looking | null;
  stage: Stage;
  setStage: (stage: Stage) => void;
  start: (person: string, situation: Situation) => void;
  stop: () => void;
  keepLook: () => void;
  ask: (words: string) => void;
  busy: boolean;
};
export const PlanContext = createContext<PlanValue | null>(null);
export const usePlan = () => useContext(PlanContext);

const plain = (words: string) => words.trim().toLowerCase().replace(/[“”"']/g, "").replace(/\s+/g, " ");
/** Finds something in the picture by the name people call it. */
export function named(view: PlanView, name: string, sorts: (sort: PlanNode["sort"]) => boolean = () => true): PlanNode | null {
  const wanted = plain(name);
  const fits = view.nodes.filter((each) => sorts(each.sort));
  return fits.find((each) => plain(each.name) === wanted) ?? (wanted.length > 3 ? (fits.find((each) => plain(each.name).includes(wanted) || wanted.includes(plain(each.name))) ?? null) : null);
}
