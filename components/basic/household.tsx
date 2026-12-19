"use client";

import { useSyncExternalStore, type CSSProperties } from "react";
import { action, defineComponent } from "@openuidev/react-lang";
import { BookOpen, Check, Clock, FileText, Phone, Repeat, Users, UtensilsCrossed } from "lucide-react";
import { z } from "zod/v4";
import { ART } from "@/components/art/surfaces";
import { listOf, shown, usePress } from "@/components/kit";
import { Face } from "./face";
import { isFile } from "./bits";
import { Facts, sayWhen } from "./pieces";

/*
 * Pieces made for one side of running a home: a chore, a bill, a dose, a day, a goal, a contact, a
 * paper and a recipe. Each is a row or a small card that fits in a Card, made from a tool's row. They
 * are offered only to the subject they belong to. Saved screens store values by position, so props
 * are only ever added at the end.
 */

const REAL_DAY = /^\d{4}-\d\d-\d\d$/;
/** Today, only once the page is in the browser, so the server and the browser draw the same thing. */
const never = () => () => {};
function useToday() {
  const day = useSyncExternalStore(never, () => new Date().toDateString(), () => null);
  return day ? new Date(day) : null;
}
const names = z.array(z.string()).optional();

export const Chore = defineComponent({
  name: "Chore",
  description: "One job at home from list_tasks: what it is, who does it, when, and a round tick to mark it done. Make one for each row with @Each.",
  props: z.object({
    name: z.string(),
    who: z.string().describe("row.who, the name of who does it"),
    day: z.string().optional().describe("row.day, when it is due in words"),
    done: z.boolean(),
    action: action().describe("marks it done, such as a Mutation on the task"),
    repeats: z.string().nullable().optional().describe("row.repeats"),
    late: z.boolean().optional().describe("row.late"),
  }),
  component: function ChoreView({ props }) {
    const { press, busy } = usePress(props.name, props.action);
    const done = props.done === true;
    return (
      <div className="wt-chore" data-done={done} data-late={props.late === true && !done}>
        <button type="button" className="wt-chore-tick" role="checkbox" aria-checked={done} aria-busy={busy} aria-label={`${shown(props.name)}: ${done ? "done" : "not done"}`} onClick={() => void press()}>
          {done && <Check aria-hidden />}
        </button>
        <div>
          <strong>{shown(props.name)}</strong>
          <span className="wt-chips">
            {shown(props.day) && <small data-late={props.late === true && !done}><Clock aria-hidden />{shown(props.day)}</small>}
            {shown(props.repeats) && <small><Repeat aria-hidden />{shown(props.repeats)}</small>}
          </span>
        </div>
        {shown(props.who) && <span className="wt-chore-who" title={shown(props.who)}><Face name={shown(props.who)} /></span>}
      </div>
    );
  },
});

export const Bill = defineComponent({
  name: "Bill",
  description: "One amount from list_money as a row: its name, the amount written with @Money, when, and who paid. kind income shows it coming in.",
  props: z.object({
    name: z.string(),
    amount: z.string().describe("always @Money(row.amount)"),
    date: z.string().optional().describe("row.date, as YYYY-MM-DD"),
    kind: z.string().optional().describe("row.kind"),
    paid_by: z.string().optional().describe("row.paid_by"),
    category: z.string().optional().describe("row.category"),
  }),
  component: function BillView({ props }) {
    const today = useToday();
    const date = shown(props.date);
    const incoming = /income|in\b|earn/i.test(shown(props.kind));
    return (
      <div className="wt-bill" data-in={incoming}>
        <i aria-hidden>{incoming ? "↓" : "↑"}</i>
        <div>
          <strong>{shown(props.name)}</strong>
          <small>{[shown(props.category), REAL_DAY.test(date) && today ? sayWhen(date, today) : "", shown(props.paid_by) && `by ${shown(props.paid_by)}`].filter(Boolean).join(" · ")}</small>
        </div>
        <b>{incoming ? "+" : ""}{shown(props.amount)}</b>
      </div>
    );
  },
});

