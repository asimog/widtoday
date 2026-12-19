"use client";

import { Component, createContext, Fragment, lazy, Suspense, useContext, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { action, createLibrary, defineComponent } from "@openuidev/react-lang";
import { z } from "zod/v4";
import { curve, FACT_KINDS, SPACE_STOPS, TOPICS, topics, type Topic, type TopicName } from "@/shared/science";
import { animate, stagger } from "animejs";
import { piecesOf, shown, useCalm, usePress } from "@/components/kit";
import { FormulaPicture } from "./formula-picture";
import { Photo } from "@/components/basic/catalogue";
import { Slider } from "@/components/basic/components";
import { Choice } from "@/components/basic/family";
import { Callout, Switch } from "@/components/basic/layout";
import { Compare, Graph, Guess, LabBench, Meter, World } from "./lab";
import { worldParts } from "./lab-parts";

/** A molecule's shape, from PubChem through our server. The app gives this; nothing here fetches by itself. */
export type MoleculeFacts = { found: boolean; source: string; name?: string; formula?: string; one_molecule?: boolean; atoms?: { element: string; x: number; y: number; z: number }[]; bonds?: { from: number; to: number; order: number }[] };
export const LookUpMolecule = createContext<(name: string) => Promise<MoleculeFacts>>(() => Promise.reject(new Error("Not connected")));

const Curve = lazy(() => import("./curve"));
const SpaceView = lazy(() => import("./inside-3d").then((found) => ({ default: found.SpaceView })));




/** 3Dmol wants an SDF file. Ours comes as atoms and bonds, so this writes one. */
function sdf({ atoms = [], bonds = [] }: MoleculeFacts) {
  const fixed = (value: number) => value.toFixed(4).padStart(10);
  const three = (value: number) => String(value).padStart(3);
  const zero = Math.min(...bonds.flatMap((bond) => [bond.from, bond.to]), 1) === 0 ? 1 : 0;
  return [
    "", "", "",
    `${three(atoms.length)}${three(bonds.length)}  0  0  0  0  0  0  0  0999 V2000`,
    ...atoms.map((atom) => `${fixed(atom.x)}${fixed(atom.y)}${fixed(atom.z)} ${atom.element.padEnd(3)} 0  0  0  0  0  0  0  0  0  0  0  0`),
    ...bonds.map((bond) => `${three(bond.from + zero)}${three(bond.to + zero)}${three(bond.order)}  0`),
    "M  END", "$$$$",
  ].join("\n");
}

export const Molecule = defineComponent({
  name: "Molecule",
  description: "A real molecule to turn around with a finger. Its shape and formula come from PubChem by its name.",
  props: z.object({ name: z.string().describe("its usual chemical name, such as caffeine or table sugar's, sucrose"), look: z.enum(["ball and stick", "space filling"]).optional() }),
  component: function MoleculeView({ props }) {
    const lookUp = useContext(LookUpMolecule);
    const box = useRef<HTMLDivElement>(null);
    const name = shown(props.name).trim();
    const look = props.look ?? "ball and stick";
    const [facts, setFacts] = useState<MoleculeFacts | "failed" | null>(null);
    useEffect(() => {
      if (!name) return;
      let gone = false;
      let clear = () => {};
      void (async () => {
        const [three, found] = await Promise.all([import("3dmol"), lookUp(name)]);
        if (gone) return;
        setFacts(found);
        if (!found.found || !found.atoms?.length || !box.current) return;
        const viewer = three.createViewer(box.current, { backgroundColor: "#14124a" });
        viewer.addModel(sdf(found), "sdf");
        viewer.setStyle({}, look === "space filling" ? { sphere: {} } : { stick: { radius: 0.14 }, sphere: { scale: 0.28 } });
        viewer.zoomTo();
        // A few atoms would otherwise float far away.
        if (found.atoms.length < 8) viewer.zoom(2);
        viewer.render();
        clear = () => viewer.clear();
      })().catch(() => !gone && setFacts("failed"));
      return () => {
        gone = true;
        clear();
      };
    }, [look, lookUp, name]);
    const known = facts && facts !== "failed" ? facts : null;
    return (
      <figure className="wt-engine">
        <div ref={box} className="wt-molecule" role="img" aria-label={`The molecule ${name}${known?.formula ? `, ${known.formula}` : ""}`} />
        <figcaption>
          {facts === null && "Looking it up…"}
          {facts === "failed" && "We couldn't look that up right now. Try again soon."}
          {known && !known.found && `${known.source} has nothing called “${name}”.`}
          {known?.found && `${(known.name ?? name).replace(/^./, (first) => first.toUpperCase())}${known.formula ? `, ${known.formula.replace(/\d/g, (digit) => "₀₁₂₃₄₅₆₇₈₉"[Number(digit)]!)}` : ""}. From ${known.source}.${known.one_molecule === false ? " This is a salt, so it isn't one single molecule." : ""}`}
        </figcaption>
      </figure>
    );
  },
});

/** A few facts about one thing, from a trusted source through our server. */
export type CardFacts = { found: boolean; source: string; title?: string; rows?: { label: string; value: string }[] };
export const LookUpFact = createContext<(kind: string, name: string) => Promise<CardFacts>>(() => Promise.reject(new Error("Not connected")));

export const FactCard = defineComponent({
  name: "FactCard",
  description: "Real facts about one element, planet, living thing or country, looked up by name from a trusted source.",
  props: z.object({ kind: z.enum(FACT_KINDS), name: z.string().describe("its English name. For a living thing, its scientific name, such as Panthera tigris") }),
  component: function FactCardView({ props }) {
    const lookUp = useContext(LookUpFact);
    const [kind, name] = [shown(props.kind), shown(props.name).trim()];
    const [facts, setFacts] = useState<CardFacts | "failed" | null>(null);
    useEffect(() => {
      if (!name || !kind) return;
      let gone = false;
      lookUp(kind, name).then((found) => !gone && setFacts(found), () => !gone && setFacts("failed"));
      return () => void (gone = true);
    }, [kind, lookUp, name]);
    const known = facts && facts !== "failed" ? facts : null;
    return (
      <figure className="wt-engine">
        {known?.found && (
          <>
            <h3>{known.title}</h3>
            <dl className="wt-facts">
              {known.rows?.map((row) => <div key={row.label}><dt>{row.label}</dt><dd>{row.value}</dd></div>)}
            </dl>
          </>
        )}
        <figcaption>
          {facts === null && "Looking it up…"}
          {facts === "failed" && "We couldn't look that up right now. Try again soon."}
          {known && (known.found ? `From ${known.source}.` : `${known.source} has nothing called “${name}”.`)}
        </figcaption>
      </figure>
    );
  },
});

const tidy = (value: number) => value.toLocaleString("en", { maximumFractionDigits: Math.abs(value) < 1 ? 3 : Math.abs(value) < 100 ? 1 : 0 });

export const TryFormula = defineComponent({
  name: "TryFormula",
  description: "Something to work out by moving sliders, with the answer and a line showing how it changes. Each topic has its own real formula, sliders and units.",
  props: z.object({ topic: z.enum(TOPICS).describe(TOPICS.map((name) => `${name}: ${topics[name].about}`).join("; ")) }),
  component: function TryFormulaView({ props }) {
    const name = props.topic as TopicName;
    const topic: Topic | undefined = topics[name];
    const id = useId();
    const [given, setGiven] = useState<Record<string, number>>({});
    const [along, setAlong] = useState<string | null>(null);
    // Nothing to show until the whole word has arrived.
    if (!topic) return null;
    const values = Object.fromEntries(topic.given.map((each) => [each.key, given[each.key] ?? each.start]));
    const moved = topic.given.find((each) => each.key === along) ?? topic.given[0]!;
    const result = topic.work(values);
    return (
      <div className="wt-engine">
        <FormulaPicture name={name} given={values} result={result} label={`${topic.result.label}: ${tidy(result)} ${topic.result.unit}`} />
        {topic.given.map((each) => (
          <div key={each.key} className="wt-field">
            <div className="wt-slider-top">
              <label htmlFor={id + each.key}>{each.label}</label>
              <output htmlFor={id + each.key}>{`${tidy(values[each.key]!)} ${each.unit}`.trim()}</output>
            </div>
            <input
              id={id + each.key} type="range" min={each.min} max={each.max} step={each.step} value={values[each.key]}
              onChange={(event) => {
                setGiven({ ...given, [each.key]: Number(event.target.value) });
                setAlong(each.key);
              }}
            />
          </div>
        ))}
        <dl className="wt-stat" aria-live="polite">
          <dt>{topic.result.label}</dt>
          <dd>{`${tidy(result)} ${topic.result.unit}`.trim()}</dd>
          {topic.means && <dt>{topic.means(result, values)}</dt>}
        </dl>
        <figure>
          <Suspense fallback={<div style={{ height: 180 }} />}>
            <Curve points={curve(name, values, moved.key)} at={values[moved.key]!} value={result} label={`${topic.result.label}, as “${moved.label}” changes`} />
          </Suspense>
          <figcaption>{topic.result.label}, as “{moved.label}” changes. {topic.rule}</figcaption>
        </figure>
      </div>
    );
  },
});



/** A device that can't draw in 3D still gets the words and the sliders. */
class Drawn extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError = () => ({ failed: true });
  render() {
    return this.state.failed ? <p className="wt-text">This device can&apos;t show it in 3D.</p> : <Suspense fallback={<div className="wt-stage" />}>{this.props.children}</Suspense>;
  }
}

