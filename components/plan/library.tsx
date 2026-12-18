"use client";

import { useEffect, useMemo, useState } from "react";
import { createLibrary, defineComponent } from "@openuidev/react-lang";
import { Eye, EyeOff, Printer } from "lucide-react";
import { z } from "zod/v4";
import { Face } from "@/components/basic/face";
import { listOf, piecesOf, shown, type Piece } from "@/components/kit";
import { PLAN_LABEL, ROLE_WORDS, STAGES, type Decision, type Kept, type PlanNode, type Who } from "@/shared/planning";
import { named, usePlan, type Heard, type PlanValue } from "./context";
import { Picture, Sign } from "./picture";
import { DecisionCard, GapCard as Gap, HeardCard, Question, SituationPicker as Situations, TimeSlider, Tray } from "./tray";

/*
 * The private library. It is loaded only by the planner's own page, which only the Owner and the
 * OwnerDelegate can open, and no other library names anything in it. Its parts show what the planner
 * already holds. The AI decides which are shown, and turns a sentence into dotted lines. Saved
 * programs don't exist here, but the order of props is still what the AI learns, so keep it.
 */
const name = z.string().describe("a name exactly as it is listed");
const person = z.string().describe("a name as it is listed, or the name of someone outside the home");
const nothing = () => null;

/* ---------- dotted lines: what was understood ---------- */
export const Passing = defineComponent({
  name: "Passing", description: "Who should receive something. It is only drawn until a person presses it.",
  props: z.object({
    things: z.array(name).min(1).describe('what passes on. "everything else" for all that isn\'t given any other way'), to: z.array(person).min(1), kept_by: person.optional().describe("who keeps it until they are old enough"),
    until_age: z.number().optional(), after: person.optional().describe("only once this person is gone too"), instead: person.optional().describe("who, if the first can't"),
  }),
  component: nothing,
});
const PARTS = { "looks after a child": "guardian", "carries out what is decided": "executor", "acts on money": "money", "speaks about health": "health", "sees to online accounts": "online", "steps in for a duty": "stand_in", "can find a thing": "told" } as const;
export const Acting = defineComponent({
  name: "Acting", description: "Who should do something for someone, or step in.",
  props: z.object({
    does: z.enum(Object.keys(PARTS) as [keyof typeof PARTS, ...(keyof typeof PARTS)[]]), who: person, for: name.optional().describe("the person, duty or thing it is about. Leave out for the writer"), instead: person.optional().describe("who, if the first can't"),
    begins_when: z.string().optional().describe("who says that it begins, as it was said, such as Dr Shah and my sister agree"),
  }),
  component: nothing,
});
export const Wish = defineComponent({
  name: "Wish", description: "Something the writer wants said, done or kept. Copy their own words exactly. Never reword them.",
  props: z.object({ words: z.string(), about: name.optional(), for: person.optional() }), component: nothing,
});

