import { STAGES, THING_SORTS, type PlanLine, type PlanNode, type PlanView } from "@/shared/planning";
import type { Heard, PlanValue } from "./context";

/** How a line is drawn, and said: never by its colour alone. */
export type LineLook = "recorded" | "inferred" | "decided" | "disputed" | "dotted" | "open" | "moved";
export type Shown = { id: string; name: string; sort: PlanNode["sort"] | "group" | "home"; icon: PlanNode["sort"]; photo: string | null; under: string; line: LineLook };
export type Scene = { middle: Shown; around: Shown[] };

/** As many as fit round the middle on a phone without touching. */
const MOST = 10;
const SORTS: Partial<Record<PlanNode["sort"], string>> = { ...THING_SORTS, duty: "Something that gets done", bill: "A bill", outside: "Someone you trust" };
/** Around a home there are few circles, so things of a kind stand behind one. */
const SETS: Record<string, { name: string; icon: PlanNode["sort"]; sorts: PlanNode["sort"][] }> = {
  treasures: { name: "Treasured things", icon: "object", sorts: ["object", "recipe"] }, home: { name: "Home and belongings", icon: "property", sorts: ["property"] }, money: { name: "Accounts and cover", icon: "account", sorts: ["account", "policy", "pension", "loan"] },
  papers: { name: "Papers", icon: "document_record", sorts: ["document_record"] }, done: { name: "What gets done", icon: "duty", sorts: ["duty", "bill", "subscription"] }, house: { name: "Around the house", icon: "key", sorts: ["key", "home_system"] }, others: { name: "Others you trust", icon: "outside", sorts: ["outside"] },
};
const membersOf = (view: PlanView, set: string) => view.nodes.filter((each) => SETS[set]?.sorts.includes(each.sort));
const strongest = (looks: LineLook[]): LineLook => (["disputed", "dotted", "open", "decided", "moved", "inferred"] as const).find((each) => looks.includes(each)) ?? "recorded";
const lookOf = (line: PlanLine): LineLook => (line.disputed ? "disputed" : line.source);
const shown = (node: PlanNode, under: string, line: LineLook): Shown => ({ id: node.id, name: node.name, sort: node.sort, icon: node.sort, photo: node.photo, under, line });

/** What is said under something among others of its kind: who has it, or that nobody does. */
function standing(view: PlanView, node: PlanNode): [string, LineLook] {
  const nameOf = (id: string) => view.nodes.find((each) => each.id === id)?.name ?? "";
  const passes = view.lines.filter((each) => each.from === node.id && (each.kind === "passes" || each.kind === "named"));
  if (passes.length) return [`to ${nameOf(passes[0]!.to)}`, strongest(passes.map(lookOf))];
  const open = view.checks.find((each) => each.node === node.id && /^(gives|covers|told)/.test(each.key));
  if (open) return [open.key.startsWith("gives") ? "not decided" : open.key.startsWith("told") ? "only one knows" : "nobody to step in", "open"];
  const doer = view.lines.find((each) => each.to === node.id && ["does", "covers", "knows", "holds"].includes(each.kind));
  return [doer ? nameOf(doer.from) : "", "recorded"];
}

/** Puts the largest set that says the same thing behind one circle until the rest fits. */
function fit(around: Shown[], of: string): Shown[] {
  let all = around;
  while (all.length > MOST) {
    const sets = new Map<string, Shown[]>();
    for (const each of all) if (each.sort !== "group" && each.line !== "open" && each.line !== "dotted") sets.set(each.under, [...(sets.get(each.under) ?? []), each]);
    const [under, set] = [...sets].sort((a, b) => b[1].length - a[1].length)[0] ?? [];
    if (!set || set.length < 2) return [...all.slice(0, MOST - 1), { id: `rest:${of}`, name: `${all.length - MOST + 1} more`, sort: "group", icon: "duty", photo: null, under: "", line: "recorded" }];
    const group: Shown = { id: `set:${of}:${under}`, name: `${set.length} things`, sort: "group", icon: set[0]!.icon, photo: null, under: under ?? "", line: strongest(set.map((each) => each.line)) };
    all = [...all.filter((each) => !set.includes(each)), group];
  }
  return all;
}

/** Everything joined to one person or thing, whoever it is joined through. */
function joinedTo(view: PlanView, id: string, heard: Heard[]): Shown[] {
  const found = new Map<string, Shown>();
  const put = (node: PlanNode | undefined, under: string, line: LineLook) => {
    if (!node) return;
    const before = found.get(node.id);
    // Joined in more than one way: the decided one is what matters, and is said first.
    if (!before) found.set(node.id, shown(node, under, line));
    else if (before.under !== under) found.set(node.id, { ...before, under: strongest([line, before.line]) === line && line !== before.line ? under : before.under, line: strongest([line, before.line]) });
  };
  const at = (one: string) => view.nodes.find((each) => each.id === one);
  for (const line of view.lines) {
    if (line.from === id) put(at(line.to), line.forward, lookOf(line));
    else if (line.to === id) put(at(line.from), line.back, lookOf(line));
  }
  for (const each of heard) {
    const decision = each.decision;
    if (!decision) continue;
    const person = (who: { person: string } | { outside: string }): PlanNode => ("person" in who ? at(who.person)! : (at(`outside:${who.outside.toLowerCase()}`) ?? { id: `outside:${who.outside.toLowerCase()}`, sort: "outside", name: who.outside, photo: null, lines: [] }));
    if (decision.kind === "passing") {
      const people = [...decision.to.map((who) => [person(who), "receives it"] as const), ...(decision.held_by ? [[person(decision.held_by), decision.until_age ? `keeps it until ${decision.until_age}` : "keeps it for now"] as const] : []), ...(decision.instead ? [[person(decision.instead), "receives it, if not"] as const] : [])];
      if (decision.things.includes(id)) for (const [who, under] of people) put(who, `${under}?`, "dotted");
      for (const [who, under] of people) if (who.id === id) for (const thing of decision.things) put(at(thing), `${under}?`, "dotted");
    } else if (decision.kind === "acting") {
      const of = decision.for ? ("person" in decision.for ? decision.for.person : "thing" in decision.for ? decision.for.thing : decision.for.duty) : null;
      const who = person(decision.who);
      if (of === id) put(who, "for this?", "dotted");
      if (who.id === id && of) put(at(of), "for this?", "dotted");
    }
  }
  return [...found.values()];
}