/** One of an engine's own sliders. Nothing else on the screen needs it, so it isn't a $variable. */
function Own({ label, value, set, min, max, step = 1, says }: { label: string; value: number; set: (value: number) => void; min: number; max: number; step?: number; says?: string }) {
  const id = useId();
  return (
    <div className="wt-field">
      <div className="wt-slider-top"><label htmlFor={id}>{label}</label>{says && <output htmlFor={id}>{says}</output>}</div>
      <input id={id} type="range" min={min} max={max} step={step} value={value} onChange={(event) => set(Number(event.target.value))} />
    </div>
  );
}




const STOP_NAMES = SPACE_STOPS.map((each) => each.name) as [string, ...string[]];
export const SpaceScale = defineComponent({
  name: "SpaceScale",
  description: "How far away things in space are, from the Moon to the Andromeda galaxy, and how long their light takes to reach us. The only engine for anything beyond Neptune. Has its own slider.",
  props: z.object({ to: z.enum(STOP_NAMES) }),
  component: function SpaceScaleView({ props }) {
    const first = Math.max(0, STOP_NAMES.indexOf(String(props.to)));
    const [at, setAt] = useState(first);
    const stop = SPACE_STOPS[at]!;
    return (
      <div className="wt-engine">
        <Drawn><SpaceView at={at} /></Drawn>
        <div className="wt-row" aria-live="polite">
          <dl className="wt-stat"><dt>From Earth to {stop.name}</dt><dd>{stop.far}</dd></dl>
          <dl className="wt-stat"><dt>Its light takes</dt><dd>{stop.light}</dd></dl>
        </div>
        <p className="wt-says">{stop.about}</p>
        <Own label="Travel further" value={at} set={setAt} min={0} max={SPACE_STOPS.length - 1} says={stop.name.replace(/^the /, "")} />
        <p className="wt-note">Each stop looks the same distance from the last. Really, every one is many times further away.</p>
      </div>
    );
  },
});



