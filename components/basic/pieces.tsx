"use client";

import { useEffect, useState } from "react";
import { action, defineComponent } from "@openuidev/react-lang";
import { Banknote, BookOpen, Quote as QuoteMark, CalendarHeart, Car, CircleAlert, FileText, Gift, GraduationCap, HeartPulse, House, Info, KeyRound, PawPrint, Plane, Stethoscope, Users, Utensils, Wrench, type LucideIcon } from "lucide-react";
import { z } from "zod/v4";
import { keyed, shown, useCalm, usePress } from "@/components/kit";
import { motion } from "motion/react";
import { DrawnPicture } from "@/components/art/picture";
import { PLACES, type PlaceName } from "@/components/art/doodle/places";
import { Face } from "./face";
import { money, who } from "./bits";
import { ACCENTS, TONES, type IconName } from "@/components/tokens";

/*
 * The small pieces a screen is built from. Each has one job, no outer margin and no background of its
 * own. Spacing belongs to whatever holds them. Saved screens store values by position: never reorder
 * or remove a prop here, only add at the end.
 */

const tone = z.string().describe("normal, good or bad; anything else is normal");
const toneOf = (given: string | undefined) => ((TONES as readonly string[]).includes(given ?? "") ? given : "normal") as (typeof TONES)[number];
const accentOf = (given: string | undefined) => ((ACCENTS as readonly string[]).includes(given ?? "") ? given : "plain");
export { ACCENTS };
const ICONS = {
  home: House,
  money: Banknote,
  care: HeartPulse,
  family: Users,
  paper: FileText,
  key: KeyRound,
  pet: PawPrint,
  gift: Gift,
  story: BookOpen,
  date: CalendarHeart,
  warning: CircleAlert,
  info: Info,
  school: GraduationCap,
  food: Utensils,
  car: Car,
  health: Stethoscope,
  repairs: Wrench,
  travel: Plane,
} satisfies Record<IconName, LucideIcon>;

/** A title, a quiet line under it, and one sign: an icon, a face, or nothing. */
export const Heading = defineComponent({
  name: "Heading",
  description: "A card's title, an optional quiet line under it, and one sign: a named icon, a person's face, or nothing. Never a paragraph.",
  props: z.object({
    title: z.string().max(120),
    under: z.string().max(160).optional().describe("a quiet line under the title, such as whose it was"),
    icon: z.string().optional().describe("one of the named icons (home, money, food, care, family, etc.); anything else shows nothing"),
    person: z.string().optional().describe("a family member's name, to show their face instead of an icon"),
    tone: tone.optional(),
  }),
  component: ({ props }) => {
    const title = shown(props.title).trim();
    if (!title) return null;
    const Icon = props.icon ? ICONS[props.icon as IconName] : undefined;
    return (
      <header className="wt-heading" data-tone={toneOf(props.tone)}>
        {shown(props.person) ? <Face name={shown(props.person)} /> : Icon ? <i aria-hidden><Icon /></i> : null}
        <div>
          <strong>{title}</strong>
          {shown(props.under) && <small>{shown(props.under)}</small>}
        </div>
      </header>
    );
  },
});

/** Labels with values. A value can be people, shown as their faces. */
export const Facts = defineComponent({
  name: "Facts",
  description: "Labels with their values, such as Paid by: Sam. `labels` and `values` go together. `people` goes with them too, for a value that is people; give the names for that row and it is shown as faces.",
  props: z.object({
    labels: z.array(z.string().max(80)),
    values: z.array(z.union([z.string().max(240), z.number()])),
    people: z.array(z.array(z.string())).optional().describe("the names for a row whose value is people"),
    tone: tone.optional(),
  }),
  component: ({ props }) => {
    const labels = Array.isArray(props.labels) ? props.labels : [];
    const values = Array.isArray(props.values) ? props.values : [];
    const rows = labels
      .map((label, index) => ({ label: shown(label), value: shown(values[index]), people: Array.isArray(props.people?.[index]) ? props.people![index]!.map(shown).filter(Boolean) : [] }))
      .filter(({ label, value, people }) => label && (value || people.length));
    if (!rows.length) return null;
    return (
      <dl className="wt-facts-list" data-tone={props.tone ?? "normal"}>
        {rows.map(({ label, value, people }, index) => (
          <div key={`${label}:${index}`} data-people={people.length > 0 || undefined}>
            <dt>{label}</dt>
            <dd>{people.length ? who(people) : value}</dd>
          </div>
        ))}
      </dl>
    );
  },
});