const DOSE_WORDS: Record<string, string> = { to_come: "Later", due: "Due now", taken: "Taken", skipped: "Skipped", late: "Late", not_confirmed: "Not ticked" };
export const Dose = defineComponent({
  name: "Dose",
  description: "One dose from doses_today: its time, the medicine, the dose exactly as recorded, and how it stands, with one button such as Taken. Never a dose of your own.",
  props: z.object({
    time: z.string(),
    name: z.string(),
    dose: z.string().describe("row.dose, exactly as recorded"),
    state: z.string().describe("row.state"),
    action: action().optional().describe("marks it taken"),
    who: z.string().optional(),
  }),
  component: function DoseView({ props }) {
    const { press, busy } = usePress(`${shown(props.name)} taken`, props.action);
    const state = shown(props.state);
    const finished = state === "taken" || state === "skipped";
    return (
      <div className="wt-dose" data-state={state}>
        <time>{shown(props.time)}</time>
        <div>
          <strong>{shown(props.name)}</strong>
          <small>{[shown(props.dose), shown(props.who)].filter(Boolean).join(" · ")}</small>
        </div>
        {props.action && !finished ? (
          <button type="button" className="wt-button" data-style={state === "due" || state === "late" ? "main" : "quiet"} aria-busy={busy} onClick={() => void press()}>Taken</button>
        ) : (
          <span className="wt-badge" data-tone={state === "taken" ? "good" : state === "late" ? "bad" : "normal"}>{DOSE_WORDS[state] ?? state}</span>
        )}
      </div>
    );
  },
});

const MONTH = new Intl.DateTimeFormat("en-GB", { month: "short" });
export const DateTile = defineComponent({
  name: "DateTile",
  description: "One day on the calendar, from list_events or list_reminders: a date tile with its month and day, what happens, and how soon. Make one for each row with @Each.",
  props: z.object({
    name: z.string(),
    date: z.string().describe("row.date, as YYYY-MM-DD"),
    time: z.string().nullable().optional(),
    place: z.string().nullable().optional(),
    people: names.describe("names of who is in it, to show their faces"),
  }),
  component: function DateTileView({ props }) {
    const today = useToday();
    const date = shown(props.date);
    const real = REAL_DAY.test(date);
    const when = real ? new Date(`${date}T12:00:00`) : null;
    return (
      <div className="wt-date-tile" data-art={ART.calendar}>
        <span className="wt-date-leaf" aria-hidden>
          <small>{when ? MONTH.format(when) : ""}</small>
          <b>{when ? when.getDate() : "?"}</b>
        </span>
        <div>
          <strong>{shown(props.name)}</strong>
          <small>{[real && today ? sayWhen(date, today) : "", shown(props.time), shown(props.place)].filter(Boolean).join(" · ")}</small>
        </div>
        {listOf(props.people).length > 0 && <span className="wt-faces-small">{listOf(props.people).slice(0, 3).map((each) => <Face key={shown(each)} name={shown(each)} />)}</span>}
      </div>
    );
  },
});

export const Goal = defineComponent({
  name: "Goal",
  description: "Something worked towards, as a ring that fills: savings, a dream or a milestone. `have` and `want` are numbers from the rows; `say` is how to read them, such as @Money of each.",
  props: z.object({
    name: z.string(),
    have: z.number(),
    want: z.number(),
    say: z.string().optional().describe("such as @Money(saved) + \" of \" + @Money(target)"),
    by: z.string().optional().describe("when it should be reached, in words"),
  }),
  component: ({ props }) => {
    const want = Number(props.want) || 0;
    const part = want > 0 ? Math.max(0, Math.min(1, (Number(props.have) || 0) / want)) : 0;
    return (
      <div className="wt-goal" style={{ "--part": part } as CSSProperties}>
        <span className="wt-goal-ring" role="img" aria-label={`${Math.round(part * 100)} percent`}><b>{Math.round(part * 100)}%</b></span>
        <div>
          <strong>{shown(props.name)}</strong>
          {shown(props.say) && <small>{shown(props.say)}</small>}
          {shown(props.by) && <small>{shown(props.by)}</small>}
        </div>
      </div>
    );
  },
});

export const Contact = defineComponent({
  name: "Contact",
  description: "Someone to call: their name, what they are to the home, and their number with a button that calls it.",
  props: z.object({
    name: z.string(),
    role: z.string().optional().describe("such as Plumber or Grandad's doctor"),
    phone: z.string().optional(),
    note: z.string().optional(),
  }),
  component: ({ props }) => {
    const phone = shown(props.phone).replace(/[^\d+]/g, "");
    return (
      <div className="wt-contact">
        <Face name={shown(props.name)} />
        <div>
          <strong>{shown(props.name)}</strong>
          <small>{[shown(props.role), shown(props.note)].filter(Boolean).join(" · ")}</small>
        </div>
        {phone.length >= 3 && <a className="wt-call" href={`tel:${phone}`} aria-label={`Call ${shown(props.name)}`}><Phone aria-hidden /></a>}
      </div>
    );
  },
});

