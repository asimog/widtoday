import { limits } from "@/config/limits";
import { addDays } from "@/shared/repeat";
import {
  ROLE_WORDS, SITUATIONS, STAGES, type About, type Decision, type Kept, type LookItem, type LookSince, type PlanAnswer, type PlanAsk, type PlanCheck, type PlanDuty, type PlanFacts, type PlanLine, type PlanLook, type PlanNode, type Situation, type Stage, type Who,
} from "@/shared/planning";

/**
 * Everything the private planner works out. Plain code with no AI, so the same facts always give the
 * same answer. It says what follows from what is written down. It isn't a prediction or legal advice.
 */
type Row = Decision & Pick<Kept, "id" | "version" | "level" | "settled" | "onlyMe" | "mine" | "by" | "byId" | "changed">;
type Passing = Extract<Decision, { kind: "passing" }>;
type Acting = Extract<Decision, { kind: "acting" }>;
const isPassing = <T extends { kind: string }>(each: T): each is Extract<T, { kind: "passing" }> => each.kind === "passing";
const isActing = <T extends { kind: string }>(each: T): each is Extract<T, { kind: "acting" }> => each.kind === "acting";

const personIn = (who: Who | About | undefined) => (who && "person" in who ? who.person : null);
const thingIn = (about: About | undefined) => (about && "thing" in about ? about.thing : null);
const dutyIn = (about: About | undefined) => (about && "duty" in about ? about.duty : null);
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const listed = (names: string[]) => (names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : (names[0] ?? ""));
const counted = (count: number, one: string, many: string) => `${["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine"][count] ?? count} ${count === 1 ? one : many}`;
/** Things of value that someone has to be given. The rest only have to be found or stopped. */
const TO_GIVE = new Set(["object", "property", "account"]);
export const dutyName = (duty: PlanDuty) => (duty.forWhom && duty.kind === "care" ? `${duty.what} for ${duty.forWhom}` : duty.what);
/** "when Dr Shah and my sister agree", or only a name. */
const beginsWhen = (decides: string) => {
  const said = decides.replace(/^when\s+/i, "").replace(/\.$/, "");
  return /\b(say|agree|decide|confirm)s?\b/i.test(said) ? said : `${said} says so`;
};

function namesFor(facts: PlanFacts) {
  const people = new Map(facts.people.map((each) => [each.id, each.name]));
  const things = new Map(facts.things.map((each) => [each.id, each.name]));
  const duties = new Map(facts.duties.map((each) => [each.key, dutyName(each)]));
  const who = (given: Who) => ("person" in given ? (people.get(given.person) ?? "someone who isn't here any more") : given.outside);
  // Something they may no longer see is never named or hinted at.
  const thing = (id: string) => things.get(id) ?? "something not shown";
  const about = (given: About) => ("person" in given ? who(given) : "thing" in given ? thing(given.thing) : (duties.get(given.duty) ?? "something that has changed"));
  return { who, about, thing };
}

/** A decision in plain sentences. */
export function sentenceFor(facts: PlanFacts, each: Decision): string {
  const { who, about, thing } = namesFor(facts);
  if (each.kind === "wish") return each.words;
  if (each.kind === "passing") {
    const what = [...each.things.map(thing), ...(each.rest ? ["everything not given any other way"] : [])];
    const first = `${listed(what)} ${what.length === 1 ? "passes" : "pass"} to ${listed(each.to.map(who))}`;
    return [
      `${first.charAt(0).toUpperCase()}${first.slice(1)}${each.after ? `, after ${who(each.after)}` : ""}.`,
      each.held_by && `${who(each.held_by)} keeps it${each.until_age ? ` until ${each.to.length === 1 ? who(each.to[0]!) : "each of them"} is ${each.until_age}` : " for now"}.`,
      each.instead && `If that can't be, ${who(each.instead)}.`,
    ].filter(Boolean).join(" ");
  }
  return [
    `${who(each.who)} ${ROLE_WORDS[each.role].does}${each.role === "executor" ? "" : ` ${each.for ? about(each.for) : each.role === "guardian" ? "the children" : "you"}`}.`,
    each.instead && `If ${who(each.who)} can't, ${who(each.instead)}.`,
    each.decides && `It begins when ${beginsWhen(each.decides)}.`,
  ].filter(Boolean).join(" ");
}