const text = (value: unknown) => shown(value).trim();
/** Puts names back to who and what they are. Someone who isn't listed is someone outside the home. */
export function understood(plan: Pick<PlanValue, "view">, piece: Piece, key: string): Heard | null {
  const { view } = plan;
  const missing: string[] = [];
  const isPerson = (sort: PlanNode["sort"]) => sort === "person" || sort === "child" || sort === "outside";
  const who = (value: unknown): Who | undefined => {
    if (!text(value)) return undefined;
    const said = /^(me|myself|i)$/i.test(text(value)) ? view.nodes.find((each) => each.id === view.me)! : named(view, text(value), isPerson);
    return said && said.sort !== "outside" ? { person: said.id } : { outside: said?.name ?? text(value) };
  };
  const thing = (value: unknown) => {
    const found = named(view, text(value), (sort) => !isPerson(sort) && sort !== "duty" && sort !== "bill");
    if (!found) missing.push(text(value));
    return found;
  };
  const call = (one: Who | undefined) => (!one ? "" : "outside" in one ? one.outside : (view.nodes.find((each) => each.id === one.person)?.name ?? ""));
  const { props } = piece;
  if (piece.typeName === "Passing") {
    const said = listOf(props.things as unknown[]).map(text).filter(Boolean);
    const rest = said.some((each) => /^every(thing)?\b.*\b(else|rest)|^the rest|^all the rest/i.test(each));
    const things = said.filter((each) => !/^every(thing)?\b.*\b(else|rest)|^the rest|^all the rest/i.test(each)).flatMap((each) => thing(each) ?? []);
    const to = listOf(props.to as unknown[]).flatMap((each) => who(each) ?? []);
    const [held, after, instead] = [who(props.kept_by), who(props.after), who(props.instead)];
    if (!to.length || !said.length) return null;
    const age = Math.round(Number(props.until_age));
    const decision: Decision = { kind: "passing", things: things.map((each) => each.id), to, ...(rest ? { rest } : {}), ...(held ? { held_by: held } : {}), ...(age >= 1 && age <= 40 ? { until_age: age } : {}), ...(after ? { after } : {}), ...(instead ? { instead } : {}) };
    const words = `${[...things.map((each) => each.name), ...missing, ...(rest ? ["Everything else"] : [])].join(", ")} to ${to.map(call).join(" and ")}${held ? `. ${call(held)} keeps it${decision.until_age ? ` until ${decision.until_age}` : ""}` : ""}${after ? `, after ${call(after)}` : ""}${instead ? `. If not, ${call(instead)}` : ""}`;
    return { key, said: words, missing, decision: missing.length ? null : decision };
  }
  if (piece.typeName === "Acting") {
    const role = PARTS[text(props.does) as keyof typeof PARTS];
    const doer = who(props.who);
    if (!role || !doer) return null;
    const of = text(props.for);
    const at = !of ? null : role === "stand_in" ? named(view, of, (sort) => sort === "duty" || sort === "bill") : role === "told" ? thing(of) : named(view, of, (sort) => sort === "person" || sort === "child");
    if (of && !at && role !== "told") missing.push(of);
    const about = at ? (role === "stand_in" ? { duty: at.id } : role === "told" ? { thing: at.id } : { person: at.id }) : role === "money" || role === "health" || role === "online" ? { person: view.me } : undefined;
    if ((role === "guardian" || role === "stand_in" || role === "told") && !about && !missing.length) missing.push("who or what it is for");
    const instead = who(props.instead);
    const decides = text(props.begins_when);
    const decision: Decision = { kind: "acting", role, who: doer, from: ROLE_WORDS[role].from, ...(about ? { for: about } : {}), ...(instead ? { instead } : {}), ...(decides ? { decides: decides.slice(0, 200) } : {}), ...(role === "stand_in" || role === "told" ? {} : { agreed: "not_asked" as const }) };
    return { key, missing, decision: missing.length ? null : decision, said: `${call(doer)} ${ROLE_WORDS[role].does}${role === "executor" ? "" : ` ${at?.name ?? (about && "person" in about ? "you" : of)}`}${instead ? `. If not, ${call(instead)}` : ""}${decides ? `. Begins when ${decides.replace(/^when\s+/i, "")}` : ""}` };
  }
  const words = text(props.words);
  if (piece.typeName !== "Wish" || !words) return null;
  const about = text(props.about) ? named(view, text(props.about)) : null;
  const to = who(props.for);
  return { key, said: `“${words}”`, missing: [], decision: { kind: "wish", words, ...(about && about.sort !== "outside" ? { about: about.sort === "person" || about.sort === "child" ? { person: about.id } : about.sort === "duty" || about.sort === "bill" ? { duty: about.id } : { thing: about.id } } : {}), ...(to ? { to } : {}) } };
}

/* ---------- ways of looking ---------- */
const only = <Kind extends Decision["kind"]>(all: Kept[], kind: Kind) => all.filter((each): each is Extract<Kept, { kind: Kind }> => each.kind === kind);

export const CareMap = defineComponent({
  name: "CareMap", description: "The living picture of who and what is joined to what. `middle` puts one person or thing in the middle.", props: z.object({ middle: name.optional() }),
  component: function CareMapView({ props }) {
    const plan = usePlan();
    const wanted = text(props.middle);
    const found = plan && wanted ? named(plan.view, wanted)?.id : undefined;
    const goTo = plan?.goTo;
    // What was asked about moves to the middle once. After that the person moves it.
    useEffect(() => void (found && goTo?.(found)), [found, goTo]);
    return <><Picture /><Tray /></>;
  },
});