/** Who does something, and who could step in. An empty place is easy to see. */
export function CoverView({ by, stand_in, doing, instead }: { by: unknown; stand_in: unknown; doing?: unknown; instead?: unknown }) {
  const first = shown(by);
  const second = shown(stand_in);
  if (!first && !second) return null;
  const place = (name: string, what: string) => (
    <span data-nobody={!name}>{name ? <Face name={name} /> : <i aria-hidden>?</i>}<span><b>{name || "Nobody"}</b><small>{what}</small></span></span>
  );
  return (
    <div className="wt-pair wt-cover-pair">
      {place(first, shown(doing) || "does this")}
      <span aria-hidden>→</span>
      {place(second, shown(instead) || "can step in")}
    </div>
  );
}

export const Cover = defineComponent({
  name: "Cover",
  description: "Who does something and who could step in when they can't. Leave one out, or both, and the empty place still says Nobody.",
  props: z.object({
    by: z.string().optional().describe("who does it"),
    stand_in: z.string().optional().describe("who could step in"),
    doing: z.string().max(60).optional().describe('what the first person does, such as "pays it"; default "does this"'),
    instead: z.string().max(60).optional().describe('what the second could do, such as "could step in"; default "can step in"'),
    tone: tone.optional(),
  }),
  component: ({ props }) => <div className="wt-cover-tone" data-tone={props.tone ?? "normal"}><CoverView by={props.by} stand_in={props.stand_in} doing={props.doing} instead={props.instead} /></div>,
});

/** An amount that stands out. */
export const Amount = defineComponent({
  name: "Amount",
  description: "One amount that should stand out, with a quiet label under it. Write money with @Money.",
  props: z.object({
    value: z.union([z.string(), z.number()]),
    label: z.string().max(80).optional(),
    tone: tone.optional(),
    size: z.enum(["normal", "large"]).optional(),
  }),
  component: ({ props }) => {
    const value = money(props.value).trim();
    if (!value) return null;
    return (
      <p className="wt-amount-piece" data-tone={props.tone ?? "normal"} data-size={props.size ?? "normal"}>
        <b>{value}</b>
        {shown(props.label) && <small>{shown(props.label)}</small>}
      </p>
    );
  },
});

/** One card that holds pieces, Rows and Stacks. No Card may sit inside another. */
export function cardOf(leaves: readonly { ref: unknown }[], holders: readonly { ref: unknown }[]) {
  const any = (each: readonly { ref: unknown }[]) => z.union(each.map((one) => one.ref) as never) as z.ZodType;
  return defineComponent({
    name: "Card",
    description: "One card holding pieces, Rows and Stacks. Add an action to make the whole card open something; any button inside still works by itself. With `doing`, a button at the bottom does it instead. Never put a Card inside another Card.",
    props: z.object({
      children: z.array(any([...leaves, ...holders])),
      action: action().optional(),
      doing: z.string().max(60).optional().describe("a button at the bottom instead of the whole card opening"),
      tone: tone.optional(),
      accent: z.string().optional().describe("what the card is about, for its colour: plain, money, care, family, story, urgent or food"),
      label: z.string().max(120).optional().describe("what the card opens, for a keyboard and a screen reader"),
      picture: z.string().optional().describe("a drawn place the card leads with, such as kitchen or garden; leave out for none"),
      compact: z.union([z.boolean(), z.enum(["true", "false"])]).optional().describe("true for a smaller card, for long lists of them"),
    }),
    component: function CardView({ props, renderNode }) {
      const { press, busy } = usePress(shown(props.label) || "Open", props.action);
      const calm = useCalm();
      const given = [props.children].flat(3).filter(Boolean);
      if (!given.length) return null;
      const opens = Boolean(props.action) && !shown(props.doing);
      const place = props.picture && (PLACES as readonly string[]).includes(props.picture) ? (props.picture as PlaceName) : null;
      const compact = props.compact === true || props.compact === "true";
      return (
        <motion.article
          className="wt-card wt-piece-card" data-kind="composed" data-tone={toneOf(props.tone)} data-accent={accentOf(props.accent)} data-opens={opens || undefined} data-compact={compact || undefined}
          // Arrives gently, unless the person asked for less movement.
          initial={calm ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.22, ease: "easeOut" }}
        >
          {place && <DrawnPicture className="wt-card-picture" picture={{ style: "storybook", place, time: "day", people: [], layer: "both" }} width={600} />}
          {opens && <button type="button" className="wt-card-open" aria-label={shown(props.label) || "Open"} aria-busy={busy} onClick={() => void press()} />}
          <div className="wt-card-in" data-holds>{keyed(props.children, renderNode)}</div>
          {Boolean(props.action) && shown(props.doing) && <button type="button" className="wt-button" data-style="quiet" aria-busy={busy} onClick={() => void press()}>{shown(props.doing)}</button>}
        </motion.article>
      );
    },
  });
}

