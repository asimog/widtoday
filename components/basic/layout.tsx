"use client";

import { createContext, useContext, useEffect, useId, useRef, useState } from "react";
import { action, defineComponent, reactive, useStateField } from "@openuidev/react-lang";
import { Check, CircleAlert, CircleCheck, Info, Pause, Play, RotateCcw, Star } from "lucide-react";
import { z } from "zod/v4";
import { TONES } from "@/components/tokens";
import { ART } from "@/components/art/surfaces";
import { keyed, listOf, piecesOf, shown, usePress, useUnchecked } from "@/components/kit";
import { DirectionAwareTabs } from "@/vendor/cult-ui/direction-aware-tabs";
import { Face } from "./face";
import { cardOf } from "./pieces";

/*
 * Parts that arrange other parts, and a few more things to look at and press. Saved screens store
 * values by position: never reorder or remove a prop here.
 */
const tone = z.enum(TONES);
const words = (most: number) => z.string().max(most);

export const Callout = defineComponent({
  name: "Callout",
  description: "One thing the person shouldn't miss, such as a bill due tomorrow. At most one on a screen.",
  props: z.object({ text: z.string(), tone: tone.optional(), title: words(60).optional() }),
  component: ({ props }) =>
    shown(props.text) ? (
      <aside className="wt-callout" data-tone={props.tone ?? "normal"}>
        {props.tone === "bad" ? <CircleAlert aria-hidden /> : props.tone === "good" ? <CircleCheck aria-hidden /> : <Info aria-hidden />}
        <div>{shown(props.title) && <strong>{shown(props.title)}</strong>}<p>{shown(props.text)}</p></div>
      </aside>
    ) : null,
});

export const PhotoCard = defineComponent({
  name: "PhotoCard",
  description: "One thing with a large photo, a title and a line under it. `file` is a photo's id. Use Item when there is no photo.",
  props: z.object({ title: z.string(), file: z.string().optional(), detail: z.string().optional(), action: action().optional() }),
  component: function PhotoCardView({ props }) {
    const { press, busy } = usePress(props.title, props.action);
    const inside = (
      <>
        {/* eslint-disable-next-line @next/next/no-img-element -- It comes through our own permission check, so no optimiser may keep a copy. */}
        {shown(props.file) && <img src={`/api/files/${shown(props.file)}`} alt="" loading="lazy" />}
        <strong>{shown(props.title)}</strong>
        {shown(props.detail) && <span>{shown(props.detail)}</span>}
      </>
    );
    return props.action ? <button type="button" className="wt-photo-card" aria-busy={busy} onClick={() => void press()}>{inside}</button> : <article className="wt-photo-card">{inside}</article>;
  },
});

export const People = defineComponent({
  name: "People",
  description: "Family members as a row of drawn faces with their names, such as who is coming. Use FamilyFaces when pressing one should open messages.",
  props: z.object({ names: z.array(z.string()), label: z.string().optional() }),
  component: ({ props }) => {
    const names = listOf(props.names).map(shown).filter(Boolean);
    return names.length ? (
      <figure className="wt-people">
        {shown(props.label) && <figcaption>{shown(props.label)}</figcaption>}
        <ul>{names.map((name, index) => <li key={index}><Face name={name} />{name}</li>)}</ul>
      </figure>
    ) : null;
  },
});

export const Switch = defineComponent({
  name: "Switch",
  description: "Turns one thing on this screen on or off, such as showing what is already bought. Bind it to a $variable that is true or false.",
  props: z.object({ label: z.string(), value: reactive(z.boolean()) }),
  component: function SwitchView({ props }) {
    const field = useStateField<boolean>(shown(props.label), props.value as unknown as boolean);
    return (
      <button type="button" className="wt-switch" role="switch" aria-checked={field.value === true} onClick={() => field.setValue(field.value !== true)}>
        <span>{shown(props.label)}</span><i aria-hidden />
      </button>
    );
  },
});

export const Rating = defineComponent({
  name: "Rating",
  description: "Stars to press, from 1 to 5, such as how good a recipe was. Bind it to a $variable that is a number; 0 is none yet.",
  props: z.object({ label: z.string(), value: reactive(z.number()) }),
  component: function RatingView({ props }) {
    const field = useStateField<number>(shown(props.label), props.value as unknown as number);
    const now = Number(field.value) || 0;
    return (
      <div className="wt-rating" role="radiogroup" aria-label={shown(props.label)}>
        <span>{shown(props.label)}</span>
        {[1, 2, 3, 4, 5].map((each) => (
          <button key={each} type="button" role="radio" aria-checked={now === each} aria-label={`${each} of 5`} data-on={each <= now} onClick={() => field.setValue(each)}><Star aria-hidden /></button>
        ))}
      </div>
    );
  },
});

