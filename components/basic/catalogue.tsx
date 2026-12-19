"use client";

import { useContext, useState } from "react";
import { action, defineComponent, reactive, useStateField } from "@openuidev/react-lang";
import {
  Clock, Users, Vote,
} from "lucide-react";
import { z } from "zod/v4";
import { TONES } from "@/components/tokens";
import { PLACES, type PlaceName } from "@/components/art/doodle/places";
import { Backdrop } from "@/components/art/backdrop";
import { EmojiArt } from "@/components/art/emoji";
import { ART, EMPTY_PLACES, NOTHING_YET } from "@/components/art/surfaces";
import { Doing } from "@/components/doing";
import { listOf, shown, usePress, useUnchecked } from "@/components/kit";
import { Card, isFile, money, Picture } from "./card";
import { DayPicker } from "./days";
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

/* ---------- core ---------- */
export const Divider = defineComponent({ name: "Divider", description: "A quiet line between two parts.", props: z.object({}), component: () => <hr className="wt-divider" /> });
export const Badge = defineComponent({ name: "Badge", description: "A small word about how something stands, such as Due today.", props: z.object({ text, tone }), component: ({ props }) => <span className="wt-badge" data-tone={props.tone ?? "normal"}>{shown(props.text)}</span> });
export const Empty = defineComponent({
  name: "Empty", description: "What belongs here only when nothing does yet, and one way to begin. Put it behind @Count(rows.rows) == 0, so it never shows beside rows that are there.", props: z.object({ text, action: act, label: some.describe("what the button says"), picture: z.string().optional().describe("a place to recognise above the words, such as kitchen, shop, garden, park or street; anything else shows a sprout with a sparkle") }),
  component: function EmptyView({ props }) {
    const { press, busy } = usePress(props.label ?? "Begin", props.action);
    const place = props.picture && (PLACES as readonly string[]).includes(props.picture) ? (props.picture as PlaceName) : null;
    return (
      <div className="wt-empty" data-art={ART.empty} data-picture={place ? true : undefined}>
        <Backdrop kind="aurora" tone={place ? "green" : "warm"} className="wt-empty-aurora" />
        <EmojiArt className="wt-empty-art" emoji={place ? EMPTY_PLACES[place] : NOTHING_YET} />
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
export const Relation = defineComponent({
  name: "Relation", description: "How two people, or a person and a thing, are joined.", props: z.object({ from: text, to: text, kind: text.describe("in plain words, such as cares for, married to, parent of") }),
  component: ({ props }) => <p className="wt-relation"><Face name={shown(props.from)} /><b>{shown(props.from)}</b><span>{shown(props.kind)}</span><b>{shown(props.to)}</b><Face name={shown(props.to)} /></p>,
});
const Voice = ({ file, words }: { file: unknown; words?: unknown }) => (isFile(file) ? <div className="wt-voice"><Player file={shown(file)} />{shown(words) && <details><summary>Read it</summary>{shown(words)}</details>}</div> : null);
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
export const AudienceBadge = defineComponent({ name: "AudienceBadge", description: "Who can see something, said quietly.", props: z.object({ audience: text.describe("such as Only you, or You and Grandad") }), component: ({ props }) => <span className="wt-badge" data-kind="audience"><Users aria-hidden />{shown(props.audience)} can see this</span> });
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
export const Week = defineComponent({
  name: "Week", description: "Seven days beside each other. `days` and `what` go together, and `who` too when it is a rota. Bind `selected` to a $variable to let someone press a day.",
  props: z.object({ days: z.array(z.string()), what: z.array(z.string()), who: names, selected: reactive(z.string().optional()) }),
  component: function WeekView({ props }) {
    const field = useStateField<string>("selected", props.selected as unknown as string);
    const days = [...new Set(listOf(props.days).map(shown))];
    return (
      <ol className="wt-week" data-art={ART.calendar}>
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
export const MoneyRow = defineComponent({ name: "MoneyRow", description: "One amount in a list. Write it with @Money.", props: z.object({ name: text, amount, kind: some, by: some }), component: ({ props }) => <p className="wt-money-row">{shown(props.by) && <Face name={shown(props.by)} />}<span><b>{shown(props.name)}</b>{shown(props.kind) && <small>{shown(props.kind)}</small>}</span><strong>{money(props.amount)}</strong></p> });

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
export const CheckInCard = defineComponent({
  name: "CheckInCard", description: "How are you today, as a few large answers. Bind `answer` to a $variable and give the action that saves it.", props: z.object({ question: text, choices: z.array(z.string()).min(2).max(4), answer: reactive(z.string()), action: act }),
  component: function CheckInView({ props }) {
    const field = useStateField<string>("answer", props.answer as unknown as string);
    const { press, busy } = usePress("Tell them", props.action);
    return <section className="wt-checkin"><p className="wt-big">{shown(props.question)}</p><div role="radiogroup" aria-label={shown(props.question)}>{listOf(props.choices).map(shown).map((each) => <button key={each} type="button" className="wt-big-choice" role="radio" aria-checked={field.value === each} onClick={() => field.setValue(each)}>{each}</button>)}</div>{props.action && field.value && <button type="button" className="wt-button" aria-busy={busy} onClick={() => void press()}>Tell them</button>}</section>;
  },
});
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

export const catalogueCore = [Divider, Badge, Empty, Photo, Sparkline, DatePicker] as const;
export const catalogueFamily = [Relation, VoteCard, AudienceBadge, NewFrom, ApprovalCard, Pending] as const;
export const catalogueEveryday = [StandIn, Week, MoneyRow] as const;
export const catalogueSenior = [BigText, BigChoice, FaceRow, OneTap, VoiceNote, CheckInCard, PhotoStory] as const;
export const catalogue = [...catalogueCore, ...catalogueFamily, ...catalogueEveryday, ...catalogueSenior] as const;