/** Answers that don't agree. Both are shown, and neither wins. */
export function disputesIn(facts: PlanFacts, rows: Row[]): Map<string, string> {
  const { who } = namesFor(facts);
  const found = new Map<string, string>();
  const clash = (a: Row, b: Row, why: string) => (found.set(a.id, why), found.set(b.id, why));
  const given = rows.filter(isPassing);
  for (const thing of facts.things) {
    const all = given.filter((each) => each.things.includes(thing.id));
    const first = all[0];
    if (!first) continue;
    for (const other of all.slice(1)) if (!same(first.to, other.to)) clash(first, other, `${thing.name} is down to go to ${listed(first.to.map(who))}, and to ${listed(other.to.map(who))}.`);
    for (const each of all) {
      if (thing.passesItself && thing.holders.length > 1) found.set(each.id, `${thing.name} is held together, and passes to the other holder by itself.`);
      else if (thing.named && !each.to.some((one) => thing.named!.toLowerCase().includes(who(one).toLowerCase()))) found.set(each.id, `${thing.named} is named on ${thing.name} itself, which usually comes first.`);
    }
  }
  const whole = given.filter((each) => each.rest);
  for (const other of whole.slice(1)) if (!same(whole[0]!.to, other.to)) clash(whole[0]!, other, "There are two different answers for everything else.");
  const acting = rows.filter(isActing).filter((each) => each.role !== "told");
  acting.forEach((each, at) => {
    for (const other of acting.slice(at + 1)) {
      // Each of the two chooses who carries out their own.
      const apart = each.role === "executor" && each.byId !== other.byId;
      if (!apart && other.role === each.role && same(other.for, each.for) && !same(other.who, each.who)) clash(each, other, `Both ${who(each.who)} and ${who(other.who)} are down for this.`);
    }
  });
  return found;
}

const DOES: Record<Acting["role"], [under: string, over: string]> = {
  guardian: ["theirs to look after", "would look after them"], executor: ["", ""], money: ["whose money they act on", "acts on their money"], health: ["who they speak for", "speaks about their health"], online: ["whose accounts they see to", "sees to their accounts"], stand_in: ["they would cover this", "would cover this"], told: ["they can find this", "can find it"],
};

/** The picture: who and what there is, and how they are joined, in plain words from each side. */
export function pictureOf(facts: PlanFacts, rows: Kept[]): { nodes: PlanNode[]; lines: PlanLine[] } {
  const nodes = new Map<string, PlanNode>();
  const lines: PlanLine[] = [];
  const put = (node: PlanNode) => void nodes.set(node.id, node);
  for (const each of facts.people) put({ id: each.id, sort: each.role === "child" ? "child" : "person", name: each.name, photo: null, lines: each.age === null ? [] : [["Age", String(each.age)]] });
  for (const each of facts.things) put({ id: each.id, sort: each.sort, name: each.name, photo: each.photo, lines: each.lines });
  for (const each of facts.duties) put({ id: each.key, sort: each.kind === "bill" ? "bill" : "duty", name: each.what, photo: null, lines: ([["For", each.forWhom], ["How often", each.howOften]] as [string, string][]).filter(([, value]) => value) });
  const nodeOf = (given: Who | About): string | null => {
    if ("outside" in given) {
      const id = `outside:${given.outside.toLowerCase()}`;
      if (!nodes.has(id)) put({ id, sort: "outside", name: given.outside, photo: null, lines: [] });
      return id;
    }
    const id = "person" in given ? given.person : "thing" in given ? given.thing : given.duty;
    return nodes.has(id) ? id : null;
  };
  const join = (from: string | null, to: string | null, kind: PlanLine["kind"], forward: string, back: string, more: Partial<PlanLine> = {}) => {
    if (!from || !to || from === to) return;
    lines.push({ id: `${kind}:${from}:${to}:${more.decision ?? ""}`, from, to, kind, forward, back, source: "recorded", decision: null, disputed: false, ...more });
  };
  const known = (id: string | null) => (id && nodes.has(id) ? id : null);
  for (const each of facts.duties) {
    const pays = each.kind === "bill";
    join(known(each.doneId), each.key, "does", pays ? "theirs to pay" : "theirs to do", pays ? "pays it" : "does it", { source: each.source });
    join(known(each.standId), each.key, "covers", "they could step in", "can step in");
    join(each.key, known(each.forId), "cares", "it's for them", "they rely on this");
  }
  for (const each of facts.things) {
    for (const one of each.holders) join(known(one), each.id, "holds", "in their name", "in whose name it is");
    for (const one of each.knownBy ?? []) join(known(one), each.id, "knows", "they know where", "knows where");
    const named = each.named?.trim();
    const here = named && facts.people.find((one) => one.name.toLowerCase() === named.toLowerCase());
    if (named) join(each.id, nodeOf(here ? { person: here.id } : { outside: named }), "named", "is named on it", "they are named on it");
  }
  for (const each of rows) {
    const more = { source: "decided" as const, decision: each.id, disputed: each.disputed !== null };
    if (isPassing(each)) {
      for (const thing of each.things.map(known)) {
        for (const to of each.to) join(thing, nodeOf(to), "passes", "receives it", "would be theirs", more);
        if (each.held_by) join(nodeOf(each.held_by), thing, "keeps", "theirs to keep safe", each.until_age ? `keeps it until ${each.until_age}` : "keeps it for now", more);
        if (each.instead) join(thing, nodeOf(each.instead), "passes", "receives it, if not", "theirs, if not", more);
      }
      if (each.rest) each.to.forEach(nodeOf);
    } else if (isActing(each)) {
      const [under, over] = DOES[each.role];
      const of = each.for ? nodeOf(each.for) : null;
      const doer = nodeOf(each.who);
      if (of) join(doer, of, "acts", under, over, more);
      if (each.instead) {
        const next = nodeOf(each.instead);
        if (of) join(next, of, "acts", `${under}, if not`, `${over}, if not`, more);
      }
    }
  }
  return { nodes: [...nodes.values()], lines };
}