export const Fact = defineComponent({
  name: "Fact",
  description: "One number worked out from a Dial, such as how much something would weigh.",
  props: z.object({ label: z.string(), value: z.union([z.string(), z.number()]) }),
  component: ({ props }) => (
    <dl className="wt-stat">
      <dt>{shown(props.label)}</dt>
      <dd>{typeof props.value === "number" ? props.value.toLocaleString("en", { maximumFractionDigits: 2 }) : shown(props.value) || "–"}</dd>
    </dl>
  ),
});

export const WhatIf = defineComponent({
  name: "WhatIf",
  description: "One more thing to wonder about. Pressing it makes a new discovery.",
  props: z.object({ question: z.string(), action: action() }),
  component: function WhatIfView({ props }) {
    const { press, busy } = usePress(props.question, props.action);
    return (
      <button type="button" className="wt-button" data-style="quiet" aria-busy={busy} onClick={() => void press()}>
        {shown(props.question)}
      </button>
    );
  },
});

export const Discovery = defineComponent({
  name: "Discovery",
  description: "One question answered by trying it.",
  props: z.object({
    question: z.string(),
    show: z.union([Molecule.ref, SpaceScale.ref, FactCard.ref, TryFormula.ref, World.ref, Compare.ref]).optional(),
    why: z.string().describe("the reason, in plain words"),
    next: z.optional(WhatIf.ref),
    controls: z.array(z.union([Fact.ref, Meter.ref, Graph.ref, Guess.ref, Slider.ref, Switch.ref, Choice.ref, Callout.ref, Photo.ref])).optional(),
  }),
  component: function DiscoveryView({ props, renderNode }) {
    const box = useRef<HTMLElement>(null);
    const calm = useCalm();
    const entered = useRef(false);
    // The question, then the experiment, then what steers it, one after another, once.
    useEffect(() => {
      const target = box.current;
      if (!target || calm || entered.current) return;
      entered.current = true;
      const parts = target.querySelectorAll(":scope > h2, :scope > .wt-first, :scope > .wt-seen, .wt-steer > *, .wt-meters > *");
      animate(parts, { opacity: [0, 1], translateY: [14, 0], duration: 520, delay: stagger(70), ease: "outCubic" });
    }, [calm]);
    return (
    <LabBench>
      <section className="wt-panel" data-kind="discovery" ref={box}>
        <h2>{shown(props.question)}</h2>
        {piecesOf(props.controls, "Guess").length > 0 && <div className="wt-first">{piecesOf(props.controls, "Guess").map((each, index) => <Fragment key={index}>{renderNode(each)}</Fragment>)}</div>}
        <div className="wt-seen">{props.show ? renderNode(props.show) : null}</div>
        <div className="wt-steer">
        {renderNode(piecesOf(props.controls).filter((each) => each.typeName !== "Guess" && each.typeName !== "Meter"))}
        {piecesOf(props.controls, "Meter").length > 0 && <div className="wt-meters">{renderNode(piecesOf(props.controls, "Meter"))}</div>}
        <p className="wt-text">{shown(props.why)}</p>
        {props.next ? renderNode(props.next) : null}
        </div>
      </section>
    </LabBench>
    );
  },
});

