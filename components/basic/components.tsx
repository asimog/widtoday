"use client";

import { useId } from "react";
import { action, defineComponent, reactive, useIsStreaming, useStateField } from "@openuidev/react-lang";
import { TrendingUp, TriangleAlert } from "lucide-react";
import { z } from "zod/v4";
import { TONES } from "@/components/tokens";
import { keyed, listOf, shown, useCalm, usePress } from "@/components/kit";
import { catalogue } from "./catalogue";
import { Face } from "./face";
import { familyComponents } from "./family";
import { familyParts } from "./family-parts";
import { arranging, moreParts } from "./layout";
import { householdPieces } from "./household";
import { PersonCard } from "./person-card";
import { Gallery } from "./gallery";
import { WeatherCard } from "./weather-card";
import { Amount, Cover, Facts, Heading, Lines, Quote, Soon } from "./pieces";
import { RollingNumber } from "@/vendor/cult-ui/rolling-number";

/*
 * Saved screens store values by position. Never reorder or remove a prop here:
 * add new ones at the end, and give a new required one a default.
 */

const tone = z.enum(TONES);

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

function Counted({ value }: { value: number }) {
  const calm = useCalm();
  const places = Math.min(2, (String(value).split(".")[1] ?? "").length);
  const format = (each: number) => each.toLocaleString("en", { minimumFractionDigits: places, maximumFractionDigits: places });
  return calm ? format(value) : <RollingNumber value={value} precision={places} format={format} />;
}

export const Stat = defineComponent({
  name: "Stat",
  description: "One important number or value with a label, such as how many are left.",
  props: z.object({ label: z.string(), value: z.union([z.string(), z.number()]).optional(), tone: tone.optional() }),
  component: ({ props }) => (
    <dl className="wt-stat" data-tone={props.tone ?? "normal"}>
      <dt>{shown(props.label)}{props.tone === "bad" && <TriangleAlert role="img" aria-label="needs care" />}{props.tone === "good" && <TrendingUp role="img" aria-label="going well" />}</dt>
      {/* A changed number counts, unless the person asked for less movement. */}
      <dd>{typeof props.value === "number" && Number.isFinite(props.value) ? <Counted value={props.value} /> : shown(props.value) || "–"}</dd>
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
    cheer: z.boolean().optional().describe("true throws confetti, for finishing something worth celebrating"),
  }),
  component: function ButtonView({ props }) {
    const { press, busy } = usePress(props.label, props.action);
    const streaming = useIsStreaming();
    const calm = useCalm();
    const cheer = async (from: HTMLElement) => {
      await press();
      if (props.cheer !== true || calm) return;
      const { throwConfetti } = await import("./cheer");
      throwConfetti(from);
    };
    return (
      <button
        type="button"
        className="wt-button"
        data-style={props.style ?? "main"}
        disabled={streaming}
        aria-busy={busy}
        onClick={(event) => void cheer(event.currentTarget)}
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
          style={{ "--part": `${((value - (props.min ?? 0)) / ((props.max ?? 100) - (props.min ?? 0) || 1)) * 100}%` } as React.CSSProperties}
          onChange={(event) => field.setValue(Number(event.target.value))}
        />
      </div>
    );
  },
});