export type Settles = { add: Decision } | { change: string; decision: Decision } | null;
type Check = PlanCheck & { settle?: (answer: PlanAnswer) => Settles };
const answeredBy = ({ person, outside }: PlanAnswer): Who | null => (person ? { person } : outside?.trim() ? { outside: outside.trim() } : null);
/** Only the decision, without what is known about how it is kept. */
export function bare(row: Kept): Decision {
  const { id, version, level, settled, onlyMe, mine, by, byId, changed, said, disputed, ...decision } = row;
  void [id, version, level, settled, onlyMe, mine, by, byId, changed, said, disputed];
  return decision as Decision;
}
const covers = (duty: string) => (answer: PlanAnswer): Settles => {
  const one = answeredBy(answer);
  return one && { add: { kind: "acting", role: "stand_in", who: one, for: { duty }, from: "away" } };
};
const tells = (thing: string) => (answer: PlanAnswer): Settles => {
  const one = answeredBy(answer);
  return one && { add: { kind: "acting", role: "told", who: one, for: { thing }, from: "away" } };
};
const gives = (thing: string) => (answer: PlanAnswer): Settles => {
  const one = answeredBy(answer);
  return one && { add: { kind: "passing", things: [thing], to: [one] } };
};
const carriesOut = (answer: PlanAnswer): Settles => {
  const one = answeredBy(answer);
  return one && { add: { kind: "acting", role: "executor", who: one, agreed: "not_asked", from: "died" } };
};

function nodeFor(row: Decision): string | null {
  if (row.kind === "passing") return row.things[0] ?? personIn(row.to[0]);
  if (row.kind === "acting") return personIn(row.for) ?? thingIn(row.for) ?? dutyIn(row.for) ?? personIn(row.who);
  return null;
}
const isGiven = (thing: PlanFacts["things"][number]) => (thing.passesItself && thing.holders.length > 1) || Boolean(thing.named);