export const Steps = defineComponent({
  name: "Steps",
  description:
    "Steps in order, with the next one picked out, such as a project, a recipe or a how-to. `done` has true or false for each. To tick one, bind `step` to a $variable, which then holds its place from 0, and give the action that saves it.",
  props: z.object({ names: z.array(z.string()), done: z.array(z.boolean()).optional(), step: reactive(z.number().optional()), action: action().optional() }),
  component: function StepsView({ props }) {
    const unchecked = useUnchecked();
    const field = useStateField<number>("step", props.step as unknown as number);
    const { press, busy } = usePress("step", props.action);
    const waiting = useRef(false);
    const names = listOf(props.names).map(shown);
    const done = Array.isArray(props.done) ? props.done : [];
    const next = names.findIndex((_, index) => done[index] !== true);
    // The place has to reach the screen before the save that uses it runs.
    useEffect(() => {
      if (!waiting.current) return;
      waiting.current = false;
      void press();
    });
    const tick = (at: number) => {
      if (unchecked) return;
      waiting.current = true;
      if (field.value === at) {
        waiting.current = false;
        void press();
      } else field.setValue(at);
    };
    return names.length ? (
      <ol className="wt-steps" aria-busy={busy}>
        {names.map((name, index) => (
          <li key={index} data-done={done[index] === true} aria-current={index === next && done.length > 0 ? "step" : undefined}>
            {props.action ? <button type="button" disabled={unchecked} aria-pressed={done[index] === true} aria-label={`${name}, ${done[index] === true ? "done" : "not done"}`} onClick={() => tick(index)}>{done[index] === true ? <Check aria-hidden /> : index + 1}</button> : <i aria-hidden>{done[index] === true ? <Check /> : index + 1}</i>}
            <span>{name}</span>
          </li>
        ))}
      </ol>
    ) : null;
  },
});

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

export const Countdown = defineComponent({
  name: "Countdown",
  description: "A timer that counts down while the screen is open, such as for cooking, brushing teeth or a turn in a game night. Not a reminder: it stops when the screen is closed.",
  props: z.object({ label: z.string(), minutes: z.number().min(0.1).max(600) }),
  component: function CountdownView({ props }) {
    const whole = Math.max(1, Math.round((Number(props.minutes) || 1) * 60));
    const [end, setEnd] = useState<number | null>(null);
    const [left, setLeft] = useState(whole);
    // A change to how long it is starts it again from the new time.
    const [was, setWas] = useState(whole);
    if (was !== whole) {
      setWas(whole);
      setEnd(null);
      setLeft(whole);
    }
    const running = end !== null;
    useEffect(() => {
      if (end === null) return;
      const timer = setInterval(() => {
        const now = Math.max(0, Math.ceil((end - Date.now()) / 1000));
        setLeft(now);
        if (!now) setEnd(null);
      }, 250);
      return () => clearInterval(timer);
    }, [end]);
    return (
      <div className="wt-countdown" data-art={ART.countdown} data-finished={!left}>
        <span>{shown(props.label)}</span>
        <strong role="timer" aria-live={left ? "off" : "assertive"}>{left ? clock(left) : "Time's up"}</strong>
        <button type="button" aria-label={running ? "Pause" : "Start"} disabled={!left} onClick={() => setEnd(running ? null : Date.now() + left * 1000)}>{running ? <Pause aria-hidden /> : <Play aria-hidden />}</button>
        <button type="button" aria-label="Start again" onClick={() => (setEnd(null), setLeft(whole))}><RotateCcw aria-hidden /></button>
      </div>
    );
  },
});

const COLOURS = ["#2f3cf0", "#1d8a3c", "#d9487d", "#f2a93b", "#6d4df2", "#1699b8", "#b35a00", "#55547a"];

export const PartsChart = defineComponent({
  name: "PartsChart",
  description: "How a whole splits into up to eight parts, as a ring, such as where money goes. Use BarChart to compare amounts that don't add up to a whole.",
  props: z.object({ title: z.string(), labels: z.array(z.string()), values: z.array(z.number()), middle: words(24).optional().describe("a short total to show in the middle") }),
  component: ({ props }) => {
    const given = Array.isArray(props.labels) ? props.labels : [];
    const all = listOf(props.values).map((each) => Math.max(0, Number(each) || 0));
    const values = all.length > 8 ? [...all.slice(0, 7), all.slice(7).reduce((sum, each) => sum + each, 0)] : all;
    const total = values.reduce((sum, each) => sum + each, 0);
    if (!total) return <p className="wt-text">Nothing to show yet.</p>;
    const starts = values.map((_, index) => values.slice(0, index).reduce((sum, each) => sum + each, 0) / total);
    // A part with no label still has a name, for the eye and for a screen reader.
    const labels = values.map((_, index) => shown(given[index]).trim() || `Part ${index + 1}`);
    return (
      <figure className="wt-parts">
        <figcaption>{shown(props.title)}</figcaption>
        <svg viewBox="0 0 120 120" role="img" aria-label={values.map((value, index) => `${labels[index]} ${Math.round((value / total) * 100)}%`).join(", ")}>
          {values.map((value, index) => <circle key={index} cx="60" cy="60" r="46" fill="none" stroke={COLOURS[index]} strokeWidth="18" pathLength={1} strokeDasharray={`${Math.max(0, value / total - 0.006)} 1`} strokeDashoffset={-starts[index]!} transform="rotate(-90 60 60)" />)}
          {shown(props.middle) && <text x="60" y="65" textAnchor="middle">{shown(props.middle)}</text>}
        </svg>
        <ul>{values.map((value, index) => <li key={index}><i style={{ background: COLOURS[index] }} aria-hidden /><span>{all.length > 8 && index === 7 ? "The rest" : labels[index]}</span><b>{Math.round((value / total) * 100)}%</b></li>)}</ul>
      </figure>
    );
  },
});

