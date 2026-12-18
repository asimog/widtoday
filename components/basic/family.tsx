"use client";

import { lazy, Suspense, useId, useState } from "react";
import { action, defineComponent, reactive, useStateField } from "@openuidev/react-lang";
import { z } from "zod/v4";
import { listOf, shown, usePress, useUnchecked } from "@/components/kit";
import { Player } from "./player";

/*
 * Everyday and family components. They stay flat and calm: no pixels, no 3D. Saved screens store
 * values by position, so never reorder or remove a prop here. Heavy parts load only when shown.
 */
const Line = lazy(() => import("./line"));
const Photos = lazy(() => import("./photos"));
const Stories = lazy(() => import("./stories"));
const waiting = <p className="wt-text">Loading…</p>;
const words = z.array(z.string());

export const Choice = defineComponent({
  name: "Choice",
  description: "Picks one of a few answers, such as who or how often. Bind it to a $variable. `values` holds what each name stands for, such as ids; leave it out when the names are enough.",
  props: z.object({ label: z.string(), value: reactive(z.string()), names: words, values: words.optional() }),
  component: function ChoiceView({ props }) {
    const id = useId();
    const field = useStateField<string>(shown(props.label), props.value as unknown as string);
    const names = listOf(props.names).map(shown);
    const values = props.values ? listOf(props.values).map(shown) : names;
    if (names.length > 5) {
      return (
        <div className="wt-field">
          <label htmlFor={id}>{shown(props.label)}</label>
          <select id={id} value={shown(field.value)} onChange={(event) => field.setValue(event.target.value)}>
            <option value="">Choose</option>
            {names.map((name, index) => (
              <option key={`${values[index]}:${index}`} value={values[index] ?? name}>{name}</option>
            ))}
          </select>
        </div>
      );
    }
    return (
      <fieldset className="wt-choice">
        <legend>{shown(props.label)}</legend>
        {names.map((name, index) => (
          <label key={`${values[index]}:${index}`}>
            <input type="radio" name={id} checked={shown(field.value) === (values[index] ?? name)} onChange={() => field.setValue(values[index] ?? name)} />
            <span>{name}</span>
          </label>
        ))}
      </fieldset>
    );
  },
});