/** What isn't settled, the most useful first. Weight is how much an answer would put right. */
export function checksOf(facts: PlanFacts, rows: Kept[], me: string): Check[] {
  const { who } = namesFor(facts);
  const found: Check[] = [];
  const everyone = facts.people.map((each) => each.id);
  const grown = facts.people.filter((each) => each.role !== "child").map((each) => each.id);
  const faces = (...not: (string | null)[]) => grown.filter((id) => !not.includes(id));
  const asks = (question: string, people: string[], more: Partial<PlanAsk> = {}): PlanAsk => ({ question, people, say: [], words: false, ...more });
  const passing = rows.filter(isPassing);
  const acting = rows.filter(isActing);
  const childOf = (one: Who | undefined) => facts.people.find((each) => each.id === personIn(one) && each.role === "child");
  const couple = facts.people.filter((each) => each.role === "owner" || each.role === "owner_delegate").map((each) => each.id);
  const grownAge = limits().planGrownAge;

  for (const row of rows) if (row.disputed) found.push({ key: `disputed:${row.id}`, what: row.said, why: row.disputed, node: nodeFor(row), weight: 100, ask: null });

  for (const child of facts.people.filter((each) => each.role === "child")) {
    if (acting.some((each) => each.role === "guardian" && (!each.for || personIn(each.for) === child.id))) continue;
    found.push({
      key: `guardian:${child.id}`, what: `Someone to look after ${child.name}`, why: "This has never been decided.", node: child.id, weight: 95,
      ask: asks(couple.length > 1 ? `If neither of you could, who would look after ${child.name}?` : `If you couldn't, who would look after ${child.name}?`, faces(...couple)),
      settle: (answer) => {
        const one = answeredBy(answer);
        return one && { add: { kind: "acting", role: "guardian", who: one, for: { person: child.id }, agreed: "not_asked", from: "died" } };
      },
    });
  }
  if (!acting.some((each) => each.role === "executor" && each.byId === me)) found.push({ key: "executor", what: "Someone to carry out what you decide", why: "Nobody is down to see it through.", node: me, weight: 75, ask: asks("Who would see that all of this is done?", faces(me)), settle: carriesOut });

  for (const row of passing) {
    const young = row.to.map(childOf).find(Boolean);
    const change = (more: Partial<Passing>): Settles => ({ change: row.id, decision: { ...(bare(row) as Passing), ...more } });
    const names = listed(row.to.map(who));
    if (young && !row.held_by) found.push({
      key: `held:${row.id}`, what: `Who keeps it until ${young.name} is grown`, why: `${young.name} is still a child.`, node: nodeFor(row), weight: 80, ask: asks(`Who would keep it until ${young.name} is ${grownAge}?`, faces()),
      settle: (answer) => { const one = answeredBy(answer); return one && change({ held_by: one, until_age: grownAge }); },
    });
    else if (!row.instead && !row.rest && row.level >= 2) found.push({
      key: `instead:${row.id}`, what: `Who receives it if ${names} can't`, why: "There is nobody after the first.", node: nodeFor(row), weight: 20, ask: asks(`If ${names} can't receive it, who could?`, everyone.filter((id) => !row.to.some((one) => personIn(one) === id))),
      settle: (answer) => { const one = answeredBy(answer); return one && change({ instead: one }); },
    });
  }
  for (const row of acting) {
    const name = who(row.who);
    const node = nodeFor(row);
    const change = (more: Partial<Acting>): Settles => ({ change: row.id, decision: { ...(bare(row) as Acting), ...more } });
    const other = (answer: PlanAnswer) => { const one = answeredBy(answer); return one && change({ who: one, agreed: "not_asked" }); };
    if (childOf(row.who)) found.push({ key: `child:${row.id}`, what: row.said, why: `${name} is still a child.`, node, weight: 85, ask: asks("Who could it be instead?", faces()), settle: other });
    if (row.agreed === "no") found.push({ key: `no:${row.id}`, what: row.said, why: `${name} said no.`, node, weight: 92, ask: asks("Who could it be instead?", faces(personIn(row.who))), settle: other });
    else if (["guardian", "executor", "money", "health"].includes(row.role)) {
      if (row.agreed !== "yes") found.push({
        key: `agreed:${row.id}`, what: `Whether ${name} has agreed`, why: `${name} is down for this, and may not know.`, node, weight: 50, ask: asks(`Has ${name} said yes to this?`, [], { say: [{ value: "yes", label: "Yes" }, { value: "no", label: "They said no" }] }),
        settle: ({ say }) => (say === "yes" || say === "no" ? change({ agreed: say }) : null),
      });
      if (!row.instead) found.push({
        key: `instead:${row.id}`, what: `Who it would be if ${name} can't`, why: "There is nobody after the first.", node, weight: row.role === "guardian" ? 48 : 22, ask: asks(`If ${name} can't, who could?`, faces(personIn(row.who), personIn(row.for))),
        settle: (answer) => { const one = answeredBy(answer); return one && change({ instead: one }); },
      });
    }
    if (row.role !== "money" && row.role !== "health") continue;
    if (!row.decides) found.push({
      key: `decides:${row.id}`, what: `When ${name} may begin`, why: "Somebody has to say that a person is unable to act. Nobody is down for that.", node, weight: 60, ask: asks(`Who would say that ${name} should begin?`, faces(personIn(row.who)), { words: true }),
      settle: (answer) => { const said = answer.words?.trim() || (answer.person && who({ person: answer.person })); return said ? change({ decides: said }) : null; },
    });
    const papers = facts.things.filter((each) => each.sort === "document_record");
    if (!row.paper) found.push({
      key: `paper:${row.id}`, what: `The paper that lets ${name} act`, why: "Without one, a bank or a hospital may not listen.", node, weight: 55, ask: papers.length ? asks("Which paper says so?", [], { say: papers.slice(0, limits().planChoices).map((each) => ({ value: each.id, label: each.name })) }) : null,
      settle: ({ say }) => (papers.some((each) => each.id === say) ? change({ paper: say! }) : null),
    });
  }

  const rest = passing.some((each) => each.rest);
  const loose = facts.things.filter((each) => TO_GIVE.has(each.sort) && !isGiven(each) && !passing.some((one) => one.things.includes(each.id)));
  if (!rest) {
    for (const each of loose) found.push({ key: `gives:${each.id}`, what: each.name, why: "Nobody is down to receive this.", node: each.id, weight: each.sort === "object" ? 34 : 38, ask: asks(`Who is ${each.name} for?`, everyone), settle: gives(each.id) });
    if (loose.length > 2) found.push({
      key: "rest", what: "Everything else", why: `${counted(loose.length, "thing has", "things have")} nobody down to receive them.`, node: null, weight: 30 + Math.min(loose.length, 10) * 4, ask: asks("Who should have everything that isn't given any other way?", everyone),
      settle: (answer) => { const one = answeredBy(answer); return one && { add: { kind: "passing", things: [], rest: true, to: [one] } }; },
    });
  }

  for (const each of facts.duties) {
    if (each.kind === "job" || each.standId || acting.some((one) => one.role === "stand_in" && dutyIn(one.for) === each.key)) continue;
    found.push({
      key: `covers:${each.key}`, what: dutyName(each), why: each.doneId ? `Only ${who({ person: each.doneId })} ${each.kind === "bill" ? "pays" : "does"} this.` : "Nobody is down to do this.", node: each.key, weight: each.kind === "care" ? 66 : each.kind === "bill" ? 44 : 36,
      ask: asks(`${dutyName(each)}: who could step in?`, faces(each.doneId, each.forId)), settle: covers(each.key),
    });
  }
  for (const each of facts.things) {
    const told = acting.some((one) => one.role === "told" && thingIn(one.for) === each.id);
    if (each.knownBy && each.knownBy.length < 2 && !told) found.push({
      key: `told:${each.id}`, what: each.name, why: each.knownBy.length ? `Only ${who({ person: each.knownBy[0]! })} knows where this is.` : "Nobody is down as knowing where this is.", node: each.id, weight: each.sort === "document_record" || each.sort === "account" ? 46 : 18,
      ask: asks(`Who else could find ${each.name}?`, faces(...each.knownBy)), settle: tells(each.id),
    });
    if (each.sort !== "document_record") continue;
    if (each.expires && each.expires < facts.today) found.push({ key: `expired:${each.id}`, what: each.name, why: "It has run out.", node: each.id, weight: 40, ask: null });
    else if (each.checked && each.checked < addDays(facts.today, -limits().planCheckPapersDays)) found.push({ key: `old:${each.id}`, what: each.name, why: "Nobody has checked this for a long time.", node: each.id, weight: 16, ask: null });
  }
  for (const each of facts.changes) {
    const before = rows.filter((row) => row.kind !== "wish" && row.changed < each.date);
    if (before.length) found.push({ key: `since:${each.name}:${each.date}`, what: each.name, why: `${counted(before.length, "decision was", "decisions were")} made before this, and may need another look.`, node: null, weight: 35, ask: null });
  }
  if (!rows.some((each) => each.kind === "wish" && each.byId === me)) found.push({
    key: "wish", what: "Your own words", why: "Nothing is written yet.", node: me, weight: 15, ask: asks("Is there anything you want said, kept or remembered?", [], { words: true }), settle: ({ words }) => (words?.trim() ? { add: { kind: "wish", words: words.trim() } } : null),
  });
  return found.sort((a, b) => b.weight - a.weight || a.key.localeCompare(b.key));
}

