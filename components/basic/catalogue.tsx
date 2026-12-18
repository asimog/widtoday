"use client";

import { useContext, useState } from "react";
import { action, defineComponent, reactive, useStateField } from "@openuidev/react-lang";
import {
  Banknote, CalendarHeart, Check, CarFront, ChefHat, Clock, CreditCard, FileText, Flag, Gem, HandHeart, HeartPulse, House, IdCard, KeyRound, Landmark, Mail, NotebookPen, PawPrint, Phone, PiggyBank, Pill, ReceiptText, RefreshCw, Shield, Siren, Sparkles, Sprout, Stethoscope, UmbrellaIcon, Users, Vote, Wrench,
} from "lucide-react";
import { z } from "zod/v4";
import { TONES } from "@/components/tokens";
import { DrawnPicture } from "@/components/art/picture";
import { PLACES } from "@/components/art/doodle/places";
import { Doing } from "@/components/doing";
import { listOf, shown, usePress, useUnchecked } from "@/components/kit";
import { Card, isFile, money, namesIn, Picture, who } from "./card";
import { DayPicker } from "./days";
import { CoverView as Cover } from "./pieces";
import { Face } from "./face";
import { Player } from "./player";

/*
 * The catalogue: small, honest blocks for a family's life. They show and report, and never load, save
 * or decide who may see something. Saved screens store values by position, so never reorder or remove a prop.
 */
const tone = z.enum(TONES).optional();
const text = z.string();
const some = text.optional();
const names = z.array(z.string()).optional();
const amount = z.union([z.number(), z.string()]);
const act = action().optional();
const photo = some.describe("a photo's file id");

/* ---------- core ---------- */
export const Divider = defineComponent({ name: "Divider", description: "A quiet line between two parts.", props: z.object({}), component: () => <hr className="wt-divider" /> });
export const Badge = defineComponent({ name: "Badge", description: "A small word about how something stands, such as Due today.", props: z.object({ text, tone }), component: ({ props }) => <span className="wt-badge" data-tone={props.tone ?? "normal"}>{shown(props.text)}</span> });
export const Empty = defineComponent({
  name: "Empty", description: "What belongs here when nothing does yet, and one way to begin.", props: z.object({ text, action: act, label: some.describe("what the button says"), picture: z.enum(PLACES).optional().describe("a drawn place to show above the words, such as kitchen, shop, garden, park or street (never \"home\" or \"money\"); leave out for a small sprout") }),
  component: function EmptyView({ props }) {
    const { press, busy } = usePress(props.label ?? "Begin", props.action);
    return (
      <div className="wt-empty" data-picture={props.picture ? true : undefined}>
        {props.picture ? <DrawnPicture className="wt-empty-picture" picture={{ style: "storybook", place: props.picture, time: "morning", people: [], layer: "both" }} width={480} /> : <Sprout aria-hidden />}
        <p>{shown(props.text)}</p>
        {props.action && <button type="button" className="wt-button" aria-busy={busy} onClick={() => void press()}>{shown(props.label) || "Begin"}</button>}
      </div>
    );
  },
});
export const Photo = defineComponent({
  name: "Photo", description: "One large picture of the family's own.", props: z.object({ file: text.describe("a photo's file id"), about: some.describe("what it shows"), caption: some }),
  component: ({ props }) => (isFile(props.file) ? <figure className="wt-photo"><Picture file={props.file} alt={shown(props.about)} />{shown(props.caption) && <figcaption>{shown(props.caption)}</figcaption>}</figure> : null),
});
export const Sparkline = defineComponent({
  name: "Sparkline", description: "A tiny line showing which way something is going. Use LineChart when the numbers matter.", props: z.object({ values: z.array(z.number()), label: some }),
  component: ({ props }) => {
    const values = listOf(props.values).map(Number).filter(Number.isFinite);
    if (values.length < 2) return null;
    const [low, high] = [Math.min(...values), Math.max(...values)];
    const points = values.map((each, index) => `${(index / (values.length - 1)) * 100},${28 - ((each - low) / (high - low || 1)) * 24}`).join(" ");
    return <span className="wt-spark">{shown(props.label)}<svg viewBox="0 0 100 32" preserveAspectRatio="none" role="img" aria-label={`From ${values[0]} to ${values.at(-1)}`}><polyline points={points} fill="none" stroke="var(--action)" strokeWidth="2.5" vectorEffect="non-scaling-stroke" /></svg></span>;
  },
});
export const DatePicker = defineComponent({
  name: "DatePicker", description: "Chooses one day. Bind it to a $variable.", props: z.object({ label: text, value: reactive(z.string()) }),
  component: function DatePickerView({ props }) {
    const field = useStateField<string>(shown(props.label), props.value as unknown as string);
    return <DayPicker label={shown(props.label)} day={shown(field.value)} set={field.setValue} />;
  },
});