export const Table = defineComponent({
  name: "Table",
  description: "Rows and columns to compare. Each heading goes with one list in `columns`, such as rows.name.",
  props: z.object({ headings: words, columns: z.array(z.array(z.union([z.string(), z.number()]))) }),
  component: ({ props }) => {
    const columns = listOf(props.columns).map((column) => listOf(column));
    const rows = Math.max(0, ...columns.map((column) => column.length));
    if (!rows) return <p className="wt-text">Nothing here yet.</p>;
    return (
      <div className="wt-table" tabIndex={0} role="region" aria-label={listOf(props.headings).map(shown).join(", ")}>
        <table>
          <thead><tr>{listOf(props.headings).map((heading, index) => <th key={index} scope="col">{shown(heading)}</th>)}</tr></thead>
          <tbody>
            {Array.from({ length: rows }, (_, row) => (
              <tr key={row}>
                {columns.map((column, index) => (
                  <td key={index} data-number={typeof column[row] === "number"}>{typeof column[row] === "number" ? column[row].toLocaleString("en") : shown(column[row])}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  },
});

export const LineChart = defineComponent({
  name: "LineChart",
  description: "How one number changes over time. `labels` and `values` go together, oldest first.",
  props: z.object({ title: z.string(), labels: words, values: z.array(z.number()) }),
  component: ({ props }) => {
    const points = listOf(props.values).map((value, index) => ({ name: shown(listOf(props.labels)[index]), value: Number(value) || 0 }));
    return (
      <figure className="wt-chart">
        <figcaption>{shown(props.title)}</figcaption>
        {points.length > 1 ? <Suspense fallback={waiting}><Line points={points} /></Suspense> : <p className="wt-text">There&apos;s nothing to compare until it&apos;s recorded twice.</p>}
      </figure>
    );
  },
});

export const Progress = defineComponent({
  name: "Progress",
  description: "How far along something is, such as money saved or steps finished.",
  props: z.object({ label: z.string(), now: z.number(), whole: z.number() }),
  component: ({ props }) => {
    const [now, whole] = [Math.max(0, Number(props.now) || 0), Math.max(0, Number(props.whole) || 0)];
    return (
      <label className="wt-progress">
        <span>{shown(props.label)}</span>
        <progress className="wt-hidden" value={whole ? Math.min(now, whole) : 0} max={whole || 1} />
        <span className="wt-far"><span className="wt-bar" aria-hidden><span style={{ inlineSize: `${whole ? (Math.min(now, whole) / whole) * 100 : 0}%` }} /></span><b>{whole ? Math.round((Math.min(now, whole) / whole) * 100) : 0}%</b></span>
        <span>{now.toLocaleString("en")} of {whole.toLocaleString("en")}</span>
      </label>
    );
  },
});

export const VoteRow = defineComponent({
  name: "VoteRow",
  description: "One answer in a family vote: how many chose it, who they are, and whether this person did. Pressing it votes.",
  props: z.object({ name: z.string(), count: z.number(), who: z.string(), mine: z.boolean(), action: action() }),
  component: function VoteRowView({ props }) {
    const { press, busy } = usePress(props.name, props.action);
    return (
      <button type="button" className="wt-vote" aria-pressed={props.mine === true} aria-busy={busy} onClick={() => void press()}>
        <span>{shown(props.name)}</span>
        <strong>{Number(props.count) || 0}</strong>
        {shown(props.who) && <small>{shown(props.who)}</small>}
      </button>
    );
  },
});

export const PhotoAlbum = defineComponent({
  name: "PhotoAlbum",
  description: "Photos the family kept, laid out to fit and opened large when pressed. `files` are photo ids. It says by itself when there are none.",
  props: z.object({ files: words, captions: words.optional() }),
  component: ({ props }) => {
    const photos = listOf(props.files).map((file, index) => ({ file: shown(file), caption: shown(listOf(props.captions)[index]) })).filter((photo) => /^[\w-]{8,}$/.test(photo.file));
    return photos.length ? <Suspense fallback={waiting}><Photos photos={photos} /></Suspense> : <p className="wt-text">No photos yet.</p>;
  },
});

export const FamilyStories = defineComponent({
  name: "FamilyStories",
  description: "Memories or family news shown one at a time, filling the block, moving on when tapped. Each title goes with one text, and may have a photo id.",
  props: z.object({ titles: words, texts: words, photos: words.optional() }),
  component: function FamilyStoriesView({ props }) {
    const unchecked = useUnchecked();
    const [open, setOpen] = useState(false);
    const moments = listOf(props.titles).map((title, index) => ({ title: shown(title), text: shown((props.texts ?? [])[index]), photo: shown((props.photos ?? [])[index]) }));
    if (!moments.length) return <p className="wt-text">Nothing here yet.</p>;
    if (!open) return <button type="button" className="wt-button" disabled={unchecked} onClick={() => !unchecked && setOpen(true)}>Look through {moments.length === 1 ? "it" : `all ${moments.length}`}</button>;
    return <Suspense fallback={waiting}><Stories moments={moments} onEnd={() => setOpen(false)} /></Suspense>;
  },
});

export const Recording = defineComponent({
  name: "Recording",
  description: "Plays a voice recording the family kept. `file` is its id.",
  props: z.object({ label: z.string(), file: z.string() }),
  component: ({ props }) =>
    /^[\w-]{8,}$/.test(shown(props.file)) ? (
      <figure className="wt-recording">
        <figcaption>{shown(props.label)}</figcaption>
        <Player file={shown(props.file)} label={shown(props.label)} />
      </figure>
    ) : null,
});

export const familyComponents = [Choice, Table, LineChart, Progress, VoteRow, PhotoAlbum, FamilyStories, Recording] as const;