/** What two things being joined means, when somebody joins them by hand. Null when they don't go together. */
export function joined(facts: PlanFacts, one: string, other: string): Decision | null {
  const sortOf = (id: string) => {
    const person = facts.people.find((each) => each.id === id);
    if (person) return person.role === "child" ? "child" : "grown";
    const thing = facts.things.find((each) => each.id === id);
    if (thing) return TO_GIVE.has(thing.sort) || thing.sort === "recipe" ? "gives" : thing.knownBy ? "found" : "other";
    return facts.duties.some((each) => each.key === id) ? "duty" : id.startsWith("outside:") ? "outside" : "other";
  };
  const pair = (a: string, b: string[]): [string, string] | null => (sortOf(one) === a && b.includes(sortOf(other)) ? [one, other] : sortOf(other) === a && b.includes(sortOf(one)) ? [other, one] : null);
  const who = (id: string): Who => (id.startsWith("outside:") ? { outside: id.slice("outside:".length) } : { person: id });
  const given = pair("gives", ["grown", "child", "outside"]);
  if (given) return { kind: "passing", things: [given[0]], to: [who(given[1])] };
  const found = pair("found", ["grown", "outside"]);
  if (found) return { kind: "acting", role: "told", who: who(found[1]), for: { thing: found[0] }, from: "away" };
  const duty = pair("duty", ["grown", "outside"]);
  if (duty) return { kind: "acting", role: "stand_in", who: who(duty[1]), for: { duty: duty[0] }, from: "away" };
  const child = pair("child", ["grown", "outside"]);
  return child && { kind: "acting", role: "guardian", who: who(child[1]), for: { person: child[0] }, agreed: "not_asked", from: "died" };
}