function Listing({ title, empty, decisions, checks, sorts }: { title: string; empty: string; decisions: Kept[]; checks: RegExp; sorts?: PlanNode["sort"][] }) {
  const plan = usePlan();
  if (!plan) return null;
  const next = plan.view.checks.find((each) => each.ask && checks.test(each.key) && !plan.skipped.has(each.key) && (!sorts || sorts.includes(plan.view.nodes.find((one) => one.id === each.node)?.sort ?? "outside")));
  return (
    <section className="plan-list">
      <h2>{title}</h2>
      {!decisions.length && <p className="plan-quiet">{empty}</p>}
      {decisions.map((each) => <DecisionCard key={each.id} decision={each} />)}
      {next?.ask && <Question key={next.key} id={next.key} ask={next.ask} why={next.why} />}
    </section>
  );
}
export const KeepsakeList = defineComponent({ name: "KeepsakeList", description: "Everything that was decided about who receives what, and what nobody is down for.", props: z.object({}), component: function KeepsakesView() { const plan = usePlan(); return plan && <Listing title="Who gets what" empty="Nothing is decided yet." decisions={only(plan.view.decisions, "passing")} checks={/^(gives|rest|held)/} />; } });
export const RoleList = defineComponent({ name: "RoleList", description: "Who acts for whom, and whether they agreed.", props: z.object({}), component: function RolesView() { const plan = usePlan(); return plan && <Listing title="Who acts" empty="Nobody is down to act for anyone yet." decisions={only(plan.view.decisions, "acting").filter((each) => each.role !== "stand_in" && each.role !== "told")} checks={/^(guardian|executor|no|child|decides|paper|instead)/} />; } });
export const WishList = defineComponent({ name: "WishList", description: "What was said in someone's own words.", props: z.object({}), component: function WishesView() { const plan = usePlan(); return plan && <Listing title="Wishes" empty="Nothing is written yet. Say it in the box, in your own words." decisions={only(plan.view.decisions, "wish")} checks={/^wish/} />; } });
export const DutyCover = defineComponent({ name: "DutyCover", description: "Who does what, and who could step in.", props: z.object({}), component: function DutiesView() { return <Rows title="Who could step in" sorts={["duty", "bill"]} checks={/^covers/} />; } });
export const PaperReach = defineComponent({ name: "PaperReach", description: "Which papers and accounts there are, and who can find each.", props: z.object({}), component: function PapersView() { return <Rows title="Papers, and who can find them" sorts={["document_record", "account", "policy", "pension"]} checks={/^told/} />; } });

function Rows({ title, sorts, checks }: { title: string; sorts: PlanNode["sort"][]; checks: RegExp }) {
  const plan = usePlan();
  if (!plan) return null;
  const { nodes, lines } = plan.view;
  const all = nodes.filter((each) => sorts.includes(each.sort));
  const next = plan.view.checks.find((each) => each.ask && checks.test(each.key) && !plan.skipped.has(each.key) && sorts.includes(nodes.find((one) => one.id === each.node)?.sort ?? "outside"));
  return (
    <section className="plan-list">
      <h2>{title}</h2>
      {!all.length && <p className="plan-quiet">Nothing is written down yet. When you add it at home, it shows here by itself.</p>}
      <ul>
        {all.map((each) => {
          const people = [...new Set(lines.filter((line) => line.to === each.id && (line.kind !== "holds" && line.kind !== "keeps")).map((line) => nodes.find((one) => one.id === line.from)?.name ?? ""))].filter(Boolean);
          return (
            <li key={each.id}>
              <button type="button" onClick={() => (plan.goTo(each.id), plan.show("CareMap"))}>
                <Sign node={{ ...each, icon: each.sort }} /><span><b>{each.name}</b><small>{each.lines[0]?.[1]}</small></span>
                <span className="plan-few">{people.length ? people.slice(0, 3).map((one) => <Face key={one} name={one} />) : <em>Nobody</em>}<span className="wt-hidden">{people.join(", ")}</span></span>
              </button>
            </li>
          );
        })}
      </ul>
      {next?.ask && <Question key={next.key} id={next.key} ask={next.ask} why={next.why} />}
    </section>
  );
}