/* ---------- family ---------- */
export const PersonCard = defineComponent({ name: "PersonCard", description: "Someone, with their face.", props: z.object({ name: text, relation: some, birthday: some, photo, action: act }), component: ({ props }) => <Card kind="person" title={props.name} person={props.name} photo={props.photo} under={props.relation} lines={[["Birthday", props.birthday]]} action={props.action} /> });
export const Relation = defineComponent({
  name: "Relation", description: "How two people, or a person and a thing, are joined.", props: z.object({ from: text, to: text, kind: text.describe("in plain words, such as cares for, married to, parent of") }),
  component: ({ props }) => <p className="wt-relation"><Face name={shown(props.from)} /><b>{shown(props.from)}</b><span>{shown(props.kind)}</span><b>{shown(props.to)}</b><Face name={shown(props.to)} /></p>,
});
const Voice = ({ file, words }: { file: unknown; words?: unknown }) => (isFile(file) ? <div className="wt-voice"><Player file={shown(file)} />{shown(words) && <details><summary>Read it</summary>{shown(words)}</details>}</div> : null);
export const MemoryCard = defineComponent({
  name: "MemoryCard", description: "Something remembered, in the person's own words or voice.", props: z.object({ title: text, text: some, when: some, place: some, photo, voice: some.describe("a recording's file id"), action: act }),
  component: ({ props }) => <Card kind="memory" title={props.title} icon={Sparkles} photo={props.photo} under={[props.when, props.place].map(shown).filter(Boolean).join(" · ")} note={props.text} action={props.action}><Voice file={props.voice} /></Card>,
});
export const RecipeCard = defineComponent({ name: "RecipeCard", description: "A family recipe and where it came from.", props: z.object({ name: text, from: some, story: some, photo, action: act }), component: ({ props }) => <Card kind="recipe" title={props.name} icon={ChefHat} photo={props.photo} under={shown(props.from) && `From ${shown(props.from)}`} note={props.story} action={props.action} doing="Cook it" /> });
export const TraditionCard = defineComponent({ name: "TraditionCard", description: "Something the family does every year or every week.", props: z.object({ name: text, date: some, host: some, bring: names, recipe: some, action: act }), component: ({ props }) => <Card kind="tradition" title={props.name} icon={CalendarHeart} badge={props.date} lines={[["At", props.host], ["Bring", namesIn(props.bring)], ["We always make", props.recipe]]} action={props.action} /> });
export const KeepsakeCard = defineComponent({ name: "KeepsakeCard", description: "A treasured object and its story. It never says who it will go to.", props: z.object({ name: text, story: some, from: some, photo, action: act }), component: ({ props }) => <Card kind="keepsake" title={props.name} icon={Gem} photo={props.photo} under={shown(props.from) && `From ${shown(props.from)}`} note={props.story} action={props.action} /> });
export const VoteCard = defineComponent({
  name: "VoteCard", description: "A question everyone answers. `counts` goes with `options`. Bind `picked` to a $variable and give the action that saves it.",
  props: z.object({ question: text, options: z.array(z.string()).min(2).max(8), counts: z.array(z.number()).optional(), picked: reactive(z.string().optional()), action: act }),
  component: function VoteCardView({ props }) {
    const field = useStateField<string>("picked", props.picked as unknown as string);
    const { press, busy } = usePress("Vote", props.action);
    const counts = listOf(props.counts).map(Number);
    const most = Math.max(...counts, 1);
    return (
      <article className="wt-card" data-kind="vote">
        <header><i aria-hidden><Vote /></i><div><strong>{shown(props.question)}</strong></div></header>
        <div className="wt-options" role="radiogroup" aria-label={shown(props.question)}>
          {listOf(props.options).map(shown).map((each, index) => (
            <button key={each} type="button" role="radio" aria-checked={field.value === each} style={{ backgroundSize: `${((counts[index] ?? 0) / most) * 100}% 100%` }} onClick={() => field.setValue(each)}><span>{each}</span>{counts[index] !== undefined && <b>{counts[index]}</b>}</button>
          ))}
        </div>
        {props.action && <button type="button" className="wt-button" disabled={!field.value} aria-busy={busy} onClick={() => void press()}>Vote</button>}
      </article>
    );
  },
});
export const AudienceBadge = defineComponent({ name: "AudienceBadge", description: "Who can see something, said quietly.", props: z.object({ audience: text.describe("such as Only you, or You and Grandpa") }), component: ({ props }) => <span className="wt-badge" data-kind="audience"><Users aria-hidden />{shown(props.audience)} can see this</span> });
export const ShareCard = defineComponent({ name: "ShareCard", description: "Says who can see something, with a way to change it.", props: z.object({ audience: text, people: names, action: act }), component: ({ props }) => <Card kind="share" title={`${shown(props.audience)} can see this`} icon={Users} action={props.action} doing="Change who"><span className="wt-faces-row">{listOf(props.people).map((each) => <Face key={each} name={shown(each)} />)}</span></Card> });
export const NewFrom = defineComponent({ name: "NewFrom", description: "Who put something here, when it is new.", props: z.object({ name: text }), component: ({ props }) => <p className="wt-from"><Face name={shown(props.name)} />New from {shown(props.name)}</p> });
export const Pending = defineComponent({ name: "Pending", description: "Something waiting for somebody's yes.", props: z.object({ what: text, who: some }), component: ({ props }) => <p className="wt-from"><Clock aria-hidden />{shown(props.what)}. Waiting for {shown(props.who) || "a yes"}.</p> });
export const ApprovalCard = defineComponent({
  name: "ApprovalCard", description: "Somebody asking for a yes: who, what, and whom it affects.", props: z.object({ who: text, what: text, affects: some, yes: act, no: act }),
  component: function ApprovalView({ props }) {
    const [yes, no] = [usePress("Yes", props.yes), usePress("No", props.no)];
    return <Card kind="approval" title={`${shown(props.who)} would like to ${shown(props.what)}`} person={props.who} note={shown(props.affects) && `It affects ${shown(props.affects)}.`}><div className="wt-two-buttons">{props.yes && <button type="button" className="wt-button" aria-busy={yes.busy} onClick={() => void yes.press()}>Yes</button>}{props.no && <button type="button" className="wt-button" data-style="quiet" aria-busy={no.busy} onClick={() => void no.press()}>No</button>}</div></Card>;
  },
});

