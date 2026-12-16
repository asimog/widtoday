"use client";

import { Fragment, useId, useRef, useState, type ReactNode } from "react";
import { action, defineComponent, reactive, useIsStreaming, useStateField, useTriggerAction } from "@openuidev/react-lang";
import { z } from "zod/v4";

/*
 * Saved screens store values by position. Never reorder or remove a prop here:
 * add new ones at the end, and give a new required one a default.
 */

const tone = z.enum(["normal", "good", "bad"]);

/** Values can be empty for a moment while a screen loads. */
const shown = (value: unknown) => (value === null || value === undefined ? "" : String(value));
const listOf = <T,>(value: T[] | null | undefined): T[] => (Array.isArray(value) ? value : []);

type ActionPlan = Parameters<ReturnType<typeof useTriggerAction>>[2];

/** Runs an action, and ignores more presses until it has finished. */
function usePress(label: unknown, plan: unknown) {
  const trigger = useTriggerAction();
  const running = useRef(false);
  const [busy, setBusy] = useState(false);
  const press = async () => {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    try {
      await trigger(shown(label), undefined, plan as ActionPlan);
    } finally {
      running.current = false;
      setBusy(false);
    }
  };
  return { press, busy };
}

export const Text = defineComponent({
  name: "Text",
  description: "A short line of words. Use it for one fact, a label or an empty state.",
  props: z.object({ text: z.string(), tone: tone.optional() }),
  component: ({ props }) =>
    shown(props.text) ? (
      <p className="wt-text" data-tone={props.tone ?? "normal"}>
        {shown(props.text)}
      </p>
    ) : null,
});

export const Stat = defineComponent({
  name: "Stat",
  description: "One important number or value with a label, such as how many are left.",
  props: z.object({ label: z.string(), value: z.union([z.string(), z.number()]), tone: tone.optional() }),
  component: ({ props }) => (
    <dl className="wt-stat" data-tone={props.tone ?? "normal"}>
      <dt>{shown(props.label)}</dt>
      <dd>{shown(props.value) || "–"}</dd>
    </dl>
  ),
});

export const Button = defineComponent({
  name: "Button",
  description: 'Does something when pressed. The label says what it does, such as "Add" or "Watered it".',
  props: z.object({
    label: z.string(),
    action: action(),
    style: z.enum(["main", "quiet"]).optional().describe("main is the default; quiet is for less important ones"),
  }),
  component: function ButtonView({ props }) {
    const { press, busy } = usePress(props.label, props.action);
    const streaming = useIsStreaming();
    return (
      <button
        type="button"
        className="wt-button"
        data-style={props.style ?? "main"}
        disabled={streaming}
        aria-busy={busy}
        onClick={() => void press()}
      >
        {shown(props.label)}
      </button>
    );
  },
});

export const TextBox = defineComponent({
  name: "TextBox",
  description: "One thing the person types. Always bind it to a $variable.",
  props: z.object({
    label: z.string(),
    value: reactive(z.string()),
    kind: z.enum(["text", "number", "date"]).optional().describe("what is typed; text is the default"),
  }),
  component: function TextBoxView({ props }) {
    const id = useId();
    const field = useStateField<string>(shown(props.label), props.value as unknown as string);
    const kind = props.kind ?? "text";
    return (
      <div className="wt-field">
        <label htmlFor={id}>{shown(props.label)}</label>
        <input
          id={id}
          type={kind === "date" ? "date" : "text"}
          inputMode={kind === "number" ? "decimal" : undefined}
          autoComplete="off"
          value={shown(field.value)}
          onChange={(event) => field.setValue(event.target.value)}
        />
      </div>
    );
  },
});

export const CheckItem = defineComponent({
  name: "CheckItem",
  description: "One row that can be ticked, such as a grocery or a chore.",
  props: z.object({ label: z.string(), done: z.boolean(), action: action() }),
  component: function CheckItemView({ props }) {
    const { press, busy } = usePress(props.label, props.action);
    return (
      <label className="wt-check">
        <input
          type="checkbox"
          checked={props.done === true}
          aria-busy={busy}
          onChange={() => void press()}
        />
        <span>{shown(props.label)}</span>
      </label>
    );
  },
});

export const Slider = defineComponent({
  name: "Slider",
  description: "Lets the person try different numbers. Bind it to a $variable that the screen uses.",
  props: z.object({
    label: z.string(),
    value: reactive(z.number()),
    min: z.number(),
    max: z.number(),
    step: z.number().optional(),
  }),
  component: function SliderView({ props }) {
    const id = useId();
    const field = useStateField<number>(shown(props.label), props.value as unknown as number);
    const value = Number(field.value ?? props.min ?? 0);
    return (
      <div className="wt-field">
        <div className="wt-slider-top">
          <label htmlFor={id}>{shown(props.label)}</label>
          <output htmlFor={id}>{value.toLocaleString("en")}</output>
        </div>
        <input
          id={id}
          type="range"
          min={props.min ?? 0}
          max={props.max ?? 100}
          step={props.step ?? 1}
          value={value}
          onChange={(event) => field.setValue(Number(event.target.value))}
        />
      </div>
    );
  },
});

export const BarChart = defineComponent({
  name: "BarChart",
  description: "Compares amounts. `labels` and `values` go together, one of each for every bar.",
  props: z.object({ title: z.string(), labels: z.array(z.string()), values: z.array(z.number()) }),
  component: ({ props }) => {
    const values = listOf(props.values).map((value) => Number(value) || 0);
    const most = Math.max(...values.map(Math.abs), 0);
    const labels = listOf(props.labels);
    return (
      <figure className="wt-chart">
        <figcaption>{shown(props.title)}</figcaption>
        {values.length ? (
          <ul>
            {values.map((value, index) => (
              <li key={index}>
                <span>{shown(labels[index])}</span>
                <span className="wt-bar" aria-hidden="true">
                  <span style={{ inlineSize: `${most ? (Math.abs(value) / most) * 100 : 0}%` }} data-below={value < 0} />
                </span>
                <span className="wt-amount">{value.toLocaleString("en")}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="wt-text">Nothing to compare yet.</p>
        )}
      </figure>
    );
  },
});

const inside = [Text, Stat, Button, TextBox, CheckItem, Slider, BarChart] as const;

type Child = { type?: string; componentId?: string; typeName?: string } | null;

/**
 * OpenUI numbers children by position, so adding one at the top would rebuild all the others and
 * lose the cursor. Keying by statement keeps them. Rows of one @Each share an id, so count them.
 */
function keyed(children: unknown, renderNode: (value: unknown) => ReactNode) {
  const seen = new Map<string, number>();
  return [children].flat(3).map((child, index) => {
    const id = (child as Child)?.componentId ?? `at-${index}`;
    const row = seen.get(id) ?? 0;
    seen.set(id, row + 1);
    return <Fragment key={`${id}:${row}`}>{renderNode(child)}</Fragment>;
  });
}

export const Panel = defineComponent({
  name: "Panel",
  description: "The whole module: a title, then everything in it from top to bottom. Always and only the root.",
  props: z.object({ title: z.string(), children: z.array(z.union(inside.map((each) => each.ref) as never)) }),
  component: ({ props, renderNode }) => (
    <section className="wt-panel">
      <h2>{shown(props.title)}</h2>
      {keyed(props.children, renderNode)}
    </section>
  ),
});

export const basicComponents = [Panel, ...inside];