export const library = createLibrary({
  id: "widtoday-discover",
  root: "Discovery",
  components: [Discovery, Molecule, SpaceScale, FactCard, TryFormula, Fact, WhatIf, World, Compare, Meter, Graph, Guess, Slider, Switch, Choice, Callout, Photo, ...worldParts],
  componentGroups: [
    {
      name: "The discovery",
      components: ["Discovery", "World", "Compare", "Slider", "Switch", "Choice", "Meter", "Graph", "Guess", "Callout", "Photo", "Fact", "WhatIf"],
      notes: [
        "- Almost every question is answered by a World: put in what matters, and let it run. Think about which laws the question is really about.",
        "- Give 1 to 3 Sliders or Switches for what matters most. Bind each to a $variable and use that $variable inside the World, so sliding it changes what runs. ",
        "- Give 1 to 3 Meters, or a Graph and up to 2 Meters, that show the answer. Name things in them exactly as in the World.",
        "- Only put in what really works that way. Never let one thing stand in for another, such as a heart as a Thing that falls. The heart, lungs, plants and animals are Amounts that flow. An engine is a Wheel, a Motor and a Crank.",
        "- When no parts can truly show it, build the nearest thing they can, and say in why what that is.",
        "- The World works out what happens. Never state a time, speed or result yourself, also not in why.",
        "- A Guess is for a question with a surprising answer. Leave it out otherwise.",
        "- why says the reason in one or two short sentences, and says it when something is left out, such as the air.",
      ],
    },
    {
      name: "Moving, and planets",
      components: ["Thing", "Surface", "Pin", "Join", "Push", "Gravity", "Air", "Water", "RealBody"],
      notes: [
        "- Sizes are real, in metres and kilograms. Place things so they start apart, 1 to 10 metres from each other, and something happens within a few seconds.",
        "- To make something swing, start it to the side of its Pin, not straight below.",
        "- For planets and moons use only RealBody, and include what they circle. They need no Gravity, Surface or Air.",
      ],
    },
    { name: "Amounts that flow", components: ["Amount", "Flow"], notes: ["- For living things, the body, spreading, growing, fading and mixing. 3 to 7 Amounts. Choose rates so that the change can be seen within 10 to 30 seconds."] },
    { name: "Wheels", components: ["Wheel", "Link", "Motor", "Crank"], notes: ["- One Motor turns the first Wheel, and each other Wheel is joined to one before it by a Link."] },
    { name: "Heat", components: ["Warm", "Touch", "Heater", "HeatPump", "Room"], notes: ["- Join things that touch with Touch. Small amounts, such as 0.2 kg, change faster."] },
    { name: "Electricity", components: ["Circuit", "InLine", "SideBySide", "Bulb", "Resistor", "CircuitSwitch"], notes: ["- One Circuit holds everything. For a switch people can press, bind Switch to a $variable and pass that to CircuitSwitch."] },
    { name: "Light, ripples and air", components: ["Lamp", "Lens", "Mirror", "Clear", "Ripples", "Tapper", "Gap", "Jar", "Gas"], notes: ["- Ripples needs at least one Tapper, and Jar at least one Gas. Use one of light, ripples and air in a World."] },
    {
      name: "Real things looked up",
      components: ["Molecule", "FactCard", "SpaceScale", "TryFormula"],
      notes: [
        "- What something is made of is always a Molecule, never Amounts. FactCard is for facts about one animal, country, element or planet. SpaceScale is for how far away things beyond the planets are.",
        "- TryFormula is only for money: savings growing and home loan.",
      ],
    },
  ],
});