/** A treasured thing with its story, and who it goes to. Only here does anything say who. */
function Keeping({ thing, sort }: { thing: string; sort: PlanNode["sort"] }) {
  const plan = usePlan();
  const node = plan && named(plan.view, thing, (each) => each === sort);
  if (!plan || !node) return null;
  const given = only(plan.view.decisions, "passing").filter((each) => each.things.includes(node.id));
  const check = plan.view.checks.find((each) => each.key === `gives:${node.id}`);
  return <section className="plan-list"><h2 className="plan-kept"><Sign node={{ ...node, icon: node.sort }} />{node.name}</h2>{given.map((each) => <DecisionCard key={each.id} decision={each} />)}{check?.ask && <Question id={check.key} ask={check.ask} why={check.why} />}</section>;
}
export const KeepKeepsake = defineComponent({ name: "KeepKeepsake", description: "One treasured thing and who it goes to.", props: z.object({ thing: name }), component: ({ props }) => <Keeping thing={text(props.thing)} sort="object" /> });
export const KeepRecipe = defineComponent({ name: "KeepRecipe", description: "One family recipe and who it goes to.", props: z.object({ recipe: name }), component: ({ props }) => <Keeping thing={text(props.recipe)} sort="recipe" /> });

export const PersonPicker = defineComponent({
  name: "PersonPicker", description: "Asks who couldn't be there, as faces. It begins nothing by itself.", props: z.object({}),
  component: function PersonPickerView() {
    const plan = usePlan();
    const [who, setWho] = useState<string | null>(null);
    if (!plan) return null;
    if (plan.look) return <><Ahead /><Picture /><Tray /><Looked /></>;
    const people = plan.view.nodes.filter((each) => each.sort === "person");
    return (
      <section className="plan-list">
        <h2>What if one of you couldn&apos;t be there?</h2>
        <p className="plan-quiet">It follows what your family has written down. It isn&apos;t a prediction, and nothing about it is kept unless you say so.</p>
        <div className="plan-faces" role="radiogroup" aria-label="Who">{people.map((each) => <button key={each.id} type="button" role="radio" aria-checked={who === each.id} onClick={() => setWho(each.id)}><Face name={each.name} />{each.id === plan.view.me ? "Me" : each.name}</button>)}</div>
        {who && <Situations person={who} />}
      </section>
    );
  },
});
export const SituationPicker = defineComponent({ name: "SituationPicker", description: "Asks in what way one person couldn't be there. It begins nothing by itself.", props: z.object({ person: name }), component: function SituationPickerView({ props }) { const plan = usePlan(); const found = plan && named(plan.view, text(props.person), (sort) => sort === "person"); return found ? <Situations person={found.id} /> : null; } });

const useMoney = () => {
  const currency = usePlan()?.view.currency ?? "USD";
  return (amount: number) => new Intl.NumberFormat(currency === "INR" ? "en-IN" : "en", { style: "currency", currency, maximumFractionDigits: 0 }).format(amount);
};
function Money() {
  const money = usePlan()?.look?.money;
  const say = useMoney();
  if (!money) return null;
  const most = Math.max(money.incomeNow, money.incomeThen, money.spending, 1);
  const row = (label: string, amount: number, tone: string) => <li data-tone={tone}><span>{label}</span><span className="wt-bar" aria-hidden><span style={{ inlineSize: `${(amount / most) * 100}%` }} /></span><b>{say(amount)}</b></li>;
  return (
    <section className="plan-money" aria-label="Money each month">
      <h3>Money each month</h3>
      <ul>{money.incomeThen !== money.incomeNow && row("Comes in now", money.incomeNow, "now")}{row(money.incomeThen !== money.incomeNow ? "Would come in" : "Comes in", money.incomeThen, "then")}{row("Goes out", money.spending, "out")}</ul>
      <p>{money.why} {money.left >= 0 ? `${say(money.left)} would be left over.` : `${say(-money.left)} short each month${money.months === null ? "." : `. Savings would cover that for ${money.months === 0 ? "less than a month" : money.months === 1 ? "about a month" : `about ${money.months} months`}.`}`}</p>
    </section>
  );
}
export const MoneyBridge = defineComponent({ name: "MoneyBridge", description: "Money each month before and after, while somebody is looking ahead.", props: z.object({}), component: () => <Money /> });