export const BarChart = defineComponent({
  name: "BarChart",
  description: "Compares amounts. `labels` and `values` go together, one of each for every bar.",
  props: z.object({ title: z.string(), labels: z.array(z.string()).optional(), values: z.array(z.number()).optional() }),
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

export const Item = defineComponent({
  name: "Item",
  description: "One record in a list, with its details under it and up to three buttons, such as a medicine with Taken and Skipped. Use CheckItem when it is only ticked.",
  props: z.object({
    title: z.string(),
    detail: z.string().optional(),
    buttons: z.array(Button.ref).max(3).optional(),
    tone: tone.optional(),
    person: z.string().optional().describe("a family member's name, to show their face beside it"),
  }),
  component: ({ props, renderNode }) => (
    <article className="wt-item" data-tone={props.tone ?? "normal"}>
      {shown(props.person) && <Face name={shown(props.person)} />}
      <div>
        <strong>{shown(props.title)}</strong>
        {shown(props.detail) && <p>{shown(props.detail)}</p>}
      </div>
      {listOf(props.buttons).length > 0 && <div className="wt-item-buttons">{keyed(props.buttons, renderNode)}</div>}
    </article>
  ),
});

const parts = [Text, Stat, Button, TextBox, CheckItem, Slider, BarChart, Item, Heading, Facts, Cover, Amount, ...familyComponents, ...familyParts, ...moreParts, ...catalogue, Soon, Quote, Lines, ...householdPieces, PersonCard, Gallery, WeatherCard] as const;
/** Everything that holds nothing else. The experience libraries choose from these. */
export const allParts: readonly (typeof parts)[number][] = parts;
const { Row, Stack, Card, Section, Tab, Tabs, Tiles } = arranging(parts);
const inside = [...parts, Card, Stack, Row, Section, Tabs, Tiles] as const;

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

export const basicComponents = [Panel, ...inside, Tab];

/** How the prompt lays the components out, by tier and capability. Only the registry decides what is offered. */
export const basicGroups = [
  {
    name: "Arranging a screen",
    components: ["Panel", "Section", "Row", "Stack", "Tiles", "Tabs", "Tab", "Divider"],
    notes: [
      "- A short screen needs only Panel. Use Section once there are two clear parts, and Tabs when only one part is wanted at a time.",
      "- A Row puts two to four small things side by side. A Stack puts things under each other. Both go under each other when there isn't room.",
      "- Tiles is a dashboard grid of Cards or Stats, for a screen that shows several things at a glance.",
      "- Everything has to read well on a phone, so never rely on things being side by side.",
    ],
  },
  {
    name: "Building one card",
    components: ["Card", "Heading", "Facts", "Amount", "Soon", "Quote", "Lines"],
    notes: [
      "- Compose every card from pieces. A Card holds pieces, Rows and Stacks. A Row or Stack holds pieces and Cards. Never put a Card inside another Card, and never put anything that draws its own card inside a Card.",
      "- A good card has one focus: the most important thing first, at most one main button, and nothing that repeats the heading.",
      "- Heading is the title. Facts is labels with values, and a value may be people shown as faces. Amount is one number that should stand out, written with @Money for money. Soon is how far away a row's date is. Quote is someone's own words from a row. Lines is a short list inside a card.",
      "- Make one card for each record with @Each, and fill it from the row: row.name, row.amount, row.done_by_name. Never write a record yourself.",
      "- With an action on the Card, pressing anywhere opens it, and any Button inside still works by itself. With `doing`, a button at the bottom does it instead.",
      "- Never show a password or code, never suggest a dose, and never say who a treasured thing goes to outside the private planner.",
    ],
  },
  { name: "Words and numbers", components: ["Text", "Stat", "Badge", "Callout", "Empty"], notes: ["- One number: Stat. Something not to miss: Callout, at most one. Nothing here yet: Empty, with one way to begin."] },
  { name: "Things to press and change", components: ["Button", "TextBox", "Choice", "Switch", "Slider", "DatePicker", "CheckItem", "Rating"], notes: ["- One of a few answers: Choice. On or off: Switch. A number to try out: Slider. A number to record: TextBox with number. Ticked: CheckItem."] },
  { name: "Records", components: ["Item", "Steps", "Table", "MoneyRow"], notes: ["- Has details or its own buttons: Item. In a fixed order: Steps. Exact figures side by side: Table. Make one for each record with @Each."] },
  { name: "Charts", components: ["BarChart", "LineChart", "PartsChart", "Sparkline", "Progress"], notes: ["- Several to compare: BarChart. Parts of a whole: PartsChart. Change over time: LineChart. Only when the request asks for one."] },
  { name: "People", components: ["People", "FamilyFaces", "Cover", "StandIn", "Relation", "PersonCard"], notes: ["- Cover says who does something and who could step in. Pass a person's name, never their id.", "- One person with facts or tags is a PersonCard, never a Card built from a Heading and Facts. Give the name, the role in words, then an action so the whole card opens. Keep it one card and one place to press."] },
  { name: "Time", components: ["Week", "Countdown"] },
  { name: "Photos and voices", components: ["Photo", "PhotoCard", "PhotoAlbum", "Gallery", "AddPhoto", "RecordVoice", "Recording", "VoiceNote", "PhotoStory", "Timeline"], notes: ["- Several photos at once are a Gallery, laid out rows, grid or masonry. Leave it out when there is only one photo."] },
  { name: "Deciding together", components: ["VoteRow", "VoteCard", "ApprovalCard", "Pending"] },
  { name: "Simple, large and few", components: ["BigText", "BigChoice", "OneTap", "FaceRow"], notes: ["- For someone who wants it simple: one BigText, one or two BigChoice, nothing small."] },
  { name: "Starting things", components: ["StartCard", "Shelf"] },
  { name: "Family history", components: ["FamilyTree", "FamilyStories"] },
  { name: "Check-ins", components: ["CheckInCard"] },
  { name: "Who sees it", components: ["AudienceBadge", "NewFrom"] },
  {
    name: "Made for running a home",
    components: ["Chore", "Bill", "Dose", "DateTile", "Goal", "Contact", "Paper", "Recipe"],
    notes: ["- Each is one row from a tool, made for one subject: a job is a Chore, an amount a Bill, a dose a Dose, a day a DateTile, something worked towards a Goal, someone to call a Contact, a paper a Paper, a family recipe a Recipe. Use the one made for the subject before composing your own. Make one for each row with @Each.", "- A Recipe with a photo or steps is a card; with neither it stays a quiet row."],
  },
  {
    name: "Weather",
    components: ["WeatherCard"],
    notes: [
      "- The weather is for one place at a time: WeatherCard with the weather tool's own place, now and rows. Never write a temperature, a condition or a forecast yourself.",
      "- A weather screen also needs one thing to press, such as a Button that asks for another place. WeatherCard itself is not an action.",
      "- Without a place in the request, show one TextBox for the place and a Button rather than guessing.",
    ],
  },
];