/* ---------- everyday ---------- */
export const DutyCard = defineComponent({
  name: "DutyCard", description: "One thing someone does for the home: care, a chore, a bill, the school run. `stand_in` is who can cover when `done_by` is away.",
  props: z.object({ what: text, for_whom: some, done_by: some, stand_in: some, how_often: some, next: some, tone, action: act, label: some.describe("what the button says") }),
  component: ({ props }) => (
    <Card kind="duty" title={props.what} icon={HandHeart} tone={props.tone} badge={props.next} under={[shown(props.for_whom) && `For ${shown(props.for_whom)}`, shown(props.how_often)].filter(Boolean).join(" · ")} action={props.action} doing={shown(props.label) || "Change"}>
      <Cover by={shown(props.done_by)} stand_in={shown(props.stand_in)} doing="does this" instead="can step in" />
    </Card>
  ),
});
const Faces = ({ label, people, value, set }: { label: string; people: string[]; value: string; set: (name: string) => void }) => (
  <div className="wt-pick-face" role="radiogroup" aria-label={label}>{people.map((each) => <button key={each} type="button" role="radio" aria-checked={value === each} onClick={() => set(each)}><Face name={each} />{each}</button>)}</div>
);
export const StandIn = defineComponent({
  name: "StandIn", description: "Asks who can step in, as faces to press. Bind `chosen` to a $variable.", props: z.object({ duty: text, people: z.array(z.string()), chosen: reactive(z.string()), action: act }),
  component: function StandInView({ props }) {
    const field = useStateField<string>("chosen", props.chosen as unknown as string);
    const { press, busy } = usePress("Keep", props.action);
    return <Card kind="standin" title={`Who can step in for ${shown(props.duty)}?`} icon={Users}><Faces label="Who can step in" people={listOf(props.people).map(shown)} value={shown(field.value)} set={field.setValue} />{props.action && <button type="button" className="wt-button" disabled={!field.value} aria-busy={busy} onClick={() => void press()}>Keep it</button>}</Card>;
  },
});
export const HandoffCard = defineComponent({ name: "HandoffCard", description: "One handover: who takes whom or what, and when.", props: z.object({ who: text, what: text, when: text, backup: some, action: act }), component: ({ props }) => <Card kind="handoff" title={props.what} icon={CarFront} badge={props.when} action={props.action} doing="Change"><Cover by={shown(props.who)} stand_in={shown(props.backup)} doing="goes" instead="if not" /></Card> });
export const Week = defineComponent({
  name: "Week", description: "Seven days beside each other. `days` and `what` go together, and `who` too when it is a rota. Bind `selected` to a $variable to let someone press a day.",
  props: z.object({ days: z.array(z.string()), what: z.array(z.string()), who: names, selected: reactive(z.string().optional()) }),
  component: function WeekView({ props }) {
    const field = useStateField<string>("selected", props.selected as unknown as string);
    const days = [...new Set(listOf(props.days).map(shown))];
    return (
      <ol className="wt-week">
        {days.map((day) => (
          <li key={day} aria-current={field.value === day ? "true" : undefined}>
            <button type="button" aria-pressed={field.value === day} onClick={() => field.setValue(day)}>{day}</button>
            <ul>{listOf(props.what).map((each, index) => (shown(props.days[index]) === day && shown(each) ? <li key={index}>{shown(props.who?.[index]) && <Face name={shown(props.who?.[index])} />}{shown(each)}</li> : null))}</ul>
          </li>
        ))}
      </ol>
    );
  },
});
export const HomeSystemCard = defineComponent({ name: "HomeSystemCard", description: "Something in the house people need to find or know, such as the fuse box, the water tap or the alarm.", props: z.object({ name: text, where: some, who_knows: names, last_checked: some, photo, action: act }), component: ({ props }) => <Card kind="system" title={props.name} icon={House} photo={props.photo} lines={[["Where", props.where], ["Who knows", who(props.who_knows)], ["Last checked", props.last_checked]]} action={props.action} /> });
export const PaperCard = defineComponent({ name: "PaperCard", description: "Where an important paper is and who knows. Never what it says.", props: z.object({ name: text, type: some, kept_at: some, known_by: names, last_checked: some, expires: some, action: act }), component: ({ props }) => <Card kind="paper" title={props.name} icon={FileText} badge={props.type} lines={[["Kept", props.kept_at], ["Who knows", who(props.known_by)], ["Last checked", props.last_checked], ["Runs out", props.expires]]} action={props.action} /> });
export const WhoKnows = defineComponent({
  name: "WhoKnows", description: "Everyone's faces, with those who know something picked out.", props: z.object({ what: text, people: z.array(z.string()), known_by: names, action: act }),
  component: ({ props }) => {
    const know = new Set(listOf(props.known_by).map(shown));
    return <Card kind="knows" title={props.what} icon={Users} note={know.size === 1 ? `Only ${[...know][0]} knows.` : know.size ? undefined : "Nobody knows yet."} action={props.action} doing="Tell someone"><span className="wt-faces-row">{listOf(props.people).map(shown).map((each) => <span key={each} data-off={!know.has(each)}><Face name={each} />{each}</span>)}</span></Card>;
  },
});
export const KeyCard = defineComponent({ name: "KeyCard", description: "A key or a way in, and who has it. Never a code or a password.", props: z.object({ what: text, who_has: names, where: some, action: act }), component: ({ props }) => <Card kind="key" title={props.what} icon={KeyRound} lines={[["Who has one", who(props.who_has)], ["Spare", props.where]]} action={props.action} /> });
export const ContactCard = defineComponent({
  name: "ContactCard", description: "Someone to call. Pressing it calls them.", props: z.object({ name: text, what_for: some, phone: some, action: act }),
  component: ({ props }) => <Card kind="contact" title={props.name} icon={Phone} under={props.what_for} action={props.action}>{shown(props.phone) && <a className="wt-button" href={`tel:${shown(props.phone).replace(/[^\d+*#]/g, "")}`}><Phone aria-hidden />Call {shown(props.phone)}</a>}</Card>,
});
export const MoneyRow = defineComponent({ name: "MoneyRow", description: "One amount in a list. Write it with @Money.", props: z.object({ name: text, amount, kind: some, by: some }), component: ({ props }) => <p className="wt-money-row">{shown(props.by) && <Face name={shown(props.by)} />}<span><b>{shown(props.name)}</b>{shown(props.kind) && <small>{shown(props.kind)}</small>}</span><strong>{money(props.amount)}</strong></p> });
export const IncomeCard = defineComponent({ name: "IncomeCard", description: "Money that comes in, and through whom.", props: z.object({ name: text, by: text, amount, how_sure: some, action: act }), component: ({ props }) => <Card kind="income" title={props.name} person={props.by} icon={Banknote} amount={money(props.amount)} badge={props.how_sure} tone="good" action={props.action} /> });
export const BillCard = defineComponent({ name: "BillCard", description: "A regular bill, who pays it and who could.", props: z.object({ name: text, amount, next: some, paid_by: some, stand_in: some, tone, action: act }), component: ({ props }) => <Card kind="bill" title={props.name} icon={ReceiptText} amount={money(props.amount)} badge={props.next} tone={props.tone} action={props.action}><Cover by={shown(props.paid_by)} stand_in={shown(props.stand_in)} doing="pays it" instead="could step in" /></Card> });
export const DebtCard = defineComponent({ name: "DebtCard", description: "A loan or something owed.", props: z.object({ name: text, amount, rate: some, each_month: amount.optional(), paid_by: some, action: act }), component: ({ props }) => <Card kind="debt" title={props.name} icon={CreditCard} amount={money(props.amount)} lines={[["Interest", props.rate], ["Each month", money(props.each_month)], ["Paid by", who(props.paid_by)]]} action={props.action} /> });
export const SavingsCard = defineComponent({ name: "SavingsCard", description: "Money put away.", props: z.object({ name: text, amount, who_knows: names, action: act }), component: ({ props }) => <Card kind="savings" title={props.name} icon={PiggyBank} amount={money(props.amount)} lines={[["Who knows", who(props.who_knows)]]} action={props.action} /> });
export const AccountCard = defineComponent({ name: "AccountCard", description: "A bank, cloud or other account: whose it is and who can reach it. Never a password.", props: z.object({ name: text, type: some, holders: names, where: some.describe("where the way in is kept"), who_knows: names, action: act }), component: ({ props }) => <Card kind="account" title={props.name} icon={Landmark} badge={props.type} lines={[["In the name of", who(props.holders)], ["The way in is kept", props.where], ["Who can reach it", who(props.who_knows)]]} action={props.action} /> });
export const SubscriptionCard = defineComponent({ name: "SubscriptionCard", description: "Something paid for again and again.", props: z.object({ name: text, cost: amount.optional(), renews: some, who_uses: names, how_to_stop: some, action: act }), component: ({ props }) => <Card kind="subscription" title={props.name} icon={RefreshCw} amount={money(props.cost)} badge={props.renews} lines={[["Used by", who(props.who_uses)], ["To stop it", props.how_to_stop]]} action={props.action} /> });
export const PolicyCard = defineComponent({ name: "PolicyCard", description: "Insurance or a guarantee.", props: z.object({ name: text, provider: some, renews: some, who_knows: names, where: some, action: act }), component: ({ props }) => <Card kind="policy" title={props.name} icon={Shield} badge={props.renews} lines={[["With", props.provider], ["Papers", props.where], ["Who knows", who(props.who_knows)]]} action={props.action} /> });
export const PensionCard = defineComponent({ name: "PensionCard", description: "A pension or a benefit.", props: z.object({ name: text, provider: some, whose: some, who_knows: names, action: act }), component: ({ props }) => <Card kind="pension" title={props.name} person={props.whose} icon={UmbrellaIcon} lines={[["With", props.provider], ["Who knows", who(props.who_knows)]]} action={props.action} /> });
export const ServiceCard = defineComponent({ name: "ServiceCard", description: "Something that needs looking after: the boiler, the gutters, the car.", props: z.object({ name: text, next: some, who: some, warranty: some, tone, action: act }), component: ({ props }) => <Card kind="service" title={props.name} icon={Wrench} badge={props.next} tone={props.tone} lines={[["Who does it", props.who], ["Under guarantee until", props.warranty]]} action={props.action} /> });
export const PetCard = defineComponent({ name: "PetCard", description: "A pet and its care.", props: z.object({ name: text, care: some, vet: some, stand_in: some, photo, action: act }), component: ({ props }) => <Card kind="pet" title={props.name} icon={PawPrint} photo={props.photo} note={props.care} lines={[["Vet", props.vet], ["Could step in", who(props.stand_in)]]} action={props.action} /> });
export const GoalCard = defineComponent({
  name: "GoalCard", description: "A hope or a goal and how far along it is.", props: z.object({ name: text, steps_done: z.number().optional(), steps: z.number().optional(), saved: z.number().optional(), target: z.number().optional(), photo, action: act }),
  component: ({ props }) => {
    const part = props.target ? (props.saved ?? 0) / props.target : props.steps ? (props.steps_done ?? 0) / props.steps : null;
    return <Card kind="goal" title={props.name} icon={Flag} photo={props.photo} note={props.target ? `${money(props.saved ?? 0)} of ${money(props.target)}` : props.steps ? `${props.steps_done ?? 0} of ${props.steps} steps` : undefined} action={props.action}>{part !== null && <span className="wt-far"><span className="wt-bar" aria-hidden><span style={{ inlineSize: `${Math.min(1, Math.max(0, part)) * 100}%` }} /></span><b>{Math.round(Math.min(1, Math.max(0, part)) * 100)}%</b></span>}</Card>;
  },
});