/** The one sentence above the picture. */
export function openSentence(checks: PlanCheck[]): string {
  const count = (which: RegExp) => checks.filter((each) => which.test(each.key)).length;
  const [unsure, alone, loose] = [count(/^disputed:/), count(/^(guardian|executor|covers|no|child)\b/), count(/^(gives|told):/)];
  if (unsure) return `${counted(unsure, "answer doesn't", "answers don't")} agree with something else.`;
  if (alone) return `${counted(alone, "thing has", "things have")} no one to act for ${alone === 1 ? "it" : "them"}.`;
  if (loose) return `${counted(loose, "thing isn't", "things aren't")} decided yet.`;
  return "Everything written down here has someone.";
}

/* ---------- What if ---------- */

const DAILY = /\b(daily|every ?day|each day|weekday|school day|morning|evening|night|twice a day)/i;
const WEEKLY = /\b(week|monday|tuesday|wednesday|thursday|friday|saturday|sunday)/i;
const YEARLY = /\b(year|season)/i;
/** When a duty would first be missed. */
function stageOf(duty: PlanDuty, today: string): Stage {
  if (duty.next) return duty.next <= addDays(today, 1) ? "tomorrow" : duty.next <= addDays(today, 7) ? "week" : duty.next <= addDays(today, 31) ? "month" : "later";
  if (DAILY.test(duty.howOften) || (duty.kind === "pet" && !duty.howOften)) return "tomorrow";
  if (YEARLY.test(duty.howOften)) return "later";
  return WEEKLY.test(duty.howOften) || duty.kind === "care" ? "week" : "month";
}

