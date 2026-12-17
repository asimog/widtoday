"use client";

import { createContext, lazy, Suspense, useContext, useEffect, useId, useRef, useState } from "react";
import { action, createLibrary, defineComponent, reactive, useStateField } from "@openuidev/react-lang";
import Matter from "matter-js";
import { z } from "zod/v4";
import { curve, FACT_KINDS, TOPICS, topics, type Topic, type TopicName } from "@/shared/science";
import { piecesOf, shown, usePress } from "@/components/kit";

/** A molecule's shape, from PubChem through our server. The app gives this; nothing here fetches by itself. */
export type MoleculeFacts = { found: boolean; source: string; name?: string; formula?: string; one_molecule?: boolean; atoms?: { element: string; x: number; y: number; z: number }[]; bonds?: { from: number; to: number; order: number }[] };
export const LookUpMolecule = createContext<(name: string) => Promise<MoleculeFacts>>(() => Promise.reject(new Error("Not connected")));

const Curve = lazy(() => import("./curve"));

const WIDTH = 360;
const FLOOR = 300;
type Falling = { emoji?: string; kilograms?: number; bounce?: number; flutter?: number };

export const Body = defineComponent({
  name: "Body",
  description: "One thing that falls, bounces and collides.",
  props: z.object({
    emoji: z.string().describe("what it looks like, such as 🪶"),
    kilograms: z.number(),
    bounce: z.number().describe("0 for clay, 0.5 for a football, 0.9 for a rubber ball"),
    flutter: z.number().describe("how much air slows it: 0 for a stone, 1 for a feather"),
  }),
  component: () => null,
});

export const FallingThings = defineComponent({
  name: "FallingThings",
  description: "A physics engine. Things are dropped side by side and really fall, bounce and collide.",
  props: z.object({
    bodies: z.array(Body.ref),
    gravity: z.number().describe("metres per second squared: Earth 9.8, Moon 1.6, Mars 3.7, Jupiter 24.8"),
    air: z.number().describe("0 for none, 1 for Earth"),
  }),
  component: function FallingThingsView({ props }) {
    const box = useRef<HTMLDivElement>(null);
    const engine = useRef<Matter.Engine | null>(null);
    const frame = useRef<HTMLDivElement>(null);
    // The world is always the same size, so things fall the same way on every phone. Only the picture shrinks.
    const [fits, setFits] = useState(1);
    useEffect(() => {
      if (!frame.current) return;
      const watch = new ResizeObserver(([seen]) => setFits(Math.min(1, seen!.contentRect.width / WIDTH)));
      watch.observe(frame.current);
      return () => watch.disconnect();
    }, []);
    const [drop, dropAgain] = useState(0);
    const [times, setTimes] = useState<(number | null)[]>([]);
    const bodies = piecesOf(props.bodies, "Body").map((piece) => piece.props as Falling);
    const key = JSON.stringify(bodies);
    const gravity = Number(props.gravity ?? 9.8);
    const air = Number(props.air ?? 1);

    useEffect(() => {
      const made = Matter.Engine.create();
      engine.current = made;
      const given = JSON.parse(key) as Falling[];
      const balls = given.map((each, index) =>
        Matter.Bodies.circle(((index + 1) * WIDTH) / (given.length + 1), 34, 22, {
          restitution: Math.min(0.95, Math.max(0, Number(each.bounce) || 0)), friction: 0.05, frictionAir: 0, mass: Math.max(0.01, Number(each.kilograms) || 1),
        }),
      );
      const walls = { isStatic: true };
      Matter.Composite.add(made.world, [
        ...balls,
        Matter.Bodies.rectangle(WIDTH / 2, FLOOR + 30, WIDTH * 3, 60, walls),
        Matter.Bodies.rectangle(-30, FLOOR / 2, 60, FLOOR * 3, walls),
        Matter.Bodies.rectangle(WIDTH + 30, FLOOR / 2, 60, FLOOR * 3, walls),
      ]);
      const landed: (number | null)[] = given.map(() => null);
      let frame = 0;
      let steps = 0;
      const step = () => {
        Matter.Engine.update(made, 1000 / 60);
        steps++;
        balls.forEach((ball, index) => {
          const shownBall = box.current?.children[index] as HTMLElement | undefined;
          if (shownBall) shownBall.style.transform = `translate(${ball.position.x - 22}px, ${ball.position.y - 22}px) rotate(${ball.angle}rad)`;
          if (landed[index] === null && ball.position.y > FLOOR - 24) {
            landed[index] = steps / 60;
            setTimes([...landed]);
          }
        });
        frame = requestAnimationFrame(step);
      };
      frame = requestAnimationFrame(step);
      return () => {
        cancelAnimationFrame(frame);
        Matter.Engine.clear(made);
        engine.current = null;
      };
    }, [key, drop]);

    // Moving a slider changes the world without dropping everything again.
    useEffect(() => {
      const made = engine.current;
      if (!made) return;
      made.gravity.scale = 0.001;
      made.gravity.y = gravity / 9.8;
      Matter.Composite.allBodies(made.world).forEach((each, index) => {
        if (!each.isStatic) each.frictionAir = 0.14 * air * Math.max(0, Math.min(1, Number(bodies[index]?.flutter) || 0));
      });
    });

    return (
      <figure className="wt-engine">
        <div ref={frame} className="wt-fall-frame" style={{ blockSize: (FLOOR + 10) * fits }}>
        <div ref={box} className="wt-fall" style={{ inlineSize: WIDTH, blockSize: FLOOR, scale: fits }} role="img" aria-label={`${bodies.length} things falling`}>
          {bodies.map((each, index) => (
            // eslint-disable-next-line @next/next/no-img-element -- A small drawing from our own address.
            <img key={index} src={`/art/${encodeURIComponent(shown(each.emoji))}`} alt="" width={44} height={44} />
          ))}
        </div>
        </div>
        <figcaption aria-live="polite">
          {bodies.map((each, index) => (
            <span key={index}>
              {/* eslint-disable-next-line @next/next/no-img-element -- Phones that lack the newest emoji still show it. */}
              <img src={`/art/${encodeURIComponent(shown(each.emoji))}`} alt={shown(each.emoji)} width={24} height={24} /> {times[index] ? `${times[index]!.toFixed(1)} seconds` : "…"}
            </span>
          ))}
        </figcaption>
        <button type="button" className="wt-button" onClick={() => (setTimes([]), dropAgain(drop + 1))}>
          Drop again
        </button>
      </figure>
    );
  },
});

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