const REAL_DAY = /^\d{4}-\d\d-\d\d$/;
/** How far a day is from today, in the person's own words: today, tomorrow, in 3 days, 2 days ago. */
export function sayWhen(day: string, today: Date) {
  const noon = (date: Date) => Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
  const [year, month, date] = day.split("-").map(Number);
  const away = Math.round((Date.UTC(year!, month! - 1, date!) - noon(today)) / 86_400_000);
  if (away === 0) return "Today";
  if (away === 1) return "Tomorrow";
  if (away === -1) return "Yesterday";
  return away > 0 ? `In ${away} days` : `${-away} days ago`;
}

/** A row's day as how soon it is. Worked out on the person's own device, where it is their day. */
export const Soon = defineComponent({
  name: "Soon",
  description: "How soon a day is, such as In 3 days or Tomorrow. Give it a row's `date`; it shows nothing without one.",
  props: z.object({
    date: z.string().describe("a row's date, as YYYY-MM-DD"),
    label: z.string().max(60).optional().describe("what happens then, such as Due"),
    tone: tone.optional(),
  }),
  component: function SoonView({ props }) {
    const day = shown(props.date);
    const [today, setToday] = useState<Date | null>(null);
    useEffect(() => setToday(new Date()), []);
    if (!REAL_DAY.test(day) || !today) return null;
    return (
      <p className="wt-soon" data-tone={props.tone ?? "normal"}>
        {shown(props.label) && <small>{shown(props.label)}</small>}
        <b>{sayWhen(day, today)}</b>
      </p>
    );
  },
});

/** Someone's own words, as they said them. */
export const Quote = defineComponent({
  name: "Quote",
  description: "A short note in someone's own words, with their face. Use a row's words, never words of your own.",
  props: z.object({
    text: z.string().max(400),
    person: z.string().optional().describe("whose words they are"),
  }),
  component: ({ props }) =>
    shown(props.text).trim() ? (
      <figure className="wt-quote">
        <blockquote><QuoteMark aria-hidden />{shown(props.text)}</blockquote>
        {shown(props.person) && <figcaption><Face name={shown(props.person)} />{shown(props.person)}</figcaption>}
      </figure>
    ) : null,
});

/** A few short lines inside a card, such as what to bring. */
export const Lines = defineComponent({
  name: "Lines",
  description: "A short list of lines inside a card, such as what to bring or the steps of a how-to, without ticks. Use CheckItem when they are ticked.",
  props: z.object({
    lines: z.array(z.string().max(160)).max(12),
    numbered: z.boolean().optional().describe("true numbers them, for an order"),
  }),
  component: ({ props }) => {
    const lines = (Array.isArray(props.lines) ? props.lines : []).map(shown).filter(Boolean);
    if (!lines.length) return null;
    const List = props.numbered === true ? "ol" : "ul";
    return <List className="wt-lines">{lines.map((line, index) => <li key={index}>{line}</li>)}</List>;
  },
});