export const Paper = defineComponent({
  name: "Paper",
  description: "An important paper: what it is, where it is kept and who knows. Never what it says, a number or a code.",
  props: z.object({ name: z.string(), where: z.string(), who_knows: names }),
  component: ({ props }) => (
    <div className="wt-paper-row">
      <i aria-hidden><FileText /></i>
      <div>
        <strong>{shown(props.name)}</strong>
        <small>{shown(props.where)}</small>
      </div>
      {listOf(props.who_knows).length > 0 && (
        <span className="wt-faces-small" title={`Known by ${listOf(props.who_knows).join(", ")}`}>
          <Users aria-hidden className="wt-faces-icon" />
          {listOf(props.who_knows).slice(0, 3).map((each) => <Face key={shown(each)} name={shown(each)} />)}
        </span>
      )}
    </div>
  ),
});

export const Recipe = defineComponent({
  name: "Recipe",
  description: "A family recipe: its name, whose it is, how long and how many it feeds, then what goes in and the steps. With a photo or steps it is a card; with neither it stays a quiet row. Use the person's own words.",
  props: z.object({
    name: z.string(),
    from: z.string().optional().describe("whose recipe it is"),
    minutes: z.number().optional(),
    serves: z.number().optional(),
    ingredients: z.array(z.string()).optional().describe("what goes in, in the words it was given"),
    steps: z.array(z.string()).optional().describe("how to make it, in order"),
    photo: z.string().optional().describe("a photo's file id"),
    action: action().optional().describe("does something with the recipe"),
  }),
  component: function RecipeView({ props }) {
    const { press, busy } = usePress(props.name, props.action);
    const name = shown(props.name);
    const from = shown(props.from).trim();
    const ingredients = listOf(props.ingredients).map(shown).map((each) => each.trim()).filter(Boolean);
    const steps = listOf(props.steps).map(shown).map((each) => each.trim()).filter(Boolean);
    const photo = shown(props.photo);
    const card = isFile(photo) || steps.length > 0;
    const facts = [
      ...(from ? [{ label: "From", value: from }] : []),
      ...(props.minutes ? [{ label: "Takes", value: `${props.minutes} min` }] : []),
      ...(props.serves ? [{ label: "Feeds", value: `${props.serves}` }] : []),
    ];
    const summary = [from && `From ${from}`, props.minutes ? `${props.minutes} min` : "", props.serves ? `Feeds ${props.serves}` : ""].filter(Boolean).join(" · ");
    const button = props.action ? <button type="button" className="wt-button" data-style="quiet" aria-busy={busy} onClick={() => void press()}>Open</button> : null;
    if (!card) {
      return (
        <div className="wt-recipe wt-recipe-row">
          <i aria-hidden><UtensilsCrossed /></i>
          <div>
            <strong>{name}</strong>
            {summary && <small>{summary}</small>}
          </div>
          {button}
        </div>
      );
    }
    const firstIngredients = ingredients.slice(0, 2);
    const moreIngredients = ingredients.slice(2);
    const firstSteps = steps.slice(0, 3);
    const moreSteps = steps.slice(3);
    return (
      <article className="wt-recipe wt-recipe-card" data-card="true">
        {isFile(photo) && (
          // eslint-disable-next-line @next/next/no-img-element -- It comes through our own permission check, so no optimiser may keep a copy.
          <img className="wt-recipe-photo" src={`/api/files/${photo}`} alt={name} loading="lazy" />
        )}
        <header>
          <i aria-hidden><UtensilsCrossed /></i>
          <div>
            <strong>{name}</strong>
            {from && <small>From {from}</small>}
          </div>
        </header>
        {facts.length > 0 && (
          <Facts.component
            props={{ labels: facts.map((each) => each.label), values: facts.map((each) => each.value) }}
            renderNode={() => null}
          />
        )}
        {ingredients.length > 0 && (
          <section className="wt-recipe-part" aria-label="What goes in">
            <h4>What goes in</h4>
            <ul>{firstIngredients.map((each, index) => <li key={index}>{each}</li>)}</ul>
            {moreIngredients.length > 0 && (
              <details>
                <summary>{moreIngredients.length} more</summary>
                <ul>{moreIngredients.map((each, index) => <li key={index}>{each}</li>)}</ul>
              </details>
            )}
          </section>
        )}
        {steps.length > 0 && (
          <section className="wt-recipe-part" aria-label="How to make it">
            <h4><BookOpen aria-hidden /> How to make it</h4>
            <ol>{firstSteps.map((each, index) => <li key={index}>{each}</li>)}</ol>
            {moreSteps.length > 0 && (
              <details>
                <summary>{moreSteps.length} more</summary>
                <ol start={firstSteps.length + 1}>{moreSteps.map((each, index) => <li key={index}>{each}</li>)}</ol>
              </details>
            )}
          </section>
        )}
        {button}
      </article>
    );
  },
});

/** Every piece made for one side of running a home. */
export const householdPieces = [Chore, Bill, Dose, DateTile, Goal, Contact, Paper, Recipe] as const;