function Compared() {
  const since = usePlan()?.look?.since;
  if (!since || (!since.solved.length && !since.added.length && !since.on)) return null;
  const few = (all: string[]) => (all.length > 3 ? `${all.slice(0, 3).join(", ")} and ${all.length - 3} more` : all.join(", "));
  return (
    <section className="plan-since" role="status" aria-label="Before and after">
      <h3>{since.on ? `Since ${since.on}` : "Before and after"}</h3>
      <ul><li data-tone="good"><b>{since.solved.length}</b> solved{since.solved.length > 0 && <small>{few(since.solved)}</small>}</li><li><b>{since.left.length}</b> still open</li><li data-tone={since.added.length ? "new" : undefined}><b>{since.added.length}</b> new{since.added.length > 0 && <small>{few(since.added)}</small>}</li></ul>
    </section>
  );
}
export const PlanCompare = defineComponent({ name: "PlanCompare", description: "What is solved, left and new since the last look ahead.", props: z.object({}), component: () => <Compared /> });
export const GapCard = defineComponent({
  name: "GapCard", description: "One line that would be left open, while somebody is looking ahead.", props: z.object({ what: name }),
  component: function GapView({ props }) { const item = usePlan()?.look?.items.find((each) => each.what.toLowerCase() === text(props.what).toLowerCase()); return item ? <Gap item={item} /> : null; },
});

/** Above the picture while looking ahead: in what way, and how far. */
function Ahead() {
  const plan = usePlan();
  return plan?.look ? <div className="plan-looked"><Situations person={plan.look.person} /><TimeSlider /><Compared /></div> : null;
}
/** And below it, what it comes to. */
function Looked() {
  const plan = usePlan();
  if (!plan?.look) return null;
  const { look, stage } = plan;
  return (
    <div className="plan-after">
      {look.unsure && <p className="plan-quiet">{look.unsure}</p>}
      {look.loops.map((loop) => <p key={loop.join()} className="plan-quiet">{loop.join(" and ")} rely on each other.</p>)}
      {(stage === "month" || stage === "later") && <Money />}
      <div className="plan-presses"><button type="button" className="wt-button" data-style="quiet" disabled={plan.busy} onClick={plan.keepLook}>Keep this one</button><button type="button" className="plan-later" onClick={plan.stop}>Stop looking ahead</button></div>
      {look.keptOn && <p className="plan-quiet">You kept one like this: {look.keptOn}.</p>}
    </div>
  );
}

/* ---------- one page to take along ---------- */
const PAGE = ["People", "Who acts", "Who gets what", "Papers", "Accounts and cover", "Wishes", "Only me"] as const;
export const PlanSummary = defineComponent({
  name: "PlanSummary", description: "The whole plan on one page that can be printed. The person chooses what goes on it.", props: z.object({}),
  component: function PlanSummaryView() {
    const plan = usePlan();
    const [left, setLeft] = useState<ReadonlySet<string>>(new Set(["Only me"]));
    if (!plan) return null;
    const { view } = plan;
    const decisions = view.decisions.filter((each) => !each.onlyMe || !left.has("Only me"));
    const people = view.nodes.filter((each) => each.sort === "person" || each.sort === "child");
    const line = (each: Kept) => <li key={each.id}>{each.kind === "wish" ? <q>{each.said}</q> : each.said} <small>{each.settled}{each.disputed && ". Doesn't agree with another answer"}{each.kind === "acting" && each.agreed === "yes" && ". They said yes"}</small></li>;
    const facts = (sorts: PlanNode["sort"][]) => view.nodes.filter((each) => sorts.includes(each.sort)).map((each) => <li key={each.id}>{each.name} <small>{each.lines.map(([label, value]) => `${label}: ${value}`).join(". ")}</small></li>);
    const inside: Record<(typeof PAGE)[number], React.ReactNode[]> = {
      People: people.map((each) => <li key={each.id}>{each.name} <small>{each.lines.map(([label, value]) => `${label}: ${value}`).join(". ")}</small></li>),
      "Who acts": only(decisions, "acting").map(line), "Who gets what": only(decisions, "passing").map(line), Papers: facts(["document_record"]), "Accounts and cover": facts(["account", "policy", "pension", "loan"]), Wishes: only(decisions, "wish").map(line), "Only me": [],
    };
    const some = PAGE.filter((each) => inside[each].length > 0 || (each === "Only me" && view.decisions.some((one) => one.onlyMe)));
    const turn = (each: string) => setLeft((now) => { const next = new Set(now); if (!next.delete(each)) next.add(each); return next; });
    return (
      <section className="plan-list">
        <div className="plan-presses plan-choose" role="group" aria-label="What goes on the page">{some.map((each) => <button key={each} type="button" aria-pressed={!left.has(each)} onClick={() => turn(each)}>{left.has(each) ? <EyeOff aria-hidden /> : <Eye aria-hidden />}{each === "Only me" ? "What only I can see" : each}</button>)}</div>
        <article className="plan-page">
          <header><h2>Our plan</h2><p>{new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}</p></header>
          <p className="plan-label">{PLAN_LABEL}</p>
          <div>{some.filter((each) => !left.has(each) && inside[each].length > 0).map((each) => <section key={each}><h3>{each}</h3><ul>{inside[each]}</ul></section>)}</div>
        </article>
        <button type="button" className="wt-button" onClick={() => print()}><Printer aria-hidden />Print it</button>
      </section>
    );
  },
});