/** What would be left if one person couldn't be there. Eight steps, always in this order. */
export function lookAhead(facts: PlanFacts, rows: Kept[], person: string, situation: Situation): PlanLook {
  const { who } = namesFor(facts);
  const name = who({ person });
  const acting = rows.filter(isActing);
  const passing = rows.filter(isPassing);
  const items: LookItem[] = [];
  const others = facts.people.filter((each) => each.role !== "child" && each.id !== person).map((each) => each.id);
  const ask = (question: string, people = others): PlanAsk => ({ question, people, say: [], words: false });
  const standsIn = (duty: string) => acting.filter((each) => each.role === "stand_in" && dutyIn(each.for) === duty && each.agreed !== "no");

  // 1. Who can't help: them, and anyone whose own care hangs only on them.
  const reliesOn = (one: string, seen: Set<string>): boolean => {
    if (one === person) return true;
    if (seen.has(one)) return false;
    seen.add(one);
    return facts.duties.filter((duty) => duty.kind === "care" && duty.forId === one).some((duty) => {
      const helpers = [duty.doneId, duty.standId, ...standsIn(duty.key).map((each) => personIn(each.who) ?? "outside")].filter((id): id is string => Boolean(id));
      return helpers.length > 0 && helpers.every((id) => reliesOn(id, seen));
    });
  };
  const able = (id: string) => facts.people.some((each) => each.id === id && each.role !== "child") && !reliesOn(id, new Set());

  // 2. What they do, and 3. who is down to step in.
  for (const duty of facts.duties) {
    if (duty.doneId !== person && !(duty.doneId === null && duty.kind === "care")) continue;
    const pays = duty.kind === "bill";
    const inTurn = [
      ...(duty.standId && duty.standId !== person ? [{ who: { person: duty.standId } as Who, source: "recorded" as const }] : []),
      ...standsIn(duty.key).flatMap((each) => [each.who, each.instead]).filter((one): one is Who => Boolean(one) && personIn(one) !== person).map((one) => ({ who: one, source: "decided" as const })),
    ];
    const cover = inTurn.find((each) => "outside" in each.who || able(each.who.person));
    items.push({
      key: `covers:${duty.key}`, node: duty.key, what: dutyName(duty), stage: stageOf(duty, facts.today), source: cover?.source ?? duty.source, state: cover ? "moves" : "open", to: cover ? who(cover.who) : null,
      why: cover ? `${who(cover.who)} ${pays ? "could pay it" : "would step in"}.`
        : inTurn.length ? `${listed(inTurn.map((each) => who(each.who)))} ${inTurn.length === 1 ? "is" : "are"} down to step in, but couldn't on their own.`
          : duty.doneId ? `Only ${name} ${pays ? "pays" : "does"} this${duty.source === "inferred" ? ", going by your records" : ""}.` : "Nobody is down to do this.",
      ask: cover ? null : ask(`Who could ${pays ? "pay it" : "step in"}?`, others.filter((id) => id !== duty.forId && able(id))),
    });
  }

  // 4. People who rely on each other, each loop said once.
  const loops = loopsIn(facts).map((loop) => loop.map((id) => who({ person: id })));

  // 5. What only they can find or reach.
  for (const thing of facts.things) {
    if (!thing.knownBy?.includes(person) || thing.knownBy.length > 1) continue;
    const told = acting.filter((each) => each.role === "told" && thingIn(each.for) === thing.id && personIn(each.who) !== person).map((each) => who(each.who));
    const stage = thing.sort === "key" || thing.sort === "home_system" ? "week" : "month";
    items.push(told.length
      ? { key: `told:${thing.id}`, node: thing.id, what: thing.name, why: `${listed(told)} can find it.`, state: "moves", to: listed(told), stage, source: "decided", ask: null }
      : { key: `told:${thing.id}`, node: thing.id, what: thing.name, why: `Only ${name} knows where this is.`, state: "open", to: null, stage, source: "recorded", ask: ask(`Who else could find ${thing.name}?`) });
  }

  // 6. What was decided for this begins.
  const partner = facts.people.some((each) => (each.role === "owner" || each.role === "owner_delegate") && each.id !== person);
  const isTheirs = (each: Acting) => !each.for || personIn(each.for) === person;
  const begins = (each: Acting) => SITUATIONS.indexOf(situation) >= SITUATIONS.indexOf(each.from ?? ROLE_WORDS[each.role].from);
  const WORK: Partial<Record<Acting["role"], string>> = { executor: "Carrying out what was decided", money: `${name}'s money`, health: `${name}'s health`, online: `${name}'s online accounts` };
  let unsure: string | null = null;
  for (const each of acting) {
    if (each.role === "stand_in" || each.role === "told" || !begins(each)) continue;
    // Someone to look after a child is for when neither of the two can.
    if (each.role === "guardian" ? partner : each.role === "executor" ? each.byId !== person : !isTheirs(each)) continue;
    // Once someone is gone, nobody acts on their money or health any more.
    if (situation === "died" && (each.role === "money" || each.role === "health")) continue;
    const doer = personIn(each.who) !== person && each.agreed !== "no" ? each.who : each.instead && personIn(each.instead) !== person ? each.instead : null;
    items.push({ key: `acts:${each.id}`, node: personIn(each.for) ?? personIn(each.who) ?? person, what: WORK[each.role] ?? `Looking after ${each.for ? namesFor(facts).about(each.for) : "them"}`, state: doer ? "begins" : "open", to: doer ? who(doer) : null, why: doer ? each.said : `${who(each.who)} couldn't, and there is nobody after.`, stage: "week", source: "decided", ask: null });
    if (situation !== "unable" || !doer) continue;
    unsure = each.decides ? `${who(doer)} begins only when ${beginsWhen(each.decides)}.${each.paper ? "" : " The paper that lets them isn't written down."}` : `Nobody is down to say when ${name} is unable to act. Until someone does, ${who(doer)} can't begin.`;
  }
  if (situation === "unable" && !acting.some((each) => each.role === "money" && isTheirs(each))) {
    items.push({ key: `power:${person}`, node: person, what: `${name}'s money`, why: "Nobody is down to act on it.", state: "open", to: null, stage: "month", source: "recorded", ask: ask(`Who could act on ${name}'s money?`) });
  }

  // 7. What they leave: by itself, as it was decided, or with nobody down for it.
  if (situation === "died") {
    if (!acting.some((each) => each.role === "executor" && each.byId === person)) items.push({ key: "executor", node: person, what: "Carrying out what was decided", why: "Nobody is down to see it through.", state: "open", to: null, stage: "month", source: "recorded", ask: null });
    for (const thing of facts.things) {
      const give = TO_GIVE.has(thing.sort);
      if ((!give && !thing.named) || (thing.holders.length > 0 && !thing.holders.includes(person))) continue;
      const base = { key: `gives:${thing.id}`, node: thing.id, what: thing.name, stage: "later" as const, ask: null };
      const along = thing.holders.filter((id) => id !== person);
      const given = passing.find((each) => each.things.includes(thing.id)) ?? passing.find((each) => each.rest);
      if (thing.passesItself && along.length) items.push({ ...base, state: "moves", to: listed(along.map((id) => who({ person: id }))), why: "It passes to the other holder by itself.", source: "recorded" });
      else if (thing.named) items.push({ ...base, state: "moves", to: thing.named, why: `${thing.named} is named on it.`, source: "recorded" });
      else if (given) {
        const to = given.to.filter((one) => personIn(one) !== person);
        const last = to.length ? to : given.instead ? [given.instead] : [];
        items.push({ ...base, state: last.length ? "begins" : "open", to: last.length ? listed(last.map(who)) : null, source: "decided", why: !last.length ? "The only one down for it is the person who is gone." : given.after && personIn(given.after) !== person ? `It waits until ${who(given.after)} is gone too.` : given.said });
      } else items.push({ ...base, state: "open", to: null, why: "Nobody is down to receive this.", source: "recorded", ask: ask(`Who is ${thing.name} for?`, facts.people.filter((each) => each.id !== person).map((each) => each.id)) });
    }
  }

  // 8. Money, month by month.
  const order = { open: 0, moves: 1, begins: 2 } as const;
  return {
    person, name, situation, loops, unsure,
    items: items.sort((a, b) => STAGES.indexOf(a.stage) - STAGES.indexOf(b.stage) || order[a.state] - order[b.state] || a.key.localeCompare(b.key)),
    money: moneyThen(facts, acting.filter((each) => each.role === "money" && isTheirs(each)), person, situation),
  };
}

