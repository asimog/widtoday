"use client";

import { action, defineComponent, useIsStreaming } from "@openuidev/react-lang";
import { Banknote, BookOpen, CalendarHeart, CircleAlert, FileText, Gift, HeartPulse, House, Info, KeyRound, PawPrint, Users, type LucideIcon } from "lucide-react";
import { z } from "zod/v4";
import { keyed, shown, usePress } from "@/components/kit";
import { Face } from "./face";
import { money, who } from "./bits";

/*
 * The small pieces a screen is built from. Each has one job, no outer margin and no background of its
 * own. Spacing belongs to whatever holds them. Saved screens store values by position: never reorder
 * or remove a prop here, only add at the end.
 */

const tone = z.enum(["normal", "good", "bad"]);
export const ACCENTS = ["plain", "money", "care", "family", "story", "urgent"] as const;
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
} satisfies Record<string, LucideIcon>;
const ICON_NAMES = Object.keys(ICONS) as [keyof typeof ICONS, ...(keyof typeof ICONS)[]];

/** A title, a quiet line under it, and one sign: an icon, a face, or nothing. */
export const Heading = defineComponent({
  name: "Heading",
  description: "A card's title, an optional quiet line under it, and one sign: a named icon, a person's face, or nothing. Never a paragraph.",
  props: z.object({
    title: z.string().max(120),
    under: z.string().max(160).optional().describe("a quiet line under the title, such as whose it was"),
    icon: z.enum(ICON_NAMES).optional().describe("one of the named icons; leave out for none"),
    person: z.string().optional().describe("a family member's name, to show their face instead of an icon"),
    tone: tone.optional(),
  }),
  component: ({ props }) => {
    const title = shown(props.title).trim();
    if (!title) return null;
    const Icon = props.icon ? ICONS[props.icon] : undefined;
    return (
      <header className="wt-heading" data-tone={props.tone ?? "normal"}>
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
    values: z.array(z.string().max(240)),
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
      accent: z.enum(ACCENTS).optional().describe("what the card is about, for its colour"),
      label: z.string().max(120).optional().describe("what the card opens, for a keyboard and a screen reader"),
    }),
    component: function CardView({ props, renderNode }) {
      const streaming = useIsStreaming();
      const { press, busy } = usePress(shown(props.label) || "Open", props.action);
      const given = [props.children].flat(3).filter(Boolean);
      if (!given.length) return null;
      const opens = Boolean(props.action) && !shown(props.doing);
      return (
        <article className="wt-card wt-piece-card" data-kind="composed" data-tone={props.tone ?? "normal"} data-accent={props.accent ?? "plain"} data-opens={opens || undefined} aria-busy={streaming && !given.length ? true : undefined}>
          {opens && <button type="button" className="wt-card-open" aria-label={shown(props.label) || "Open"} aria-busy={busy} onClick={() => void press()} />}
          <div className="wt-card-in" data-holds>{keyed(props.children, renderNode)}</div>
          {Boolean(props.action) && shown(props.doing) && <button type="button" className="wt-button" data-style="quiet" aria-busy={busy} onClick={() => void press()}>{shown(props.doing)}</button>}
        </article>
      );
    },
  });
}