const PLANETS = { Sun: 10, Mercury: 199, Venus: 299, Earth: 399, Mars: 499, Jupiter: 599, Saturn: 699, Uranus: 799, Neptune: 899 } as const;
/** Everything in the solar system page except the view itself. */
const ONLY_THE_VIEW = "header,.site-header,.exploration-shell,.solar-copy,.solar-controls,.solar-readout,.solar-live,footer,nav{display:none!important}";

export const SolarSystem = defineComponent({
  name: "SolarSystem",
  description: "The real solar system today, from NASA and JPL data, to turn and zoom. It can start close to one planet.",
  props: z.object({ look_at: z.enum(["everything", ...(Object.keys(PLANETS) as (keyof typeof PLANETS)[])]) }),
  component: function SolarSystemView({ props }) {
    const frame = useRef<HTMLIFrameElement>(null);
    const target = props.look_at ?? "everything";
    useEffect(() => {
      const view = frame.current;
      if (!view) return;
      let tries = 0;
      let held = 0;
      const timer = setInterval(() => {
        const page = view.contentDocument;
        if (page?.head && !page.getElementById("wt-only-view")) page.head.append(Object.assign(page.createElement("style"), { id: "wt-only-view", textContent: ONLY_THE_VIEW }));
        const button = target === "everything" ? page?.querySelector<HTMLElement>('[data-view="system"]') : page?.querySelector<HTMLElement>(`[data-planet="${PLANETS[target as keyof typeof PLANETS]}"]`);
        // The page ignores a press while it is still starting, so this presses until the choice holds.
        if (button?.getAttribute("aria-pressed") === "true") held++;
        else {
          held = 0;
          button?.click();
        }
        if (held > 4 || ++tries > 50) clearInterval(timer);
      }, 500);
      return () => clearInterval(timer);
    }, [target]);
    return (
      <figure className="wt-engine">
        <iframe ref={frame} className="wt-space" src="/space/solar.html" title={target === "everything" ? "The solar system" : target} />
        <figcaption>Positions from NASA/JPL. Pictures from Solar System Scope (CC BY 4.0).</figcaption>
      </figure>
    );
  },
});

export const Dial = defineComponent({
  name: "Dial",
  description: "Lets the person change a number and see what follows.",
  props: z.object({ label: z.string(), value: reactive(z.number()), min: z.number(), max: z.number(), step: z.number().optional() }),
  component: function DialView({ props }) {
    const id = useId();
    const field = useStateField<number>(shown(props.label), props.value as unknown as number);
    const value = Number(field.value ?? props.min ?? 0);
    return (
      <div className="wt-field">
        <div className="wt-slider-top">
          <label htmlFor={id}>{shown(props.label)}</label>
          <output htmlFor={id}>{value.toLocaleString("en", { maximumFractionDigits: 2 })}</output>
        </div>
        <input id={id} type="range" min={props.min ?? 0} max={props.max ?? 1} step={props.step ?? ((props.max ?? 1) - (props.min ?? 0)) / 50} value={value} onChange={(event) => field.setValue(Number(event.target.value))} />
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
    show: z.union([FallingThings.ref, Molecule.ref, SolarSystem.ref, FactCard.ref, TryFormula.ref]),
    why: z.string().describe("the reason, in plain words"),
    next: WhatIf.ref,
    controls: z.array(z.union([Dial.ref, Fact.ref])).optional(),
  }),
  component: ({ props, renderNode }) => (
    <section className="wt-panel" data-kind="discovery">
      <h2>{shown(props.question)}</h2>
      {renderNode(props.show)}
      {renderNode(props.controls)}
      <p className="wt-text">{shown(props.why)}</p>
      {renderNode(props.next)}
    </section>
  ),
});

export const library = createLibrary({
  id: "widtoday-discover",
  root: "Discovery",
  components: [Discovery, FallingThings, Body, Molecule, SolarSystem, FactCard, TryFormula, Dial, Fact, WhatIf],
  componentGroups: [
    {
      name: "The discovery",
      components: ["Discovery", "Dial", "Fact", "WhatIf"],
      notes: [
        "- Use a Dial only for something that changes what is shown. Bind it to a $variable and pass that $variable to the engine or a Fact.",
        "- The next question is asked with @ToAssistant and could be answered by one of the engines.",
      ],
    },
    {
      name: "Engines",
      components: ["FallingThings", "Body", "Molecule", "SolarSystem", "FactCard", "TryFormula"],
      notes: ["- The engine works out what happens. Never state a time, distance or result yourself.", "- TryFormula brings its own sliders and answer, so add no Dial or Fact beside it.", "- Pick the engine that answers the question. If none does, pick the closest and make the question one it can answer."],
    },
  ],
});