function moneyThen({ money, ...facts }: PlanFacts, reach: Acting[], person: string, situation: Situation): PlanLook["money"] {
  if (!money?.income.length || !money.spending) return null;
  const { who } = namesFor({ money, ...facts });
  const name = who({ person });
  const sum = (rows: { amount: number }[]) => Math.round(rows.reduce((total, each) => total + each.amount, 0));
  const incomeNow = sum(money.income);
  // Unable to act, it goes on only if someone who was named, and may begin, can reach the accounts.
  const able = reach.find((each) => each.agreed !== "no" && each.decides && personIn(each.who) !== person);
  const goesOn = situation === "away" || (situation === "unable" && able !== undefined);
  const incomeThen = goesOn ? incomeNow : sum(money.income.filter((each) => each.by !== person));
  const spending = Math.round(money.spending);
  const left = incomeThen - spending;
  return {
    incomeNow, incomeThen, spending, left,
    months: left < 0 && money.savings !== null ? Math.floor(money.savings / -left) : null,
    why: !money.income.some((each) => each.by === person) ? `None of the income written down is ${name}'s.`
      : situation === "away" ? `${name} is taken to still be paid.`
        : situation === "died" ? `${name}'s income would stop.`
          : able ? `${who(able.who)} could reach ${name}'s income.` : `Nobody could reach ${name}'s income.`,
  };
}

/** People who rely on each other for care, each loop once. "Is done by" is followed; nothing else is. */
export function loopsIn({ duties }: Pick<PlanFacts, "duties">): string[][] {
  const next = new Map<string, Set<string>>();
  for (const duty of duties) {
    if (duty.kind !== "care" || !duty.forId || !duty.doneId || duty.forId === duty.doneId) continue;
    next.set(duty.forId, (next.get(duty.forId) ?? new Set()).add(duty.doneId));
  }
  const found = new Map<string, string[]>();
  for (const start of next.keys()) {
    const walk = (path: string[]) => {
      for (const id of next.get(path.at(-1)!) ?? []) {
        if (id === start) found.set([...path].sort().join(" "), path);
        else if (!path.includes(id)) walk([...path, id]);
      }
    };
    walk([start]);
  }
  return [...found.values()];
}

/** What an open line in a look is settled with. */
export function settleLook(facts: PlanFacts, key: string, answer: PlanAnswer): Settles {
  const cut = key.indexOf(":");
  const [kind, id] = cut < 0 ? [key, ""] : [key.slice(0, cut), key.slice(cut + 1)];
  const one = answeredBy(answer);
  const isThing = facts.things.some((each) => each.id === id);
  if (kind === "covers" && facts.duties.some((each) => each.key === id)) return covers(id)(answer);
  if (kind === "told" && isThing) return tells(id)(answer);
  if (kind === "gives" && isThing) return gives(id)(answer);
  if (kind === "power" && one && facts.people.some((each) => each.id === id)) return { add: { kind: "acting", role: "money", who: one, for: { person: id }, agreed: "not_asked", from: "unable" } };
  return null;
}

/** What was solved, what is left and what is new between two looks. */
export function since(before: PlanLook, after: PlanLook, on: string | null = null): LookSince {
  const open = (look: PlanLook) => new Map(look.items.filter((each) => each.state === "open").map((each) => [each.key, each.what]));
  const [was, is] = [open(before), open(after)];
  const names = (map: Map<string, string>, keep: (key: string) => boolean) => [...map].filter(([key]) => keep(key)).map(([, what]) => what);
  return { on, solved: names(was, (key) => !is.has(key)), left: names(is, (key) => was.has(key)), added: names(is, (key) => !was.has(key)) };
}