/* ---------- one thing at a time ---------- */
export const BigText = defineComponent({ name: "BigText", description: "Words large enough to read across a room: a greeting, the time, the next thing.", props: z.object({ text }), component: ({ props }) => <p className="wt-big">{shown(props.text)}</p> });
export const BigChoice = defineComponent({
  name: "BigChoice", description: "One very large button. Use two at most beside each other.", props: z.object({ label: text, action: act, tone }),
  component: function BigChoiceView({ props }) {
    const { press, busy } = usePress(props.label, props.action);
    return <button type="button" className="wt-big-choice" data-tone={props.tone ?? "normal"} aria-busy={busy} onClick={() => void press()}>{shown(props.label)}</button>;
  },
});
export const OneTap = defineComponent({ name: "OneTap", description: "The one thing to do on this screen.", props: z.object({ label: text, action: action() }), component: function OneTapView({ props }) { const { press, busy } = usePress(props.label, props.action); return <button type="button" className="wt-big-choice" data-tone="good" aria-busy={busy} onClick={() => void press()}>{shown(props.label)}</button>; } });
export const FaceRow = defineComponent({
  name: "FaceRow", description: "Large faces. Pressing one opens the messages with them. Each name goes with one id from list_people.", props: z.object({ names: z.array(z.string()), ids: z.array(z.string()) }),
  component: function FaceRowView({ props }) {
    const { talkTo, me } = useContext(Doing);
    const unchecked = useUnchecked();
    return <div className="wt-face-row">{listOf(props.ids).map((id, index) => (shown(id) && shown(id) !== me ? <button key={id} type="button" disabled={unchecked} onClick={() => !unchecked && talkTo(shown(id))}><Face name={shown(props.names?.[index])} />{shown(props.names?.[index])}</button> : null))}</div>;
  },
});
export const VoiceNote = defineComponent({ name: "VoiceNote", description: "A recording to play, with its words if someone wrote them.", props: z.object({ file: text.describe("a recording's file id"), words: some, from: some }), component: ({ props }) => <div className="wt-card" data-kind="voice">{shown(props.from) && <p className="wt-from"><Face name={shown(props.from)} />{shown(props.from)}</p>}<Voice file={props.file} words={props.words} /></div> });
export const MedicineCard = defineComponent({
  name: "MedicineCard", description: "One medicine exactly as it was recorded. Never change or suggest a dose or a time.", props: z.object({ name: text, dose: some, time: some, state: some.describe("such as taken, or not yet"), taken: act, skipped: act }),
  component: function MedicineView({ props }) {
    const [taken, skipped] = [usePress("Taken", props.taken), usePress("Skipped", props.skipped)];
    const done = /^taken/i.test(shown(props.state));
    return <Card kind="medicine" title={props.name} icon={Pill} badge={props.state} tone={done ? "good" : "normal"} note={[props.dose, props.time].map(shown).filter(Boolean).join(", at ")}>{!done && <div className="wt-two-buttons">{props.taken && <button type="button" className="wt-button" aria-busy={taken.busy} onClick={() => void taken.press()}>Taken</button>}{props.skipped && <button type="button" className="wt-button" data-style="quiet" aria-busy={skipped.busy} onClick={() => void skipped.press()}>Skipped</button>}</div>}</Card>;
  },
});
export const AppointmentCard = defineComponent({ name: "AppointmentCard", description: "A visit: when, where, and what to bring and ask.", props: z.object({ what: text, when: text, place: some, who: some.describe("who goes along"), bring: names, questions: names, action: act }), component: ({ props }) => <Card kind="appointment" title={props.what} icon={Stethoscope} badge={props.when} lines={[["Where", props.place], ["Going along", who(props.who)], ["Bring", namesIn(props.bring)]]} action={props.action}>{listOf(props.questions).length > 0 && <ul className="wt-ask-list" aria-label="To ask">{listOf(props.questions).map((each, index) => <li key={index}>{shown(each)}</li>)}</ul>}</Card> });
export const CheckInCard = defineComponent({
  name: "CheckInCard", description: "How are you today, as a few large answers. Bind `answer` to a $variable and give the action that saves it.", props: z.object({ question: text, choices: z.array(z.string()).min(2).max(4), answer: reactive(z.string()), action: act }),
  component: function CheckInView({ props }) {
    const field = useStateField<string>("answer", props.answer as unknown as string);
    const { press, busy } = usePress("Tell them", props.action);
    return <section className="wt-checkin"><p className="wt-big">{shown(props.question)}</p><div role="radiogroup" aria-label={shown(props.question)}>{listOf(props.choices).map(shown).map((each) => <button key={each} type="button" className="wt-big-choice" role="radio" aria-checked={field.value === each} onClick={() => field.setValue(each)}>{each}</button>)}</div>{props.action && field.value && <button type="button" className="wt-button" aria-busy={busy} onClick={() => void press()}>Tell them</button>}</section>;
  },
});
export const EmergencyCard = defineComponent({
  name: "EmergencyCard", description: "The one page to keep: who to call first, the doctor, allergies and medicines. `phones` goes with `contacts`.", props: z.object({ contacts: z.array(z.string()), phones: z.array(z.string()), doctor: some, allergies: some, medicines: names }),
  component: ({ props }) => <Card kind="emergency" title="In an emergency" icon={Siren} tone="bad" lines={[["Doctor", props.doctor], ["Allergies", props.allergies], ["Medicines", namesIn(props.medicines)]]}>{listOf(props.contacts).map((each, index) => <a key={index} className="wt-button" href={`tel:${shown(props.phones?.[index]).replace(/[^\d+*#]/g, "")}`}><Phone aria-hidden />Call {shown(each)}</a>)}</Card>,
});
export const RoutineCard = defineComponent({ name: "RoutineCard", description: "A gentle shape for the day. `times` and `done` go with `steps`.", props: z.object({ name: text, steps: z.array(z.string()), times: names, done: z.array(z.boolean()).optional() }), component: ({ props }) => <Card kind="routine" title={props.name} icon={HeartPulse}><ol className="wt-routine">{listOf(props.steps).map((each, index, all) => <li key={index} data-done={props.done?.[index] === true} aria-current={index === all.findIndex((_, at) => props.done?.[at] !== true) ? "step" : undefined}><i aria-hidden>{props.done?.[index] === true && <Check />}</i><time>{shown(props.times?.[index])}</time>{shown(each)}</li>)}</ol></Card> });
export const PromptCard = defineComponent({ name: "PromptCard", description: "One warm question that helps someone begin telling something.", props: z.object({ prompt: text, examples: names, action: act, label: some }), component: ({ props }) => <Card kind="prompt" title={props.prompt} icon={NotebookPen} note={listOf(props.examples).length ? `Such as ${namesIn(props.examples)}` : undefined} action={props.action} doing={shown(props.label) || "Tell it"} /> });
export const ChapterCard = defineComponent({ name: "ChapterCard", description: "One chapter of a life, in the person's own words.", props: z.object({ title: text, text: some, photo, voice: some.describe("a recording's file id"), when: some, action: act }), component: ({ props }) => <Card kind="chapter" title={props.title} under={props.when} photo={props.photo} note={props.text} action={props.action}><Voice file={props.voice} /></Card> });
export const PhotoStory = defineComponent({
  name: "PhotoStory", description: "Photos one at a time, large, with a line under each.", props: z.object({ photos: z.array(z.string()), captions: names }),
  component: function PhotoStoryView({ props }) {
    const unchecked = useUnchecked();
    const [at, setAt] = useState(0);
    const files = listOf(props.photos).filter(isFile);
    if (!files.length) return null;
    const now = Math.min(at, files.length - 1);
    return <figure className="wt-photo"><Picture file={files[now]} alt={shown(props.captions?.[now])} /><figcaption>{shown(props.captions?.[now])}</figcaption><nav className="wt-turn"><button type="button" className="wt-button" data-style="quiet" disabled={unchecked || !now} onClick={() => !unchecked && setAt(now - 1)}>Back</button><span>{now + 1} of {files.length}</span><button type="button" className="wt-button" disabled={unchecked || now === files.length - 1} onClick={() => !unchecked && setAt(now + 1)}>Next</button></nav></figure>;
  },
});