const views = [CareMap, PersonPicker, SituationPicker, KeepsakeList, RoleList, WishList, DutyCover, PaperReach, KeepKeepsake, KeepRecipe, MoneyBridge, PlanCompare, GapCard, PlanSummary] as const;
const dotted = [Passing, Acting, Wish] as const;

export const PlanHome = defineComponent({
  name: "PlanHome", description: "The planner. Always and only the root. `lines` is what was understood from what they said; `show` is what they asked to look at.",
  props: z.object({ show: z.array(z.union(views.map((each) => each.ref) as never)).max(2), lines: z.array(z.union(dotted.map((each) => each.ref) as never)).max(12).optional() }),
  component: function PlanHomeView({ props, renderNode }) {
    const plan = usePlan();
    const setHeard = plan?.setHeard;
    const view = plan?.view;
    const pieces = JSON.stringify(piecesOf(props.lines).map((each) => ({ typeName: each.typeName, props: each.props })));
    // Put back to who and what they are only when what was written changes, so one that was pushed away stays away.
    const heard = useMemo(() => (view ? (JSON.parse(pieces) as Piece[]).flatMap((each, index) => understood({ view }, each, `${index} ${JSON.stringify(each)}`) ?? []) : []), [pieces, view]);
    useEffect(() => setHeard?.(heard), [heard, setHeard]);
    if (!plan) return null;
    const until = STAGES.indexOf(plan.stage);
    const open = plan.look?.items.filter((each) => each.state === "open" && STAGES.indexOf(each.stage) <= until).length ?? 0;
    const by = { tomorrow: "Tomorrow", week: "This week", month: "Within a month", later: "In time" }[plan.stage];
    return (
      <div className="plan-home">
        <p className="plan-sentence" role="status">{plan.look ? (open ? `${by}, ${open === 1 ? "one thing" : `${open} things`} would have nobody.` : `${by}, everything written down would have someone.`) : plan.view.sentence}</p>
        {plan.heard.map((each) => <HeardCard key={each.key} heard={each} />)}
        {plan.look && piecesOf(props.show)[0]?.typeName !== "PersonPicker" && <Ahead />}
        {renderNode(props.show)}
        {plan.view.alsoPrivate.map((each) => <p key={each} className="plan-quiet">{each} has something private here.</p>)}
      </div>
    );
  },
});

export const library = createLibrary({
  id: "widtoday-plan",
  root: "PlanHome",
  components: [PlanHome, ...views, ...dotted],
  componentGroups: [
    { name: "The planner", components: ["PlanHome", ...views.map((each) => each.name)], notes: ["- show has one thing, the one that answers what they said. Use CareMap with the person or thing they spoke of when nothing else fits.", "- Nothing here begins a look ahead. Use PersonPicker, and they press."] },
    { name: "What they decided, as dotted lines", components: dotted.map((each) => each.name), notes: ["- One line for each separate decision, and only for what they said. Never add a person, an age or a reason of your own.", "- A question or a request to look at something has no lines.", "- Who keeps something for a child until they are older goes in the same Passing."] },
  ],
});