export const moreParts = [Callout, PhotoCard, People, Switch, Rating, Steps, Countdown, PartsChart] as const;

/** Sections inside a tab are a step down, so their headings are too. */
const Depth = createContext(3);

/**
 * The parts that hold others. What each may hold is decided once: a Card holds pieces, Rows and
 * Stacks; a Row or Stack holds pieces and Cards; a Section adds itself and Tabs. A Card may never sit
 * inside another Card; the server checks that as well, because the shape alone can't count depth.
 */
export function arranging<Leaf extends { ref: unknown }>(leaves: readonly Leaf[]) {
  const any = (each: readonly { ref: unknown }[]) => z.union(each.map((one) => one.ref) as never) as z.ZodType;
  const built: { Card?: ReturnType<typeof cardOf> } = {};
  // A Row or Stack may hold a Card, and a Card may hold a Row or Stack. The lazy one breaks the loop
  // while the library is built; the server refuses a Card that ends up inside another.
  const aCard = { ref: z.lazy(() => built.Card!.ref as z.ZodType) };
  const Row = defineComponent({
    name: "Row",
    description: "Puts two to four small things side by side, such as Stats, Buttons or Cards. They go under each other when there isn't room.",
    props: z.object({ children: z.array(any([...leaves, aCard])).max(4) }),
    component: ({ props, renderNode }) => <div className="wt-row">{keyed(props.children, renderNode)}</div>,
  });
  const Stack = defineComponent({
    name: "Stack",
    description: "Things under each other that belong together, with little space between them.",
    props: z.object({ children: z.array(any([...leaves, aCard])) }),
    component: ({ props, renderNode }) => <div className="wt-stack">{keyed(props.children, renderNode)}</div>,
  });
  const Card = cardOf(leaves, [Row, Stack]);
  built.Card = Card;
  const Tiles = defineComponent({
    name: "Tiles",
    description: "A grid of two to eight Cards or Stats, the first one wide where there is room: a dashboard of what matters at a glance.",
    props: z.object({ children: z.array(any([...leaves, Card])).min(2).max(8) }),
    component: ({ props, renderNode }) => <div className="wt-tiles">{keyed(props.children, renderNode)}</div>,
  });
  const inSection = [...leaves, Card, Stack, Row, Tiles];
  const Section = defineComponent({
    name: "Section",
    description: "A titled part of a longer screen. `folded` true starts it closed, for what is only sometimes needed. Leave sections out of a short screen.",
    props: z.object({ title: words(60), children: z.array(any(inSection)), folded: z.boolean().optional() }),
    component: function SectionView({ props, renderNode }) {
      const depth = useContext(Depth);
      const id = useId();
      const Heading = `h${depth}` as "h3" | "h4";
      const title = <Heading id={id}>{shown(props.title)}</Heading>;
      const inside = <div className="wt-section-in">{keyed(props.children, renderNode)}</div>;
      return props.folded === true ? <details className="wt-section"><summary>{title}</summary>{inside}</details> : <section className="wt-section" aria-labelledby={id}>{title}{inside}</section>;
    },
  });
  const Tab = defineComponent({
    name: "Tab",
    description: "One tab of Tabs: a short name and what it shows.",
    props: z.object({ name: words(24), children: z.array(any([...inSection, Section])) }),
    component: () => null,
  });
  const Tabs = defineComponent({
    name: "Tabs",
    description: "Two to five views of one subject, one shown at a time, such as each person's chores. Use Section when all of it should be seen at once.",
    props: z.object({ tabs: z.array(Tab.ref).min(2).max(5) }),
    component: ({ props, renderNode }) => {
      const tabs = piecesOf(props.tabs, "Tab").map((tab) => ({ label: shown(tab.props.name), content: <Depth value={4}><div className="wt-section-in">{keyed(tab.props.children, renderNode)}</div></Depth> }));
      return tabs.length ? <DirectionAwareTabs className="wt-tabs" tabs={tabs} /> : null;
    },
  });
  return { Row, Stack, Card, Section, Tab, Tabs, Tiles };
}