/* ---------- words and things passed round ---------- */
export const LetterCard = defineComponent({ name: "LetterCard", description: "A letter someone wrote to someone. It is read here, and never sent by itself.", props: z.object({ title: text, from: some, to: some, text: some, voice: some, action: act }), component: ({ props }) => <Card kind="letter" title={props.title} icon={Mail} under={shown(props.to) && `To ${shown(props.to)}`} note={props.text} action={props.action}><Voice file={props.voice} />{shown(props.from) && <p className="wt-signed">{shown(props.from)}</p>}</Card> });
export const SkillCard = defineComponent({ name: "SkillCard", description: "Something someone can do and could teach.", props: z.object({ name: text, who: text, for_whom: some, next: some, action: act }), component: ({ props }) => <Card kind="skill" title={props.name} person={props.who} icon={IdCard} badge={props.next} note={`${shown(props.who)} can teach this${shown(props.for_whom) ? ` to ${shown(props.for_whom)}` : ""}.`} action={props.action} /> });
export const BorrowCard = defineComponent({ name: "BorrowCard", description: "Something lent or borrowed.", props: z.object({ what: text, who_has: text, from: some, back_by: some, tone, action: act }), component: ({ props }) => <Card kind="borrow" title={props.what} person={props.who_has} badge={props.back_by} tone={props.tone} note={`${shown(props.who_has)} has it${shown(props.from) ? `, from ${shown(props.from)}` : ""}.`} action={props.action} doing="It's back" /> });
export const GiftCard = defineComponent({ name: "GiftCard", description: "An idea for a present. Only for a screen the person it is for can't see.", props: z.object({ idea: text, for_whom: text, when: some, cost: amount.optional(), got_by: some, action: act }), component: ({ props }) => <Card kind="gift" title={props.idea} person={props.for_whom} badge={props.when} amount={money(props.cost)} note={shown(props.got_by) ? `${shown(props.got_by)} is getting it.` : `For ${shown(props.for_whom)}. Nobody has it yet.`} action={props.action} doing="I'll get it" /> });

export const catalogueCore = [Divider, Badge, Empty, Photo, Sparkline, DatePicker] as const;
export const catalogueFamily = [PersonCard, Relation, MemoryCard, RecipeCard, TraditionCard, KeepsakeCard, VoteCard, ShareCard, AudienceBadge, NewFrom, ApprovalCard, Pending, LetterCard, SkillCard, BorrowCard, GiftCard] as const;
export const catalogueEveryday = [DutyCard, StandIn, HandoffCard, Week, HomeSystemCard, PaperCard, WhoKnows, KeyCard, ContactCard, MoneyRow, IncomeCard, BillCard, DebtCard, SavingsCard, AccountCard, SubscriptionCard, PolicyCard, PensionCard, ServiceCard, PetCard, GoalCard] as const;
export const catalogueSenior = [BigText, BigChoice, FaceRow, OneTap, VoiceNote, MedicineCard, AppointmentCard, CheckInCard, EmergencyCard, RoutineCard, PromptCard, ChapterCard, PhotoStory] as const;
export const catalogue = [...catalogueCore, ...catalogueFamily, ...catalogueEveryday, ...catalogueSenior] as const;