const HOME: Shown = { id: "home", name: "Our home", sort: "home", icon: "property", photo: null, under: "", line: "recorded" };
const setOf = (view: PlanView, set: string): Shown => ({ id: `sort:${set}`, name: SETS[set]!.name, sort: "group", icon: SETS[set]!.icon, photo: null, under: String(membersOf(view, set).length), line: "recorded" });

/** What to draw: whatever is in the middle, and everything joined to it. */
export function sceneOf({ view, middle, heard, look, stage }: Pick<PlanValue, "view" | "middle" | "heard" | "look" | "stage">): Scene {
  if (look && middle === look.person) return lookScene(view, look, stage);
  const node = view.nodes.find((each) => each.id === middle);
  if (node) return { middle: shown(node, "", "recorded"), around: fit(joinedTo(view, middle, heard), middle) };
  const [kind, ...more] = middle.split(":");
  if (kind === "sort") {
    const set = SETS[more[0]!] ? more[0]! : "done";
    const members = membersOf(view, set).map((each) => shown(each, ...standing(view, each)));
    const first = members.sort((a, b) => Number(b.line === "open") - Number(a.line === "open")).slice(0, members.length > MOST ? MOST - 1 : MOST);
    const rest = members.length - first.length;
    return { middle: { ...setOf(view, set), under: "" }, around: rest ? [...first, { id: `rest:sort:${set}`, name: `${rest} more`, sort: "group", icon: SETS[set]!.icon, photo: null, under: "", line: "recorded" }] : first };
  }
  if (kind === "set" || kind === "rest") {
    // A set is named by what it hangs on and what is said under it. What it hangs on can have colons of its own.
    const words = kind === "set" ? more.at(-1)! : null;
    const of = kind === "set" ? more.slice(0, -1).join(":") : more.join(":");
    const all = of.startsWith("sort:") ? membersOf(view, of.slice(5)).map((each) => shown(each, ...standing(view, each))) : joinedTo(view, of, heard);
    const members = words === null ? all.slice(MOST - 1) : all.filter((each) => each.under === words);
    const from = view.nodes.find((each) => each.id === of);
    return { middle: { id: middle, name: from ? from.name : (SETS[of.slice(5)]?.name ?? "More"), sort: from?.sort ?? "group", icon: from?.sort ?? SETS[of.slice(5)]?.icon ?? "duty", photo: from?.photo ?? null, under: words ?? "", line: "recorded" }, around: members.slice(0, MOST + 2) };
  }
  const people = view.nodes.filter((each) => each.sort === "person" || each.sort === "child");
  const waiting = (id: string) => view.checks.filter((each) => each.node === id && each.ask).length;
  return {
    middle: HOME,
    around: [...people.map((each) => shown(each, waiting(each.id) ? `${waiting(each.id)} to settle` : "", "recorded")), ...Object.keys(SETS).filter((set) => membersOf(view, set).length).map((set) => setOf(view, set))],
  };
}

/** As many lines as the picture holds while looking ahead. The rest are behind one circle. */
const AHEAD = 8;
/** What would have come up by then: what is open first. */
export function comeUp(look: NonNullable<PlanValue["look"]>, stage: PlanValue["stage"]) {
  const by = look.items.filter((each) => STAGES.indexOf(each.stage) <= STAGES.indexOf(stage));
  const all = [...by.filter((each) => each.state === "open"), ...by.filter((each) => each.state !== "open")];
  return all.length > AHEAD ? { shown: all.slice(0, AHEAD - 1), rest: all.slice(AHEAD - 1) } : { shown: all, rest: [] };
}
/** The same picture with one person not there. What is covered has moved to someone, and what is open has nobody. */
function lookScene(view: PlanView, look: NonNullable<PlanValue["look"]>, stage: PlanValue["stage"]): Scene {
  const { shown: first, rest } = comeUp(look, stage);
  const around = first.map((each): Shown => {
    const node = view.nodes.find((one) => one.id === each.node);
    const sort = !node || node.sort === "person" || node.sort === "child" ? "duty" : node.sort;
    const nobody = each.key.startsWith("told:") ? "nobody else can find it" : each.key.startsWith("gives:") ? "nobody to receive it" : "nobody";
    return { id: `item:${each.key}`, name: each.what, sort, icon: sort, photo: sort === "duty" ? null : node!.photo, under: each.to ?? nobody, line: each.state === "open" ? "open" : each.state === "moves" ? "moved" : "decided" };
  });
  const more: Shown[] = rest.length ? [{ id: "covered", name: `${rest.length} more`, sort: "group", icon: "duty", photo: null, under: rest.some((each) => each.state === "open") ? "some with nobody" : "have someone", line: rest.some((each) => each.state === "open") ? "open" : "moved" }] : [];
  return { middle: shown(view.nodes.find((each) => each.id === look.person)!, "", "recorded"), around: [...around, ...more] };
}

export const sortName = (sort: PlanNode["sort"]) => SORTS[sort] ?? "";
